package games.oooo.studio;

import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Establishes the main administrator (role {@code owner}) without locking anyone out.
 *
 * <ol>
 *   <li><b>Migration from the shared password.</b> When no owner exists yet and the legacy
 *       {@code ADMIN_PASSWORD_HASH} is set, an owner account named {@code OWNER_LOGIN} (default
 *       {@code admin}) is created with that exact hash, so the current administrator password keeps
 *       working. The hash is upgraded to Argon2id at the first sign-in; after that the variable is
 *       ignored and can be deleted from {@code infrastructure/.env}.
 *   <li><b>Fresh install or recovery.</b> Starting the backend with {@code --owner-invite=<login>}
 *       creates that owner if needed (or finds the existing account and makes sure it is an active
 *       owner), prints a single-use link to set its password, and exits without starting the web
 *       server. See README "Main administrator".
 * </ol>
 */
@Component
@Order(0)
public class OwnerBootstrap implements ApplicationRunner {
    static final String INVITE_ARG = "owner-invite";
    private static final Logger log = LoggerFactory.getLogger(OwnerBootstrap.class);

    private final AccountStore accounts;
    private final StudioProperties props;
    private final TransactionTemplate transaction;
    private final ConfigurableApplicationContext context;

    public OwnerBootstrap(
            AccountStore accounts, StudioProperties props, TransactionTemplate transaction,
            ConfigurableApplicationContext context) {
        this.accounts = accounts;
        this.props = props;
        this.transaction = transaction;
        this.context = context;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (args.containsOption(INVITE_ARG)) {
            String login = args.getOptionValues(INVITE_ARG).stream().findFirst().orElse("").strip().toLowerCase(Locale.ROOT);
            printOwnerLink(login);
            return;
        }
        migrateLegacyAdmin();
    }

    void migrateLegacyAdmin() {
        transaction.executeWithoutResult(status -> {
            if (accounts.ownerExists()) return;
            if (!props.adminConfigured()) {
                log.warn("No main administrator account exists. Create one with: docker compose run --rm backend"
                        + " --owner-invite=you@example.com (see README, \"Main administrator\").");
                return;
            }
            String login = props.ownerLogin();
            var existing = accounts.byLogin(login);
            if (existing.isPresent()) {
                log.warn("Cannot migrate ADMIN_PASSWORD_HASH: account '{}' already exists but is not an owner.", login);
                return;
            }
            accounts.create(login, Passwords.LEGACY_PREFIX + props.adminPasswordHash(), "owner", Set.of(), null);
            log.info("Created main administrator account '{}' from ADMIN_PASSWORD_HASH. Sign in with the existing"
                    + " administrator password and change it under Account.", login);
        });
    }

    private void printOwnerLink(String login) {
        if (!login.matches("[a-z0-9._@+-]{3,254}")) {
            System.err.println("--owner-invite needs an email address or sign-in name (letters, numbers, . _ @ + -).");
            exit(2);
            return;
        }
        var token = ownerLink(login);
        String origin = props.allowedOrigins().getFirst();
        System.out.println();
        System.out.println("Main administrator '" + login + "': open this single-use link to "
                + (token.purpose().equals("invite") ? "set the password" : "choose a new password")
                + " (valid until " + token.expiresAt() + "):");
        System.out.println();
        System.out.println("  " + origin + "/admin/invite#" + token.token());
        System.out.println();
        System.out.println("Using the link signs out every other session of this account.");
        exit(0);
    }

    /**
     * Creates the owner account if needed (or restores an existing account to active owner), and issues
     * a single-use link: an invitation without a password yet, otherwise a password reset.
     */
    AccountStore.Token ownerLink(String login) {
        return transaction.execute(status -> {
            var account = accounts.byLogin(login);
            String id;
            if (account.isEmpty()) {
                id = accounts.create(login, null, "owner", Set.of(), null);
            } else {
                var a = account.get();
                id = a.id();
                accounts.update(id, "owner", a.permissions(), true, a.memberId());
            }
            boolean hasPassword = accounts.byId(id).orElseThrow().passwordHash() != null;
            return accounts.issueToken(id, hasPassword ? "reset" : "invite", null);
        });
    }

    private void exit(int code) {
        int status = org.springframework.boot.SpringApplication.exit(context, () -> code);
        System.exit(status);
    }
}
