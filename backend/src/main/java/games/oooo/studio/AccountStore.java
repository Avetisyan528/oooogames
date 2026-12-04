package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Accounts, their single-use invitation/reset tokens. Sessions live in {@link SessionService}. */
@Repository
public class AccountStore {
    public static final Duration INVITE_TTL = Duration.ofDays(7);
    public static final Duration RESET_TTL = Duration.ofHours(24);

    record Account(
            String id, String login, String passwordHash, String role, Set<String> permissions, boolean active,
            String memberId) {}

    /** An outstanding (unused, unrevoked, unexpired) link. */
    public record PendingLink(String id, String purpose, String expiresAt) {}

    /** Admin view; never includes the password hash. */
    public record AccountView(
            String id, String login, String role, List<String> permissions, boolean active, String memberId,
            String memberName, boolean passwordSet, String createdAt, String passwordChangedAt,
            PendingLink pendingLink) {}

    public record Token(String id, String accountId, String purpose, String expiresAt, String token) {}

    record StoredToken(String id, String accountId, String purpose, boolean usable) {}

    private static final String ACCOUNT = "select id, login, password_hash, role, permissions::text as permissions,"
            + " active, member_id from accounts";

    private final JdbcClient db;

    public AccountStore(JdbcClient db) {
        this.db = db;
    }

    Optional<Account> byLogin(String login) {
        return db.sql(ACCOUNT + " where login = :login").param("login", login).query(AccountStore::account).optional();
    }

    Optional<Account> byId(String id) {
        return db.sql(ACCOUNT + " where id = :id").param("id", id).query(AccountStore::account).optional();
    }

    boolean ownerExists() {
        return db.sql("select count(*) from accounts where role = 'owner'").query(Long.class).single() > 0;
    }

    long activeOwnersExcept(String id) {
        return db.sql("select count(*) from accounts where role = 'owner' and active and id <> :id")
                .param("id", id)
                .query(Long.class)
                .single();
    }

    public List<AccountView> list() {
        return db.sql("select a.id, a.login, a.role, a.permissions::text as permissions, a.active, a.member_id,"
                        + " m.display_name, a.password_hash is not null as password_set, a.created_at,"
                        + " a.password_changed_at, t.id as token_id, t.purpose, t.expires_at"
                        + " from accounts a left join team_members m on m.id = a.member_id"
                        + " left join lateral (select id, purpose, expires_at from account_tokens"
                        + "   where account_id = a.id and used_at is null and revoked_at is null and expires_at > now()"
                        + "   order by created_at desc limit 1) t on true"
                        + " order by a.role desc, a.created_at")
                .query((rs, n) -> new AccountView(
                        rs.getString("id"),
                        rs.getString("login"),
                        rs.getString("role"),
                        List.copyOf(SessionService.permissions(rs.getString("permissions"))),
                        rs.getBoolean("active"),
                        rs.getString("member_id"),
                        rs.getString("display_name"),
                        rs.getBoolean("password_set"),
                        Db.iso(rs, "created_at"),
                        Db.iso(rs, "password_changed_at"),
                        rs.getString("token_id") == null
                                ? null
                                : new PendingLink(rs.getString("token_id"), rs.getString("purpose"), Db.iso(rs, "expires_at"))))
                .list();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the login or linked member is taken */
    String create(String login, String passwordHash, String role, Set<String> permissions, String memberId) {
        String id = UUID.randomUUID().toString();
        db.sql("insert into accounts (id, login, password_hash, role, permissions, member_id, password_changed_at)"
                        + " values (:id, :login, :hash, :role, cast(:permissions as jsonb), :member,"
                        + " case when cast(:hash as text) is null then null else now() end)")
                .param("id", id)
                .param("login", login)
                .param("hash", passwordHash)
                .param("role", role)
                .param("permissions", Json.write(permissions))
                .param("member", memberId)
                .update();
        return id;
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the linked member already has an account */
    boolean update(String id, String role, Set<String> permissions, boolean active, String memberId) {
        return db.sql("update accounts set role = :role, permissions = cast(:permissions as jsonb), active = :active,"
                        + " member_id = :member where id = :id")
                .param("id", id)
                .param("role", role)
                .param("permissions", Json.write(permissions))
                .param("active", active)
                .param("member", memberId)
                .update() > 0;
    }

    void setPassword(String id, String hash) {
        db.sql("update accounts set password_hash = :hash, password_changed_at = now() where id = :id")
                .param("id", id)
                .param("hash", hash)
                .update();
    }

    /** Replaces the hash without counting as a password change (hash upgrade after sign-in). */
    void upgradeHash(String id, String hash) {
        db.sql("update accounts set password_hash = :hash where id = :id").param("id", id).param("hash", hash).update();
    }

    // Single-use links

    /** Issues a new link for the account and revokes any earlier one that is still outstanding. */
    Token issueToken(String accountId, String purpose, String createdBy) {
        revokeTokens(accountId);
        String token = SessionService.randomToken();
        String id = UUID.randomUUID().toString();
        OffsetDateTime expires = OffsetDateTime.now(ZoneOffset.UTC).plus(purpose.equals("invite") ? INVITE_TTL : RESET_TTL);
        db.sql("insert into account_tokens (id, account_id, token_hash, purpose, created_by, expires_at)"
                        + " values (:id, :account, :hash, :purpose, :createdBy, :expires)")
                .param("id", id)
                .param("account", accountId)
                .param("hash", SessionService.digest(token))
                .param("purpose", purpose)
                .param("createdBy", createdBy)
                .param("expires", expires)
                .update();
        return new Token(id, accountId, purpose, Db.iso(expires.toInstant()), token);
    }

    void revokeTokens(String accountId) {
        db.sql("update account_tokens set revoked_at = now()"
                        + " where account_id = :account and used_at is null and revoked_at is null")
                .param("account", accountId)
                .update();
    }

    boolean revokeToken(String id) {
        return db.sql("update account_tokens set revoked_at = now() where id = :id and used_at is null and revoked_at is null")
                .param("id", id)
                .update() > 0;
    }

    /** Looks up a link by its raw token, locking the row for the rest of the transaction. */
    Optional<StoredToken> lockToken(String token) {
        return db.sql("select t.id, t.account_id, t.purpose,"
                        + " (t.used_at is null and t.revoked_at is null and t.expires_at > now() and a.active) as usable"
                        + " from account_tokens t join accounts a on a.id = t.account_id"
                        + " where t.token_hash = :hash for update of t")
                .param("hash", SessionService.digest(token))
                .query((rs, n) -> new StoredToken(
                        rs.getString("id"), rs.getString("account_id"), rs.getString("purpose"), rs.getBoolean("usable")))
                .optional();
    }

    void markUsed(String tokenId) {
        db.sql("update account_tokens set used_at = now() where id = :id").param("id", tokenId).update();
    }

    /** Public details shown on the "set your password" page. */
    Optional<Map<String, Object>> describeToken(String token) {
        return db.sql("select a.login, coalesce(m.display_name, '') as name, t.purpose, t.expires_at"
                        + " from account_tokens t join accounts a on a.id = t.account_id"
                        + " left join team_members m on m.id = a.member_id"
                        + " where t.token_hash = :hash and t.used_at is null and t.revoked_at is null"
                        + " and t.expires_at > now() and a.active")
                .param("hash", SessionService.digest(token))
                .query((rs, n) -> Map.<String, Object>of(
                        "login", rs.getString("login"),
                        "displayName", rs.getString("name"),
                        "purpose", rs.getString("purpose"),
                        "expiresAt", Db.iso(rs, "expires_at")))
                .optional();
    }

    private static Account account(ResultSet rs, int row) throws SQLException {
        return new Account(
                rs.getString("id"),
                rs.getString("login"),
                rs.getString("password_hash"),
                rs.getString("role"),
                SessionService.permissions(rs.getString("permissions")),
                rs.getBoolean("active"),
                rs.getString("member_id"));
    }
}
