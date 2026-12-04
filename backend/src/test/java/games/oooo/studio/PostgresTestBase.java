package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Shares one PostgreSQL container across all test classes (each class gets its own database, so
 * account state never leaks between them) and provides a small HTTP client.
 */
abstract class PostgresTestBase {
    static final String ORIGIN = "http://localhost:3000";
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");

    static {
        POSTGRES.start();
    }

    /** Creates a fresh database for one test class and points the application at it. */
    static void database(DynamicPropertyRegistry registry, String name) {
        try (var connection = DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                var statement = connection.createStatement()) {
            statement.execute("drop database if exists " + name);
            statement.execute("create database " + name);
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        String url = POSTGRES.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + name + "$1");
        registry.add("spring.datasource.url", () -> url);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("studio.public-origin", () -> ORIGIN);
    }

    @Value("${local.server.port}")
    int port;

    @Autowired
    RateLimiter limiter;

    /** Every request comes from 127.0.0.1, so sign-in limits would otherwise carry over between tests. */
    @BeforeEach
    void resetRateLimits() {
        limiter.reset();
    }

    final HttpClient http = HttpClient.newHttpClient();

    record Response(int status, String body, HttpResponse<String> raw) {
        Map<String, Object> json() {
            return JsonParserFactory.getJsonParser().parseMap(body);
        }

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> list(String key) {
            return (List<Map<String, Object>>) json().get(key);
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> map(String key) {
            return (Map<String, Object>) json().get(key);
        }

        String cookie() {
            return raw.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
        }
    }

    Response send(String method, String path, String json, String cookie, String origin) {
        return send(method, path, json, cookie, origin, Map.of());
    }

    Response send(String method, String path, String json, String cookie, String origin, Map<String, String> headers) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json));
        if (json != null) builder.header("Content-Type", "application/json");
        if (origin != null) builder.header("Origin", origin);
        if (cookie != null) builder.header("Cookie", cookie);
        headers.forEach(builder::header);
        try {
            HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            return new Response(response.statusCode(), response.body(), response);
        } catch (IOException | InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    Response get(String path, String cookie) {
        return send("GET", path, null, cookie, null);
    }

    Response post(String path, Object body, String cookie) {
        return send("POST", path, Json.write(body), cookie, ORIGIN);
    }

    Response put(String path, Object body, String cookie) {
        return send("PUT", path, Json.write(body), cookie, ORIGIN);
    }

    /** Signs in and returns the session cookie ("oooo_session=..."). */
    String signIn(String login, String password) {
        Response response = post("/api/login", Map.of("login", login, "password", password), null);
        assertStatus(response, 200);
        return response.cookie();
    }

    static void assertStatus(Response response, int expected) {
        assertThat(response.status()).as(response.body()).isEqualTo(expected);
    }
}
