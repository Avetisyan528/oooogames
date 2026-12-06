package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final SessionService sessions;
    private final Path uploadsDir;

    public WebConfig(SessionService sessions, StudioProperties props) {
        this.sessions = sessions;
        this.uploadsDir = Path.of(props.uploadsDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(uploadsDir);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot create uploads directory " + uploadsDir, e);
        }
        // Raw uploads stream into ".upload-*.part" files; any left now were cut off by a restart.
        try (var parts = Files.newDirectoryStream(uploadsDir, ".upload-*.part")) {
            for (Path part : parts) Files.deleteIfExists(part);
        } catch (IOException ignored) {
            // Best effort: a leftover part file is only wasted space.
        }
    }

    /**
     * Every /api/admin and /api/account route requires a signed-in, active account. The account is
     * exposed to controllers as the {@link CurrentUser#ATTRIBUTE} request attribute; each operation
     * then checks its own permission.
     */
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
                    @Override
                    public boolean preHandle(
                            HttpServletRequest request, HttpServletResponse response, Object handler) {
                        if (sessions.current(request).isEmpty())
                            throw new ApiException(401, "Please sign in to continue.");
                        return true;
                    }
                })
                .addPathPatterns("/api/admin/**", "/api/account/**");
    }

    /**
     * Serves uploaded images. In Docker, nginx serves /uploads directly from the shared volume;
     * this handler covers local development through the React dev proxy.
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/uploads/**")
                .addResourceLocations(uploadsDir.toUri().toString())
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }
}
