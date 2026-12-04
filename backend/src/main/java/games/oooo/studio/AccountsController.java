package games.oooo.studio;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Accounts, roles, permissions and invitation/reset links. Only the main administrator (role
 * {@code owner}) may use these endpoints. Accounts have no password until their invitation is claimed.
 */
@RestController
@RequestMapping("/api/admin")
public class AccountsController {
    private final AccountStore accounts;
    private final TeamStore team;
    private final SessionService sessions;

    public AccountsController(AccountStore accounts, TeamStore team, SessionService sessions) {
        this.accounts = accounts;
        this.team = team;
        this.sessions = sessions;
    }

    /** The signed-in account and what it may do. */
    @GetMapping("/me")
    Map<String, Object> me(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        return Map.of("user", AuthController.describe(user), "permissions", CurrentUser.PERMISSIONS);
    }

    @GetMapping("/accounts")
    Map<String, Object> list(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("accounts", accounts.list(), "permissions", CurrentUser.PERMISSIONS);
    }

    @PostMapping("/accounts")
    ResponseEntity<Map<String, Object>> create(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        String login = Input.text(data, "login", 254).toLowerCase(Locale.ROOT);
        if (!login.matches("[a-z0-9._@+-]{3,254}"))
            throw new ApiException(400, "Use an email address or a sign-in name of letters, numbers, dots or hyphens.");
        try {
            String id = accounts.create(login, null, role(data), permissions(data), member(data));
            return ResponseEntity.status(201).body(Map.of("account", find(id)));
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "That sign-in name or team profile already has an account.");
        }
    }

    @PutMapping("/accounts/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, Object> update(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        var existing = accounts.byId(id).orElseThrow(() -> new ApiException(404, "Account not found."));
        String role = role(data);
        boolean active = !Boolean.FALSE.equals(data.get("active"));
        if (existing.role().equals("owner") && (!role.equals("owner") || !active)
                && accounts.activeOwnersExcept(id) == 0)
            throw new ApiException(400, "Keep at least one active main administrator.");
        try {
            accounts.update(id, role, permissions(data), active, member(data));
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "That team profile already has an account.");
        }
        if (!active) {
            // Deactivating access signs the person out and voids their links; their credits stay.
            sessions.endAll(id);
            accounts.revokeTokens(id);
        }
        return Map.of("account", find(id));
    }

    /**
     * Issues a single-use link: an invitation when the account has no password yet, otherwise a
     * password reset. Any earlier outstanding link for the account stops working. The raw token is
     * returned once; only its hash is stored.
     */
    @PostMapping("/accounts/{id:[a-zA-Z0-9-]+}/links")
    ResponseEntity<Map<String, Object>> issueLink(
            @PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        var account = accounts.byId(id).orElseThrow(() -> new ApiException(404, "Account not found."));
        if (!account.active()) throw new ApiException(400, "Reactivate this account before sending it a link.");
        var token = accounts.issueToken(id, account.passwordHash() == null ? "invite" : "reset", user.id());
        return ResponseEntity.status(201).body(Map.of(
                "id", token.id(), "purpose", token.purpose(), "expiresAt", token.expiresAt(), "token", token.token()));
    }

    @DeleteMapping("/account-links/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> revokeLink(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        if (!accounts.revokeToken(id)) throw new ApiException(404, "That link is no longer active.");
        return Map.of("ok", true);
    }

    /** Signs an account out of every browser, for example after a lost device. */
    @DeleteMapping("/accounts/{id:[a-zA-Z0-9-]+}/sessions")
    Map<String, Boolean> endSessions(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        sessions.endAll(id);
        return Map.of("ok", true);
    }

    private AccountStore.AccountView find(String id) {
        return accounts.list().stream().filter(a -> a.id().equals(id)).findFirst().orElseThrow();
    }

    private static String role(Map<String, Object> data) {
        return "owner".equals(data.get("role")) ? "owner" : "member";
    }

    private static Set<String> permissions(Map<String, Object> data) {
        Set<String> result = new HashSet<>();
        if (data.get("permissions") instanceof List<?> list)
            for (Object p : list)
                if (p instanceof String s && CurrentUser.PERMISSIONS.contains(s)) result.add(s);
        return result;
    }

    private String member(Map<String, Object> data) {
        String id = Input.text(data, "memberId", 100);
        if (id.isEmpty()) return null;
        if (!team.exists(id)) throw new ApiException(400, "Choose an existing team profile.");
        return id;
    }
}
