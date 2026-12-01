package games.oooo.studio;

import java.util.Arrays;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("studio")
public record StudioProperties(
        String adminPasswordHash,
        String publicOrigin,
        boolean cookieSecure,
        String uploadsDir,
        String seedFile) {

    private static final List<String> DEV_ORIGINS = List.of(
            "http://127.0.0.1:3000", "http://localhost:3000",
            "http://127.0.0.1:3001", "http://localhost:3001");

    public StudioProperties {
        adminPasswordHash = adminPasswordHash == null ? "" : adminPasswordHash.strip();
        publicOrigin = publicOrigin == null ? "" : publicOrigin.strip();
        for (String origin : origins(publicOrigin))
            if (!origin.matches("https?://[^/]+"))
                throw new IllegalArgumentException(
                        "PUBLIC_ORIGIN must be an origin without a path or trailing slash.");
    }

    public boolean adminConfigured() {
        return !adminPasswordHash.isEmpty();
    }

    /** Origins allowed to send state-changing requests. */
    public List<String> allowedOrigins() {
        return publicOrigin.isEmpty() ? DEV_ORIGINS : origins(publicOrigin);
    }

    private static List<String> origins(String value) {
        return Arrays.stream(value.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList();
    }
}
