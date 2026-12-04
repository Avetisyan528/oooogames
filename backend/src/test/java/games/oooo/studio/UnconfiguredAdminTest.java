package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * A fresh install without ADMIN_PASSWORD_HASH: nobody can sign in until the one-time owner link
 * ({@code --owner-invite}) is used; the same command later recovers access with a reset link.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class UnconfiguredAdminTest extends PostgresTestBase {

    @DynamicPropertySource
    static void studio(DynamicPropertyRegistry registry) throws IOException {
        database(registry, "studio_unconfigured");
        String uploads = Files.createTempDirectory("oooo-uploads-").toString();
        registry.add("studio.admin-password-hash", () -> "");
        registry.add("studio.uploads-dir", () -> uploads);
    }

    @Autowired
    OwnerBootstrap bootstrap;

    @Test
    void establishesAndRecoversTheMainAdministratorWithSingleUseLinks() {
        assertThat(get("/api/session", null).json()).containsEntry("configured", false);
        assertStatus(post("/api/login", Map.of("login", "admin", "password", "anything at all"), null), 401);

        var invite = bootstrap.ownerLink("owner@example.invalid");
        assertThat(invite.purpose()).isEqualTo("invite");
        assertThat(get("/api/session", null).json()).containsEntry("configured", true);
        assertThat(post("/api/invitations/inspect", Map.of("token", invite.token()), null).json())
                .containsEntry("login", "owner@example.invalid")
                .containsEntry("purpose", "invite");
        assertStatus(post("/api/invitations/accept", Map.of("token", invite.token(), "password", "short"), null), 400);
        Response accepted = post("/api/invitations/accept", Map.of("token", invite.token(), "password", "first owner password"), null);
        assertStatus(accepted, 200);
        String firstSession = accepted.cookie();
        assertThat(get("/api/session", firstSession).json()).containsEntry("authenticated", true);
        // Single use.
        assertStatus(post("/api/invitations/accept", Map.of("token", invite.token(), "password", "another password!"), null), 404);

        // Forgotten password: the same command issues a reset link; using it ends every old session.
        var reset = bootstrap.ownerLink("owner@example.invalid");
        assertThat(reset.purpose()).isEqualTo("reset");
        assertStatus(post("/api/invitations/accept", Map.of("token", reset.token(), "password", "recovered owner password"), null), 200);
        assertStatus(get("/api/admin/me", firstSession), 401);
        assertStatus(post("/api/login", Map.of("login", "owner@example.invalid", "password", "first owner password"), null), 401);
        signIn("owner@example.invalid", "recovered owner password");
    }
}
