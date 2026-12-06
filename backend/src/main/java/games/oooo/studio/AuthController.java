package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sign-in, sign-out, single-use invitation/reset links and password changes. Everyone, including
 * the main administrator, has their own database account.
 */
@RestController
@RequestMapping("/api")
public class AuthController {
    private static final String BAD_LOGIN = "Incorrect sign-in name or password.";
    private static final String BAD_LINK = "This link is invalid, expired, or already used. Ask the studio administrator for a new one.";

    private final AccountStore accounts;
    private final SessionService sessions;
    private final RateLimiter limiter;
    private final TransactionTemplate transaction;

    public AuthController(
            AccountStore accounts, SessionService sessions, RateLimiter limiter, TransactionTemplate transaction) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.limiter = limiter;
        this.transaction = transaction;
    }

    @GetMapping("/session")
    Map<String, Object> session(HttpServletRequest request) {
        Map<String, Object> result = new LinkedHashMap<>();
        var user = sessions.current(request);
        result.put("authenticated", user.isPresent());
        result.put("configured", accounts.ownerExists());
        user.ifPresent(u -> result.put("user", describe(u)));
        return result;
    }

    @PostMapping("/login")
    ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        String login = Input.text(data, "login", 254).toLowerCase(Locale.ROOT);
        // Per address: every attempt counts. Per account name: only failures count, with a higher cap,
        // so a stranger guessing at "admin" from a few addresses cannot keep the real owner out.
        String nameKey = "login-name:" + login;
        if (limiter.limited("login:" + request.getRemoteAddr(), 8, Duration.ofMinutes(15))
                || limiter.reached(nameKey, 50))
            throw new ApiException(429, "Too many sign-in attempts. Try again in 15 minutes.");
        if (!(data.get("password") instanceof String password) || password.length() > Passwords.MAX_LENGTH)
            throw new ApiException(401, BAD_LOGIN);
        var account = accounts.byLogin(login).filter(a -> a.passwordHash() != null);
        if (account.isEmpty()) {
            Passwords.burn(password);
            limiter.record(nameKey, Duration.ofMinutes(15));
            throw new ApiException(401, BAD_LOGIN);
        }
        var a = account.get();
        if (!Passwords.verify(password, a.passwordHash())) {
            limiter.record(nameKey, Duration.ofMinutes(15));
            throw new ApiException(401, BAD_LOGIN);
        }
        if (!a.active())
            throw new ApiException(403, "This account has been deactivated. Contact the studio administrator.");
        if (Passwords.needsRehash(a.passwordHash())) accounts.upgradeHash(a.id(), Passwords.hash(password));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessions.cookie(sessions.create(a.id()), SessionService.TTL))
                .body(Map.of("ok", true));
    }

    @PostMapping("/logout")
    ResponseEntity<Map<String, Boolean>> logout(HttpServletRequest request) {
        sessions.end(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessions.cookie("", Duration.ZERO))
                .body(Map.of("ok", true));
    }

    /** Details for the "set your password" page; does not use up the link. */
    @PostMapping("/invitations/inspect")
    Map<String, Object> inspect(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        if (limiter.limited("invite:" + request.getRemoteAddr(), 20, Duration.ofMinutes(15)))
            throw new ApiException(429, "Too many attempts. Try again in 15 minutes.");
        return accounts.describeToken(token(data)).orElseThrow(() -> new ApiException(404, BAD_LINK));
    }

    /**
     * Sets the password from an invitation or reset link, uses up the link, signs the account out
     * everywhere else, and signs this browser in.
     */
    @PostMapping("/invitations/accept")
    ResponseEntity<Map<String, Boolean>> accept(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        if (limiter.limited("invite:" + request.getRemoteAddr(), 20, Duration.ofMinutes(15)))
            throw new ApiException(429, "Too many attempts. Try again in 15 minutes.");
        String token = token(data);
        String sessionToken = transaction.execute(status -> {
            var link = accounts.lockToken(token).filter(AccountStore.StoredToken::usable)
                    .orElseThrow(() -> new ApiException(404, BAD_LINK));
            var account = accounts.byId(link.accountId()).orElseThrow(() -> new ApiException(404, BAD_LINK));
            String password = Passwords.requireAcceptable(data.get("password"), account.login());
            accounts.setPassword(account.id(), Passwords.hash(password));
            accounts.markUsed(link.id());
            accounts.revokeTokens(account.id());
            sessions.endAll(account.id());
            return sessions.create(account.id());
        });
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessions.cookie(sessionToken, SessionService.TTL))
                .body(Map.of("ok", true));
    }

    /** Any signed-in account can change its own password; other sessions are signed out. */
    @PostMapping("/account/password")
    Map<String, Boolean> changePassword(
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user,
            HttpServletRequest request) {
        if (limiter.limited("password:" + user.id(), 8, Duration.ofMinutes(15)))
            throw new ApiException(429, "Too many attempts. Try again in 15 minutes.");
        var account = accounts.byId(user.id()).orElseThrow(CurrentUser::forbidden);
        if (!(data.get("currentPassword") instanceof String current)
                || current.length() > Passwords.MAX_LENGTH
                || !Passwords.verify(current, account.passwordHash()))
            throw new ApiException(400, "Your current password is incorrect.");
        String next = Passwords.requireAcceptable(data.get("newPassword"), account.login());
        if (next.equals(current)) throw new ApiException(400, "Choose a password different from your current one.");
        accounts.setPassword(account.id(), Passwords.hash(next));
        sessions.endOthers(account.id(), request);
        return Map.of("ok", true);
    }

    static Map<String, Object> describe(CurrentUser u) {
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", u.id());
        user.put("login", u.login());
        user.put("role", u.role());
        user.put("permissions", u.owner() ? CurrentUser.PERMISSIONS : u.permissions().stream().sorted().toList());
        user.put("memberId", u.memberId());
        user.put("displayName", u.displayName());
        return user;
    }

    private static String token(Map<String, Object> data) {
        String token = Input.text(data, "token", 100);
        if (!token.matches("[0-9a-f]{64}")) throw new ApiException(404, BAD_LINK);
        return token;
    }
}
