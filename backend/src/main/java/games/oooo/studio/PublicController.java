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
    private final PortfolioStore portfolio;
    private final ServiceStore services;
    private final SettingsStore settings;
    private final RateLimiter limiter;

    public PublicController(
            StudioStore store, PortfolioStore portfolio, ServiceStore services, SettingsStore settings,
            RateLimiter limiter) {
        this.store = store;
        this.portfolio = portfolio;
        this.services = services;
        this.settings = settings;
        this.limiter = limiter;
    }

    /** Admin-managed site settings: the homepage hero and the footer's visible social links. */
    @GetMapping("/site")
    Map<String, Object> site() {
        return Map.of("hero", settings.hero(), "socials", settings.visibleSocials());
    }

    /** The privacy policy or terms of use in every language that has text: {@code {document: {en: ...}}}. */
    @GetMapping("/legal/{type:[a-z]+}")
    Map<String, Object> legal(@PathVariable String type) {
        return Map.of("document", settings.legal(type));
    }

    /** The /links page, visible links only. */
    @GetMapping("/links")
    Map<String, Object> links() {
        return Map.of("links", settings.publicLinks(), "socials", settings.visibleSocials());
    }

    @GetMapping("/posts")
    Map<String, List<Post>> posts() {
        return Map.of("posts", store.publishedPosts());
    }

    /** A published post, or {@code {"redirect": "<current slug>"}} when the slug was renamed. */
    @GetMapping("/posts/{slug:[a-z0-9-]+}")
    Map<String, Object> post(@PathVariable String slug) {
        var post = store.publishedPost(slug);
        if (post.isPresent()) return Map.of("post", post.get());
        return store.postRedirect(slug)
                .<Map<String, Object>>map(s -> Map.of("redirect", s))
                .orElseThrow(() -> new ApiException(404, "Story not found."));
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

    /**
     * Saves an inquiry. A selected service routes it to that service's first responsible team member
     * with active access; a project (and optionally one of its gallery items) records where the visitor
     * started. Without a responsible member the inquiry stays unassigned, in the main administrator's inbox.
     */
    @PostMapping("/contact")
    ResponseEntity<Map<String, Object>> contact(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        if (limiter.limited("contact:" + request.getRemoteAddr(), 5, Duration.ofMinutes(10)))
            throw new ApiException(429, "Please wait before sending another message.");
        // Honeypot: bots fill the hidden "website" field. Pretend success.
        if (Input.truthy(data.get("website"))) return ResponseEntity.ok(Map.of("ok", true));
        String name = Input.text(data, "name", 100);
        String email = Input.text(data, "email", 254);
        String message = Input.text(data, "message", 10_000);
        String serviceInput = Input.text(data, "service", 100);
        if (name.isEmpty() || !EMAIL.matcher(email).matches() || message.length() < 10)
            throw new ApiException(
                    400, "Please add your name, a valid email, and a message of at least 10 characters.");

        String projectSlug = Input.text(data, "project", 100);
        var project = I18n.isSlug(projectSlug) ? portfolio.publishedBySlug(projectSlug).orElse(null) : null;
        String requestedMedia = Input.text(data, "media", 100);
        String mediaId = project != null && project.media().stream().anyMatch(m -> m.id().equals(requestedMedia))
                ? requestedMedia
                : null;
        var service = I18n.isSlug(serviceInput) ? services.bySlug(serviceInput, true).orElse(null) : null;
        if (service == null && project != null && !project.services().isEmpty())
            service = services.byId(project.services().getFirst().id()).orElse(null);
        String assignee = service == null ? null : services.assignee(service.id()).orElse(null);

        String id = UUID.randomUUID().toString();
        store.addInquiry(new StudioStore.NewInquiry(
                id,
                name,
                email,
                message,
                service != null ? service.slug() : serviceInput,
                service == null ? null : service.id(),
                project == null ? null : project.id(),
                mediaId,
                Input.text(data, "references", 2000),
                I18n.locale(data.get("locale")),
                assignee,
                Instant.now()));
        return ResponseEntity.status(201).body(Map.of("ok", true, "reference", reference(id)));
    }

    /** A short code the visitor can quote: the first eight characters of the inquiry id. */
    static String reference(String id) {
        return id.substring(0, 8).toUpperCase(java.util.Locale.ROOT);
    }

    private Post publishedPost(String slug) {
        return store.publishedPost(slug).orElseThrow(() -> new ApiException(404, "Story not found."));
    }
}
