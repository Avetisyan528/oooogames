package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Administration stays closed until ADMIN_PASSWORD_HASH is configured. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class UnconfiguredAdminTest extends PostgresTestBase {

    @DynamicPropertySource
    static void studio(DynamicPropertyRegistry registry) throws IOException {
        String uploads = Files.createTempDirectory("oooo-uploads-").toString();
        registry.add("studio.admin-password-hash", () -> "");
        registry.add("studio.uploads-dir", () -> uploads);
    }

    @Test
    void loginIsUnavailable() {
        assertThat(get("/api/session", null).json()).containsEntry("configured", false);
        assertStatus(send("POST", "/api/login", "{\"password\":\"anything\"}", null, ORIGIN), 503);
    }
}
