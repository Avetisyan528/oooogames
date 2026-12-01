package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** End-to-end API tests (ported from the original Node backend tests). */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StudioApiTest extends PostgresTestBase {
    static final String PASSWORD = "test-" + UUID.randomUUID();

    @DynamicPropertySource
    static void studio(DynamicPropertyRegistry registry) throws IOException {
        Path uploads = Files.createTempDirectory("oooo-uploads-");
        registry.add("studio.admin-password-hash", () -> PasswordHasher.hash(PASSWORD));
        registry.add("studio.uploads-dir", uploads::toString);
    }

    @Test
    void protectsDraftsModeratesCommentsAndValidatesSubmissions() {
        assertStatus(get("/api/admin/content", null), 401);
        assertStatus(send("POST", "/api/login", "{\"password\":\"wrong\"}", null, ORIGIN), 401);
        assertStatus(send("POST", "/api/login", login(), null, "https://untrusted.example"), 403);
        assertStatus(send("POST", "/api/login", login(), null, null), 403);

        Response signIn = send("POST", "/api/login", login(), null, ORIGIN);
        assertStatus(signIn, 200);
        String setCookie = signIn.raw().headers().firstValue("Set-Cookie").orElseThrow();
        assertThat(setCookie).contains("HttpOnly").contains("SameSite=Strict");
        String cookie = setCookie.split(";")[0];
        assertThat(get("/api/session", cookie).json()).containsEntry("authenticated", true);

        // Seed content from frontend/src/data/posts.json is imported into the fresh database.
        assertThat(get("/api/posts", null).list("posts")).anyMatch(p -> "inside-timesplit".equals(p.get("slug")));

        String draft = """
                {"title":"QA draft","slug":"qa-draft","category":"Blog","date":"2026-09-17","author":"Test",
                 "excerpt":"Test excerpt","body":"Test body","image":"","videoUrl":"","published":false,
                 "placeholder":false}""";
        Response created = send("POST", "/api/admin/posts", draft, cookie, ORIGIN);
        assertStatus(created, 201);
        @SuppressWarnings("unchecked")
        String id = (String) ((java.util.Map<String, Object>) created.json().get("post")).get("id");
        assertThat(get("/api/posts", null).list("posts")).noneMatch(p -> id.equals(p.get("id")));
        assertStatus(send("POST", "/api/admin/posts", draft, cookie, ORIGIN), 409);
        assertStatus(send("POST", "/api/admin/posts", draft.replace("\"Blog\"", "\"Other\""), cookie, ORIGIN), 400);

        String published = draft.replace("\"published\":false", "\"published\":true");
        assertStatus(send("PUT", "/api/admin/posts/" + id, published, cookie, ORIGIN), 200);
        assertThat(get("/api/posts", null).list("posts").getFirst()).containsEntry("id", id);
        assertStatus(send("PUT", "/api/admin/posts/missing-id", published, cookie, ORIGIN), 404);

        String comment = "{\"name\":\"Test reader\",\"message\":\"A sample comment.\"}";
        assertStatus(send("POST", "/api/posts/qa-draft/comments", comment, null, ORIGIN), 201);
        assertStatus(send("POST", "/api/posts/no-such-post/comments", comment, null, ORIGIN), 404);
        assertThat(get("/api/posts/qa-draft/comments", null).list("comments")).isEmpty();

        String commentId = (String) get("/api/admin/content", cookie).list("comments").stream()
                .filter(c -> id.equals(c.get("postId")))
                .findFirst()
                .orElseThrow()
                .get("id");
        assertStatus(send("PUT", "/api/admin/comments/" + commentId, null, cookie, ORIGIN), 200);
        assertThat(get("/api/posts/qa-draft/comments", null).list("comments"))
                .singleElement()
                .satisfies(c -> assertThat(c).containsOnlyKeys("id", "name", "message", "createdAt"));

        assertStatus(send("POST", "/api/contact", "{\"name\":\"Test\",\"email\":\"bad\",\"message\":\"Hello\"}",
                null, ORIGIN), 400);
        assertStatus(send("POST", "/api/contact", """
                {"name":"QA","email":"qa@example.invalid","message":"This is a test inquiry only.",
                 "service":"prototyping"}""", null, ORIGIN), 201);
        assertStatus(send("POST", "/api/contact", "{\"name\":\"x\"}", null, ORIGIN), 400);
        assertStatus(send("POST", "/api/contact", "not json", null, ORIGIN), 400);
        assertThat(get("/api/admin/content", cookie).list("inquiries")).hasSize(1);

        String svg = Base64.getEncoder().encodeToString("<svg onload=\"alert(1)\"></svg>".getBytes());
        assertStatus(send("POST", "/api/admin/uploads", "{\"data\":\"" + svg + "\"}", cookie, ORIGIN), 400);
        String png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTpcAAAAASUVORK5CYII=";
        Response upload = send("POST", "/api/admin/uploads", "{\"data\":\"" + png + "\"}", cookie, ORIGIN);
        assertStatus(upload, 201);
        String url = (String) upload.json().get("url");
        assertThat(url).matches("/uploads/[0-9a-f-]+\\.png");
        assertStatus(get(url, null), 200);
        assertThat(get("/uploads/..%2F..%2Fpom.xml", null).status()).isIn(400, 404);

        assertStatus(send("DELETE", "/api/admin/posts/" + id, null, cookie, ORIGIN), 200);
        assertThat(get("/api/admin/content", cookie).list("comments")).noneMatch(c -> id.equals(c.get("postId")));

        assertStatus(send("POST", "/api/logout", null, cookie, ORIGIN), 200);
        assertStatus(get("/api/admin/content", cookie), 401);
    }

    @Test
    void rejectsOversizedAndNonJsonBodies() {
        String big = "{\"name\":\"" + "x".repeat(ApiGuardFilter.JSON_LIMIT) + "\"}";
        assertStatus(send("POST", "/api/contact", big, null, ORIGIN), 413);
        Response plain = send("POST", "/api/unknown", null, null, ORIGIN);
        assertStatus(plain, 415);
        assertStatus(get("/api/unknown", null), 404);
        assertThat(get("/api/unknown", null).json()).containsEntry("error", "Not found.");
    }

    @Test
    void verifiesHashesCreatedByNodeSetup() {
        String nodeHash = "0123456789abcdef0123456789abcdef:b9e4c0458defb164feba9d9ffbec86e4ddffb2a590e4afa11b8a170"
                + "fbd1512180c3a5eefbb59f1d53515369c1639cc3cf7f291109291b9082c04aebd75e4c8cb";
        assertThat(PasswordHasher.matches("correct horse battery staple", nodeHash)).isTrue();
        assertThat(PasswordHasher.matches("wrong", nodeHash)).isFalse();
        assertThat(PasswordHasher.matches("x", "garbage")).isFalse();
    }

    private static String login() {
        return "{\"password\":\"" + PASSWORD + "\"}";
    }
}
