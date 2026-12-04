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
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Optional;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Account sessions. The cookie holds a random token; the database stores only its SHA-256, so
 * sessions survive restarts without exposing usable tokens. Deactivating an account or resetting
 * its password deletes its sessions.
 */
@Service
public class SessionService {
    public static final String COOKIE = "oooo_session";
    public static final Duration TTL = Duration.ofHours(8);

    private static final HexFormat HEX = HexFormat.of();
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcClient db;
    private final StudioProperties props;

    public SessionService(JdbcClient db, StudioProperties props) {
        this.db = db;
        this.props = props;
    }

    /** Creates a session for the account and returns its token. */
    public String create(String accountId) {
        db.sql("delete from sessions where expires_at < now()").update();
        String token = randomToken();
        db.sql("insert into sessions (token_hash, account_id, expires_at) values (:hash, :account, :expires)")
                .param("hash", digest(token))
                .param("account", accountId)
                .param("expires", OffsetDateTime.now(ZoneOffset.UTC).plus(TTL))
                .update();
        return token;
    }

    /** The active account behind the request's session cookie, if any. */
    public Optional<CurrentUser> current(HttpServletRequest request) {
        if (request.getAttribute(CurrentUser.ATTRIBUTE) instanceof CurrentUser user) return Optional.of(user);
        String token = token(request);
        if (token == null) return Optional.empty();
        Optional<CurrentUser> user = db.sql("select a.id, a.login, a.role, a.permissions::text as permissions,"
                        + " a.member_id, coalesce(m.display_name, a.login) as display_name"
                        + " from sessions s join accounts a on a.id = s.account_id"
                        + " left join team_members m on m.id = a.member_id"
                        + " where s.token_hash = :hash and s.expires_at > now() and a.active")
                .param("hash", digest(token))
                .query((rs, n) -> new CurrentUser(
                        rs.getString("id"),
                        rs.getString("login"),
                        rs.getString("role"),
                        permissions(rs.getString("permissions")),
                        rs.getString("member_id"),
                        rs.getString("display_name")))
                .optional();
        user.ifPresent(u -> request.setAttribute(CurrentUser.ATTRIBUTE, u));
        return user;
    }

    public void end(HttpServletRequest request) {
        String token = token(request);
        if (token != null) db.sql("delete from sessions where token_hash = :hash").param("hash", digest(token)).update();
    }

    /** Signs the account out everywhere. */
    public void endAll(String accountId) {
        db.sql("delete from sessions where account_id = :account").param("account", accountId).update();
    }

    /** Signs the account out everywhere except the current request's session. */
    public void endOthers(String accountId, HttpServletRequest request) {
        String token = token(request);
        db.sql("delete from sessions where account_id = :account and token_hash <> :hash")
                .param("account", accountId)
                .param("hash", token == null ? "" : digest(token))
                .update();
    }

    /** Set-Cookie header value; an empty token with zero max-age clears the cookie. */
    public String cookie(String token, Duration maxAge) {
        return COOKIE + "=" + token + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" + maxAge.toSeconds()
                + (props.cookieSecure() ? "; Secure" : "");
    }

    static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return HEX.formatHex(bytes);
    }

    static String digest(String token) {
        try {
            return HEX.formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static Set<String> permissions(String json) {
        Set<String> result = new HashSet<>();
        for (Object p : Json.list(json))
            if (p instanceof String s && CurrentUser.PERMISSIONS.contains(s)) result.add(s);
        return Set.copyOf(result);
    }

    private static String token(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie c : cookies)
            if (COOKIE.equals(c.getName()) && c.getValue() != null && c.getValue().matches("[0-9a-f]{64}"))
                return c.getValue();
        return null;
    }
}
