package games.oooo.studio;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Runs before Spring MVC for every request:
 * <ul>
 *   <li>state-changing requests must come from an allowed Origin (CSRF protection);
 *   <li>JSON bodies must be declared as JSON and stay within size limits;
 *   <li>API responses are never cached and never content-sniffed.
 * </ul>
 * Administrator authentication is enforced by {@link WebConfig}'s interceptor.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 100)
public class ApiGuardFilter extends OncePerRequestFilter {
    static final int JSON_LIMIT = 100_000;
    static final int UPLOAD_LIMIT = 8 * 1024 * 1024;

    private final StudioProperties props;

    public ApiGuardFilter(StudioProperties props) {
        this.props = props;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // Decoded, normalized path: the same one Spring MVC routes on.
        String path = request.getServletPath() + (request.getPathInfo() == null ? "" : request.getPathInfo());
        String method = request.getMethod();
        response.setHeader("X-Content-Type-Options", "nosniff");
        if (path.startsWith("/api")) response.setHeader("Cache-Control", "no-store");

        if (!method.equals("GET") && !method.equals("HEAD")
                && !props.allowedOrigins().contains(request.getHeader("Origin"))) {
            error(response, 403, "Request origin not allowed.");
            return;
        }
        if (!readsBody(method, path)) {
            chain.doFilter(request, response);
            return;
        }
        String type = request.getContentType();
        if (type == null || !type.toLowerCase().startsWith("application/json")) {
            error(response, 415, "Please send JSON.");
            return;
        }
        int limit = path.equals("/api/admin/uploads") ? UPLOAD_LIMIT : JSON_LIMIT;
        byte[] body = readLimited(request, limit);
        if (body == null) {
            error(response, 413, "This request is too large.");
            return;
        }
        chain.doFilter(new CachedBodyRequest(request, body), response);
    }

    private static boolean readsBody(String method, String path) {
        // Raw file uploads are streamed to disk by AdminController with their own size limits.
        return (method.equals("POST") || method.equals("PUT"))
                && path.startsWith("/api/")
                && !path.equals("/api/logout")
                && !path.equals("/api/admin/uploads/file")
                && !path.startsWith("/api/admin/comments/");
    }

    /** Reads the whole body, or returns null as soon as it exceeds {@code limit} bytes. */
    private static byte[] readLimited(HttpServletRequest request, int limit) throws IOException {
        if (request.getContentLengthLong() > limit) return null;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        try (InputStream in = request.getInputStream()) {
            for (int n; (n = in.read(buffer)) != -1; ) {
                if (out.size() + n > limit) return null;
                out.write(buffer, 0, n);
            }
        }
        return out.toByteArray();
    }

    static void error(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");
        // Messages are fixed strings without quotes or backslashes.
        response.getWriter().write("{\"error\":\"" + message + "\"}");
    }

    private static final class CachedBodyRequest extends HttpServletRequestWrapper {
        private final byte[] body;

        CachedBodyRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public int read() {
                    return in.read();
                }

                @Override
                public int read(byte[] b, int off, int len) {
                    return in.read(b, off, len);
                }

                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }

        @Override
        public int getContentLength() {
            return body.length;
        }

        @Override
        public long getContentLengthLong() {
            return body.length;
        }
    }
}
