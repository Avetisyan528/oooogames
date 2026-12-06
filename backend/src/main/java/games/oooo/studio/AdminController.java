package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Blog, comments, inquiries, uploads and site settings for signed-in accounts. Authentication is
 * enforced for /api/admin/** in {@link WebConfig}; each operation checks its own permission here.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    static final long MAX_FILE_IMAGE_BYTES = 10L * 1024 * 1024;
    static final long MAX_FILE_VIDEO_BYTES = 150L * 1024 * 1024;
    private static final byte[] PNG = {(byte) 137, 80, 78, 71, 13, 10, 26, 10};

    private final StudioStore store;
    private final SettingsStore settings;
    private final JdbcClient db;
    private final PortfolioStore portfolio;
    private final RateLimiter limiter;
    private final Path uploadsDir;

    public AdminController(
            StudioStore store, SettingsStore settings, JdbcClient db, PortfolioStore portfolio, RateLimiter limiter,
            StudioProperties props) {
        this.store = store;
        this.settings = settings;
        this.db = db;
        this.portfolio = portfolio;
        this.limiter = limiter;
        this.uploadsDir = Path.of(props.uploadsDir()).toAbsolutePath().normalize();
    }

    // Posts

    @GetMapping("/posts")
    Map<String, Object> posts(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        // Drafts only for accounts that may edit or publish them, as for a single post below.
        List<Map<String, Object>> rows = store.allPosts().stream()
                .filter(p -> p.published() || canEdit(user, p) || user.can(CurrentUser.BLOG_PUBLISH))
                .map(p -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("post", p);
                    row.put("canEdit", canEdit(user, p));
                    return row;
                })
                .toList();
        return Map.of(
                "posts", rows,
                "canCreate", user.can(CurrentUser.BLOG_WRITE),
                "canPublish", user.can(CurrentUser.BLOG_PUBLISH));
    }

    /** A post including drafts, for the editor and preview. */
    @GetMapping("/posts/{id:[a-zA-Z0-9-]+}")
    Map<String, Object> post(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        Post post = store.post(id).orElseThrow(() -> new ApiException(404, "Post not found."));
        if (!post.published() && !canEdit(user, post) && !user.can(CurrentUser.BLOG_PUBLISH)) throw CurrentUser.forbidden();
        return Map.of("post", post, "canEdit", canEdit(user, post));
    }

    @PostMapping("/posts")
    @Transactional
    public ResponseEntity<Map<String, Post>> createPost(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.BLOG_WRITE);
        Post.Draft draft = Post.fromInput(data);
        if (draft.published()) user.require(CurrentUser.BLOG_PUBLISH);
        String id = UUID.randomUUID().toString();
        try {
            store.insertPost(id, draft, Instant.now(), Db.now(), user.id());
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        return ResponseEntity.status(201).body(Map.of("post", store.post(id).orElseThrow()));
    }

    @PutMapping("/posts/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, Post> updatePost(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        Post existing = store.post(id).orElseThrow(() -> new ApiException(404, "Post not found."));
        if (!canEdit(user, existing)) throw CurrentUser.forbidden();
        Post.Draft draft = Post.fromInput(data);
        // Changing what is public (publishing, unpublishing, or editing a live story) needs publish rights.
        if ((existing.published() || draft.published()) && !user.can(CurrentUser.BLOG_PUBLISH))
            throw new ApiException(403, "Publishing and editing live stories need publish permission.");
        try {
            store.updatePost(id, draft, existing.slug());
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        return Map.of("post", store.post(id).orElseThrow());
    }

    @DeleteMapping("/posts/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> deletePost(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        Post existing = store.post(id).orElseThrow(() -> new ApiException(404, "Post not found."));
        boolean ownDraft = !existing.published() && canEdit(user, existing);
        if (!ownDraft && !(user.can(CurrentUser.BLOG_EDIT_ALL) && user.can(CurrentUser.BLOG_PUBLISH)))
            throw CurrentUser.forbidden();
        store.deletePost(id);
        return Map.of("ok", true);
    }

    private static boolean canEdit(CurrentUser user, Post post) {
        return user.can(CurrentUser.BLOG_EDIT_ALL)
                || (user.can(CurrentUser.BLOG_WRITE) && user.id().equals(post.createdBy()));
    }

    // Comments

    @GetMapping("/comments")
    Map<String, Object> comments(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.COMMENTS_MODERATE);
        return Map.of("comments", store.allComments());
    }

    @PutMapping("/comments/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> approveComment(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.COMMENTS_MODERATE);
        if (!store.approveComment(id)) throw new ApiException(404, "Comment not found.");
        return Map.of("ok", true);
    }

    @DeleteMapping("/comments/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> deleteComment(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.COMMENTS_MODERATE);
        if (!store.deleteComment(id)) throw new ApiException(404, "Comment not found.");
        return Map.of("ok", true);
    }

    // Inquiries

    /**
     * "My requests" ({@code scope=mine}): inquiries assigned to the account; the main administrator
     * also receives every unassigned (general) inquiry. {@code scope=all} is for inquiry managers.
     */
    @GetMapping("/inquiries")
    Map<String, Object> inquiries(
            @RequestParam(defaultValue = "mine") String scope, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        boolean manager = user.can(CurrentUser.INQUIRIES_MANAGE);
        List<StudioStore.Inquiry> list;
        if (scope.equals("all")) {
            if (!manager) throw CurrentUser.forbidden();
            list = store.inquiries(null, false);
        } else {
            list = store.inquiries(user.id(), user.owner());
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("inquiries", list);
        result.put("canManage", manager);
        result.put("statuses", StudioStore.INQUIRY_STATUSES);
        if (manager)
            result.put("assignees", db.sql("select a.id, coalesce(m.display_name, a.login) as name from accounts a"
                            + " left join team_members m on m.id = a.member_id where a.active order by name")
                    .query((rs, n) -> Map.of("id", rs.getString("id"), "name", rs.getString("name")))
                    .list());
        return result;
    }

    /** Status changes by whoever handles the inquiry; reassignment by inquiry managers only. */
    @PutMapping("/inquiries/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, StudioStore.Inquiry> updateInquiry(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        var inquiry = store.inquiry(id).orElseThrow(() -> new ApiException(404, "Inquiry not found."));
        boolean manager = user.can(CurrentUser.INQUIRIES_MANAGE);
        boolean mine = user.id().equals(inquiry.assigneeId()) || (user.owner() && inquiry.assigneeId() == null);
        if (!manager && !mine) throw CurrentUser.forbidden();
        String status = data.get("status") instanceof String s ? s : inquiry.status();
        if (!StudioStore.INQUIRY_STATUSES.contains(status)) throw new ApiException(400, "Choose a valid status.");
        String assignee = inquiry.assigneeId();
        if (data.containsKey("assigneeId")) {
            String requested = data.get("assigneeId") instanceof String s && !s.isEmpty() ? s : null;
            if (!Objects.equals(requested, assignee)) {
                if (!manager) throw new ApiException(403, "Only the studio administrator can reassign requests.");
                if (requested != null
                        && db.sql("select count(*) from accounts where id = :id and active")
                                        .param("id", requested)
                                        .query(Long.class)
                                        .single() == 0)
                    throw new ApiException(400, "Choose an active team account.");
                assignee = requested;
            }
        }
        store.updateInquiry(id, status, assignee);
        return Map.of("inquiry", store.inquiry(id).orElseThrow());
    }

    // Settings

    @GetMapping("/settings/hero")
    Map<String, Object> hero(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("hero", settings.hero());
    }

    @PutMapping("/settings/hero")
    Map<String, Object> saveHero(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("hero", settings.saveHero(data));
    }

    @GetMapping("/settings/socials")
    Map<String, Object> socials(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("socials", settings.socials());
    }

    @PutMapping("/settings/socials")
    Map<String, Object> saveSocials(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("socials", settings.saveSocials(data));
    }

    @GetMapping("/settings/legal/{type:[a-z]+}")
    Map<String, Object> legal(@PathVariable String type, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("document", settings.legal(type));
    }

    /** One language at a time, so a long page in three languages stays under the request size limit. */
    @PutMapping("/settings/legal/{type:[a-z]+}/{locale:[a-z]{2}}")
    Map<String, Object> saveLegal(
            @PathVariable String type,
            @PathVariable String locale,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("document", settings.saveLegal(type, locale, data));
    }

    @GetMapping("/settings/links")
    Map<String, Object> links(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("links", settings.links());
    }

    @PutMapping("/settings/links")
    Map<String, Object> saveLinks(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        return Map.of("links", settings.saveLinks(data));
    }

    // Uploads

    /**
     * Uploading needs a right to some content that shows images (the owner's settings and team, blog
     * posts, projects), and is capped per account so one account cannot fill the disk.
     */
    private void requireUploader(CurrentUser user) {
        boolean content = user.owner()
                || user.can(CurrentUser.BLOG_WRITE) || user.can(CurrentUser.BLOG_EDIT_ALL)
                || user.can(CurrentUser.PROJECTS_CREATE) || user.can(CurrentUser.PROJECTS_EDIT_ALL)
                || !portfolio.editableBy(user.id()).isEmpty();
        if (!content) throw CurrentUser.forbidden();
        if (limiter.limited("upload:" + user.id(), 60, Duration.ofHours(1)))
            throw new ApiException(429, "Too many uploads. Try again in an hour.");
    }

    /** Accepts {@code {"data": "<base64>"}}; only real JPEG, PNG and WebP files are stored. */
    @PostMapping("/uploads")
    ResponseEntity<Map<String, String>> upload(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user)
            throws IOException {
        requireUploader(user);
        if (!(data.get("data") instanceof String encoded) || !isBase64(encoded))
            throw new ApiException(400, "Invalid image.");
        byte[] file;
        try {
            file = Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException e) {
            throw new ApiException(400, "Invalid image.");
        }
        if (file.length > MAX_IMAGE_BYTES) throw new ApiException(413, "Choose an image smaller than 5 MB.");
        String extension = mediaExtension(file, file.length);
        if (extension == null || extension.equals("mp4") || extension.equals("webm"))
            throw new ApiException(400, "Only JPEG, PNG, and WebP images are supported.");
        String filename = UUID.randomUUID() + "." + extension;
        Files.write(uploadsDir.resolve(filename), file, StandardOpenOption.CREATE_NEW);
        return ResponseEntity.status(201).body(Map.of("url", "/uploads/" + filename));
    }

    /**
     * Streams a raw file body (images up to 10 MB, MP4/WebM video up to 150 MB) to disk without
     * buffering it in memory. The type comes from the file's magic bytes, never from the client.
     */
    @PostMapping("/uploads/file")
    ResponseEntity<Map<String, String>> uploadFile(
            HttpServletRequest request, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) throws IOException {
        requireUploader(user);
        if (request.getContentLengthLong() > MAX_FILE_VIDEO_BYTES)
            throw new ApiException(413, "Choose a video smaller than 150 MB or an image smaller than 10 MB.");
        Path temp = Files.createTempFile(uploadsDir, ".upload-", ".part");
        try {
            byte[] head = new byte[16];
            int headLength = 0;
            long total = 0;
            try (InputStream in = request.getInputStream(); OutputStream out = Files.newOutputStream(temp)) {
                byte[] buffer = new byte[64 * 1024];
                for (int n; (n = in.read(buffer)) != -1; ) {
                    if (headLength < head.length) {
                        int copy = Math.min(n, head.length - headLength);
                        System.arraycopy(buffer, 0, head, headLength, copy);
                        headLength += copy;
                    }
                    total += n;
                    if (total > MAX_FILE_VIDEO_BYTES)
                        throw new ApiException(413, "Choose a video smaller than 150 MB or an image smaller than 10 MB.");
                    out.write(buffer, 0, n);
                }
            }
            String extension = mediaExtension(head, headLength);
            if (extension == null)
                throw new ApiException(400, "Upload a JPEG, PNG or WebP image, or an MP4 or WebM video.");
            boolean video = extension.equals("mp4") || extension.equals("webm");
            if (!video && total > MAX_FILE_IMAGE_BYTES) throw new ApiException(413, "Choose an image smaller than 10 MB.");
            String filename = UUID.randomUUID() + "." + extension;
            // createTempFile makes the file owner-only (0600); nginx, which serves /uploads from the
            // shared volume as another user, needs to read it.
            if (temp.getFileSystem().supportedFileAttributeViews().contains("posix"))
                Files.setPosixFilePermissions(temp, PosixFilePermissions.fromString("rw-r--r--"));
            Files.move(temp, uploadsDir.resolve(filename), StandardCopyOption.ATOMIC_MOVE);
            return ResponseEntity.status(201).body(Map.of("url", "/uploads/" + filename, "kind", video ? "video" : "image"));
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    private static ApiException slugTaken() {
        return new ApiException(409, "That URL slug is already in use.");
    }

    private static boolean isBase64(String s) {
        int end = s.length();
        int padding = 0;
        while (end > 0 && s.charAt(end - 1) == '=' && padding < 2) {
            end--;
            padding++;
        }
        for (int i = 0; i < end; i++) {
            char c = s.charAt(i);
            if (!((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '+' || c == '/'))
                return false;
        }
        return true;
    }

    /** Detects the format from magic bytes; never trusts a client-supplied type or name. */
    static String mediaExtension(byte[] f, int length) {
        if (length >= 8 && Arrays.equals(Arrays.copyOf(f, 8), PNG)) return "png";
        if (length >= 3 && (f[0] & 0xff) == 0xff && (f[1] & 0xff) == 0xd8 && (f[2] & 0xff) == 0xff) return "jpg";
        if (length >= 12
                && new String(f, 0, 4, StandardCharsets.US_ASCII).equals("RIFF")
                && new String(f, 8, 4, StandardCharsets.US_ASCII).equals("WEBP")) return "webp";
        if (length >= 12 && new String(f, 4, 4, StandardCharsets.US_ASCII).equals("ftyp")) return "mp4";
        if (length >= 4 && (f[0] & 0xff) == 0x1a && (f[1] & 0xff) == 0x45 && (f[2] & 0xff) == 0xdf && (f[3] & 0xff) == 0xa3)
            return "webm";
        return null;
    }
}
