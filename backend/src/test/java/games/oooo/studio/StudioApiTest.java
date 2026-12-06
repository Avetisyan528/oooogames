package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * End-to-end API tests: owner migration from the legacy shared password, CSRF and body limits,
 * drafts, comments, contact validation and uploads.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StudioApiTest extends PostgresTestBase {
    static final String PASSWORD = "test-" + UUID.randomUUID();

    @DynamicPropertySource
    static void studio(DynamicPropertyRegistry registry) throws IOException {
        database(registry, "studio_api");
        Path uploads = Files.createTempDirectory("oooo-uploads-");
        registry.add("studio.admin-password-hash", () -> PasswordHasher.hash(PASSWORD));
        registry.add("studio.uploads-dir", uploads::toString);
    }

    @Autowired
    JdbcClient db;

    @Test
    void migratesTheSharedPasswordToAnOwnerAccountAndUpgradesItsHash() {
        assertThat(get("/api/session", null).json()).containsEntry("configured", true).containsEntry("authenticated", false);
        assertStatus(post("/api/login", Map.of("login", "admin", "password", "wrong"), null), 401);
        assertStatus(post("/api/login", Map.of("login", "nobody", "password", PASSWORD), null), 401);
        String cookie = signIn("admin", PASSWORD);
        assertThat(db.sql("select password_hash from accounts where login = 'admin'").query(String.class).single())
                .startsWith("$argon2id$v=19$");
        // The upgraded hash still accepts the same password; sign-in names are case-insensitive.
        signIn("ADMIN", PASSWORD);
        @SuppressWarnings("unchecked")
        Map<String, Object> user = (Map<String, Object>) get("/api/session", cookie).json().get("user");
        assertThat(user).containsEntry("role", "owner").containsEntry("login", "admin");
    }

    @Test
    void protectsDraftsModeratesCommentsAndValidatesSubmissions() {
        assertStatus(get("/api/admin/posts", null), 401);
        String login = Json.write(Map.of("login", "admin", "password", PASSWORD));
        assertStatus(send("POST", "/api/login", login, null, "https://untrusted.example"), 403);
        assertStatus(send("POST", "/api/login", login, null, null), 403);

        Response signIn = send("POST", "/api/login", login, null, ORIGIN);
        assertStatus(signIn, 200);
        String setCookie = signIn.raw().headers().firstValue("Set-Cookie").orElseThrow();
        assertThat(setCookie).contains("HttpOnly").contains("SameSite=Strict");
        String cookie = signIn.cookie();
        assertThat(get("/api/session", cookie).json()).containsEntry("authenticated", true);

        // Seed content from frontend/src/data/posts.json is imported into the fresh database, localized.
        assertThat(get("/api/posts", null).list("posts"))
                .anySatisfy(p -> {
                    assertThat(p).containsEntry("slug", "inside-timesplit");
                    assertThat(p.get("title")).isEqualTo(Map.of("en", "A little time. A lot of possibilities."));
                });

        Map<String, Object> draft = new LinkedHashMap<>(Map.of(
                "title", Map.of("en", "QA draft", "hy", "Փորձնական"),
                "slug", "qa-draft",
                "category", "Blog",
                "date", "2026-09-17",
                "author", "Test",
                "excerpt", Map.of("en", "Test excerpt"),
                "body", Map.of("en", "Test body"),
                "published", false));
        Response created = post("/api/admin/posts", draft, cookie);
        assertStatus(created, 201);
        String id = (String) created.map("post").get("id");
        assertThat(get("/api/posts", null).list("posts")).noneMatch(p -> id.equals(p.get("id")));
        assertStatus(get("/api/posts/qa-draft", null), 404);
        assertStatus(post("/api/admin/posts", draft, cookie), 409);
        draft.put("category", "Other");
        assertStatus(post("/api/admin/posts", draft, cookie), 400);
        draft.put("category", "Blog");

        draft.put("published", true);
        assertStatus(put("/api/admin/posts/" + id, draft, cookie), 200);
        assertThat(get("/api/posts", null).list("posts").getFirst()).containsEntry("id", id);
        assertThat(get("/api/posts/qa-draft", null).map("post").get("title"))
                .isEqualTo(Map.of("en", "QA draft", "hy", "Փորձնական"));
        assertStatus(put("/api/admin/posts/missing-id", draft, cookie), 404);

        // Scheduled posts stay hidden until their date.
        Map<String, Object> scheduled = new LinkedHashMap<>(draft);
        scheduled.put("slug", "qa-future");
        scheduled.put("date", "2999-01-01");
        assertStatus(post("/api/admin/posts", scheduled, cookie), 201);
        assertStatus(get("/api/posts/qa-future", null), 404);

        // Renamed slugs keep resolving.
        draft.put("slug", "qa-renamed");
        assertStatus(put("/api/admin/posts/" + id, draft, cookie), 200);
        assertThat(get("/api/posts/qa-draft", null).json()).containsEntry("redirect", "qa-renamed");

        String comment = "{\"name\":\"Test reader\",\"message\":\"A sample comment.\"}";
        assertStatus(send("POST", "/api/posts/qa-renamed/comments", comment, null, ORIGIN), 201);
        assertStatus(send("POST", "/api/posts/no-such-post/comments", comment, null, ORIGIN), 404);
        assertThat(get("/api/posts/qa-renamed/comments", null).list("comments")).isEmpty();

        String commentId = (String) get("/api/admin/comments", cookie).list("comments").stream()
                .filter(c -> id.equals(c.get("postId")))
                .findFirst()
                .orElseThrow()
                .get("id");
        assertStatus(send("PUT", "/api/admin/comments/" + commentId, null, cookie, ORIGIN), 200);
        assertThat(get("/api/posts/qa-renamed/comments", null).list("comments"))
                .singleElement()
                .satisfies(c -> assertThat(c).containsOnlyKeys("id", "name", "message", "createdAt"));

        assertStatus(send("POST", "/api/contact", "{\"name\":\"Test\",\"email\":\"bad\",\"message\":\"Hello\"}",
                null, ORIGIN), 400);
        Response contact = send("POST", "/api/contact", """
                {"name":"QA","email":"qa@example.invalid","message":"This is a test inquiry only.",
                 "service":"prototyping"}""", null, ORIGIN);
        assertStatus(contact, 201);
        assertThat((String) contact.json().get("reference")).matches("[0-9A-F]{8}");
        assertStatus(send("POST", "/api/contact", "{\"name\":\"x\"}", null, ORIGIN), 400);
        assertStatus(send("POST", "/api/contact", "not json", null, ORIGIN), 400);
        // No responsible member for prototyping yet: the inquiry waits, unassigned, in the owner's inbox.
        assertThat(get("/api/admin/inquiries", cookie).list("inquiries"))
                .singleElement()
                .satisfies(i -> {
                    assertThat(i).containsEntry("service", "prototyping").containsEntry("status", "new");
                    assertThat(i.get("assigneeId")).isNull();
                });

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
        assertThat(get("/api/admin/comments", cookie).list("comments")).noneMatch(c -> id.equals(c.get("postId")));

        assertStatus(send("POST", "/api/logout", null, cookie, ORIGIN), 200);
        assertStatus(get("/api/admin/posts", cookie), 401);
    }

    @Test
    void onlyFailedSignInsCountAgainstAnAccountName() {
        // Each attempt comes from its own address (nginx sets X-Forwarded-For), so only the
        // per-account-name limit applies. Successful sign-ins never use it up.
        for (int i = 0; i < 12; i++) assertStatus(signInFrom("admin", PASSWORD, "10.0.0." + i), 200);
        // 50 failures, from anywhere, pause that name for 15 minutes, even with the right password.
        for (int i = 0; i < 50; i++) assertStatus(signInFrom("admin", "wrong password", "10.0.1." + i), 401);
        assertStatus(signInFrom("admin", PASSWORD, "10.0.2.1"), 429);
    }

    private Response signInFrom(String login, String password, String address) {
        return send("POST", "/api/login", Json.write(Map.of("login", login, "password", password)), null, ORIGIN,
                Map.of("X-Forwarded-For", address));
    }

    @Test
    void streamsRawVideoAndImageUploadsDetectedByContent() throws Exception {
        String cookie = signIn("admin", PASSWORD);
        byte[] mp4 = new byte[64];
        System.arraycopy("ftypisom".getBytes(), 0, mp4, 4, 8);
        HttpResponse<String> video = rawUpload(mp4, cookie, ORIGIN);
        assertThat(video.statusCode()).as(video.body()).isEqualTo(201);
        assertThat(video.body()).contains(".mp4").contains("\"kind\":\"video\"");
        assertThat(rawUpload("<html>".getBytes(), cookie, ORIGIN).statusCode()).isEqualTo(400);
        assertThat(rawUpload(mp4, null, ORIGIN).statusCode()).isEqualTo(401);
        assertThat(rawUpload(mp4, cookie, "https://untrusted.example").statusCode()).isEqualTo(403);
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
        assertThat(Passwords.verify("correct horse battery staple", Passwords.LEGACY_PREFIX + nodeHash)).isTrue();

        String argon = Passwords.hash("a long enough password");
        assertThat(argon).startsWith("$argon2id$v=19$m=19456,t=2,p=1$");
        assertThat(Passwords.verify("a long enough password", argon)).isTrue();
        assertThat(Passwords.verify("another password!!", argon)).isFalse();
        assertThat(Passwords.needsRehash(argon)).isFalse();
        assertThat(Passwords.verify("x", "$argon2id$v=19$m=999999999,t=1,p=1$AAAA$AAAA")).isFalse();
    }

    @Test
    void redirectsUnprefixedUrlsBySavedChoiceThenAcceptLanguage() {
        assertThat(LocaleController.negotiate("ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7")).isEqualTo("ru");
        assertThat(LocaleController.negotiate("de-DE,de;q=0.9,hy;q=0.8,ru;q=0.5")).isEqualTo("hy");
        assertThat(LocaleController.negotiate("en;q=0.2, hy-AM;q=0.9")).isEqualTo("hy");
        assertThat(LocaleController.negotiate("ru;q=0, fr")).isEqualTo("en");
        assertThat(LocaleController.negotiate("*")).isEqualTo("en");
        assertThat(LocaleController.negotiate("not a header;;q=x")).isEqualTo("en");

        assertThat(LocaleController.publicPath("/")).isEqualTo("/");
        assertThat(LocaleController.publicPath("/games/timesplit")).isEqualTo("/portfolio/timesplit");
        assertThat(LocaleController.publicPath("/oooogames/blog/x?y=1")).isEqualTo("/blog/x?y=1");
        assertThat(LocaleController.publicPath("/team")).isEqualTo("/about#team");
        assertThat(LocaleController.publicPath("//evil.example/x")).isEqualTo("/");
        assertThat(LocaleController.publicPath("/a/../b")).isEqualTo("/");

        Response response = send("GET", "/api/locale-redirect", null, null, null,
                Map.of("X-Original-URI", "/portfolio/timesplit", "Accept-Language", "hy-AM,hy;q=0.9,en;q=0.5"));
        assertStatus(response, 302);
        assertThat(response.raw().headers().firstValue("Location")).hasValue("/hy/portfolio/timesplit");
        Response saved = send("GET", "/api/locale-redirect", null, "oooo_locale=ru", null,
                Map.of("X-Original-URI", "/", "Accept-Language", "hy"));
        assertThat(saved.raw().headers().firstValue("Location")).hasValue("/ru/");
    }

    private HttpResponse<String> rawUpload(byte[] body, String cookie, String origin) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/admin/uploads/file"))
                .header("Content-Type", "application/octet-stream")
                .header("Origin", origin)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body));
        if (cookie != null) builder.header("Cookie", cookie);
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }
}
