package games.oooo.studio;

import static java.nio.charset.StandardCharsets.UTF_8;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Administrator sessions. The cookie holds a random token; the database stores only its SHA-256,
 * so sessions survive restarts without exposing usable tokens in the database.
 */
@Service
public class SessionService {
    public static final String COOKIE = "oooo_session";
    public static final Duration TTL = Duration.ofHours(8);

    private static final HexFormat HEX = HexFormat.of();
    private final SecureRandom random = new SecureRandom();
    private final JdbcClient db;
    private final StudioProperties props;

    public SessionService(JdbcClient db, StudioProperties props) {
        this.db = db;
        this.props = props;
    }

    /** Creates a session and returns its token. */
    public String create() {
        db.sql("delete from admin_sessions where expires_at < now()").update();
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HEX.formatHex(bytes);
        db.sql("insert into admin_sessions (token_hash, expires_at) values (:hash, :expires)")
                .param("hash", digest(token))
                .param("expires", OffsetDateTime.now(ZoneOffset.UTC).plus(TTL))
                .update();
        return token;
    }

    public boolean isValid(HttpServletRequest request) {
        String token = token(request);
        return token != null
                && db.sql("select count(*) from admin_sessions where token_hash = :hash and expires_at > now()")
                                .param("hash", digest(token))
                                .query(Long.class)
                                .single()
                        > 0;
    }

    public void end(HttpServletRequest request) {
        String token = token(request);
        if (token != null)
            db.sql("delete from admin_sessions where token_hash = :hash").param("hash", digest(token)).update();
    }

    /** Set-Cookie header value; an empty token with zero max-age clears the cookie. */
    public String cookie(String token, Duration maxAge) {
        return COOKIE + "=" + token + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" + maxAge.toSeconds()
                + (props.cookieSecure() ? "; Secure" : "");
    }

    private static String token(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie c : cookies)
            if (COOKIE.equals(c.getName()) && c.getValue() != null && c.getValue().matches("[0-9a-f]{64}"))
                return c.getValue();
        return null;
    }

    private static String digest(String token) {
        try {
            return HEX.formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
