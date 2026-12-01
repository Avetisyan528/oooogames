package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints for site visitors. Drafts and unapproved comments are never returned here. */
@RestController
@RequestMapping("/api")
public class PublicController {
    private static final Pattern EMAIL = Pattern.compile("\\S+@\\S+\\.\\S+");

    private final StudioStore store;
    private final RateLimiter limiter;

    public PublicController(StudioStore store, RateLimiter limiter) {
        this.store = store;
        this.limiter = limiter;
    }

    @GetMapping("/posts")
    Map<String, List<Post>> posts() {
        return Map.of("posts", store.publishedPosts());
    }

    @GetMapping("/posts/{slug:[a-z0-9-]+}/comments")
    Map<String, List<StudioStore.PublicComment>> comments(@PathVariable String slug) {
        return Map.of("comments", store.approvedComments(publishedPost(slug).id()));
    }

    @PostMapping("/posts/{slug:[a-z0-9-]+}/comments")
    ResponseEntity<Map<String, Boolean>> addComment(
            @PathVariable String slug, @RequestBody Map<String, Object> data, HttpServletRequest request) {
        Post post = publishedPost(slug);
        if (limiter.limited("comment:" + request.getRemoteAddr(), 5, Duration.ofMinutes(10)))
            throw new ApiException(429, "Please wait before submitting another comment.");
        String name = Input.text(data, "name", 80);
        String message = Input.text(data, "message", 2000);
        if (name.isEmpty() || message.length() < 3)
            throw new ApiException(400, "Add your name and a comment of at least three characters.");
        if (!store.addPendingComment(UUID.randomUUID().toString(), post.id(), name, message))
            throw new ApiException(404, "Story not found.");
        return ResponseEntity.status(201).body(Map.of("ok", true));
    }

    @PostMapping("/contact")
    ResponseEntity<Map<String, Boolean>> contact(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        if (limiter.limited("contact:" + request.getRemoteAddr(), 5, Duration.ofMinutes(10)))
            throw new ApiException(429, "Please wait before sending another message.");
        // Honeypot: bots fill the hidden "website" field. Pretend success.
        if (Input.truthy(data.get("website"))) return ResponseEntity.ok(Map.of("ok", true));
        String name = Input.text(data, "name", 100);
        String email = Input.text(data, "email", 254);
        String message = Input.text(data, "message", 10_000);
        String service = Input.text(data, "service", 100);
        if (name.isEmpty() || !EMAIL.matcher(email).matches() || message.length() < 10)
            throw new ApiException(
                    400, "Please add your name, a valid email, and a message of at least 10 characters.");
        store.addInquiry(UUID.randomUUID().toString(), name, email, message, service, Instant.now());
        return ResponseEntity.status(201).body(Map.of("ok", true));
    }

    private Post publishedPost(String slug) {
        return store.publishedPost(slug).orElseThrow(() -> new ApiException(404, "Story not found."));
    }
}
