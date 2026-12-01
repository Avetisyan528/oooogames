package games.oooo.studio;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administrator endpoints. Authentication is enforced for /api/admin/** in {@link WebConfig}. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final byte[] PNG = {(byte) 137, 80, 78, 71, 13, 10, 26, 10};

    private final StudioStore store;
    private final Path uploadsDir;

    public AdminController(StudioStore store, StudioProperties props) {
        this.store = store;
        this.uploadsDir = Path.of(props.uploadsDir()).toAbsolutePath().normalize();
    }

    @GetMapping("/content")
    Map<String, Object> content() {
        return Map.of(
                "posts", store.allPosts(),
                "inquiries", store.allInquiries(),
                "comments", store.allComments());
    }

    @PostMapping("/posts")
    ResponseEntity<Map<String, Post>> createPost(@RequestBody Map<String, Object> data) {
        Post post = Post.fromInput(data, UUID.randomUUID().toString(), StudioStore.now());
        try {
            store.insertPost(post, Instant.now());
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        return ResponseEntity.status(201).body(Map.of("post", post));
    }

    @PutMapping("/posts/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, Post> updatePost(@PathVariable String id, @RequestBody Map<String, Object> data) {
        if (!store.postExists(id)) throw new ApiException(404, "Post not found.");
        Post post = Post.fromInput(data, id, StudioStore.now());
        try {
            store.updatePost(post);
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        return Map.of("post", post);
    }

    @DeleteMapping("/posts/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> deletePost(@PathVariable String id) {
        if (!store.deletePost(id)) throw new ApiException(404, "Post not found.");
        return Map.of("ok", true);
    }

    @PutMapping("/comments/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> approveComment(@PathVariable String id) {
        if (!store.approveComment(id)) throw new ApiException(404, "Comment not found.");
        return Map.of("ok", true);
    }

    @DeleteMapping("/comments/{id:[a-zA-Z0-9-]+}")
    Map<String, Boolean> deleteComment(@PathVariable String id) {
        if (!store.deleteComment(id)) throw new ApiException(404, "Comment not found.");
        return Map.of("ok", true);
    }

    /** Accepts {@code {"data": "<base64>"}}; only real JPEG, PNG and WebP files are stored. */
    @PostMapping("/uploads")
    ResponseEntity<Map<String, String>> upload(@RequestBody Map<String, Object> data) throws IOException {
        if (!(data.get("data") instanceof String encoded) || !isBase64(encoded))
            throw new ApiException(400, "Invalid image.");
        byte[] file;
        try {
            file = Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException e) {
            throw new ApiException(400, "Invalid image.");
        }
        if (file.length > MAX_IMAGE_BYTES) throw new ApiException(413, "Choose an image smaller than 5 MB.");
        String extension = imageExtension(file);
        if (extension == null) throw new ApiException(400, "Only JPEG, PNG, and WebP images are supported.");
        String filename = UUID.randomUUID() + "." + extension;
        Files.write(uploadsDir.resolve(filename), file, StandardOpenOption.CREATE_NEW);
        return ResponseEntity.status(201).body(Map.of("url", "/uploads/" + filename));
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
    private static String imageExtension(byte[] f) {
        if (f.length >= 8 && Arrays.equals(Arrays.copyOf(f, 8), PNG)) return "png";
        if (f.length >= 3 && (f[0] & 0xff) == 0xff && (f[1] & 0xff) == 0xd8 && (f[2] & 0xff) == 0xff) return "jpg";
        if (f.length >= 12
                && new String(f, 0, 4, StandardCharsets.US_ASCII).equals("RIFF")
                && new String(f, 8, 4, StandardCharsets.US_ASCII).equals("WEBP")) return "webp";
        return null;
    }
}
