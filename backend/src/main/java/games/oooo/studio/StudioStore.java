package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** All SQL for posts, comments and inquiries. */
@Repository
public class StudioStore {

    public record Comment(
            String id, String postId, String postTitle, String name, String message, boolean approved,
            String createdAt) {}

    public record PublicComment(String id, String name, String message, String createdAt) {}

    public record Inquiry(String id, String name, String email, String message, String service, String createdAt) {}

    private static final String POST_COLUMNS = "id, title, slug, category, excerpt, body, image, video_url, author,"
            + " publish_date, published, placeholder, updated_at";

    private final JdbcClient db;

    public StudioStore(JdbcClient db) {
        this.db = db;
    }

    // Posts

    /** Published posts, newest publication date first; undated posts last. */
    public List<Post> publishedPosts() {
        return db.sql("select " + POST_COLUMNS + " from posts where published"
                        + " order by publish_date desc, created_at desc")
                .query(StudioStore::post)
                .list();
    }

    /** Every post, most recently created first (admin view). */
    public List<Post> allPosts() {
        return db.sql("select " + POST_COLUMNS + " from posts order by created_at desc")
                .query(StudioStore::post)
                .list();
    }

    public Optional<Post> publishedPost(String slug) {
        return db.sql("select " + POST_COLUMNS + " from posts where slug = :slug and published")
                .param("slug", slug)
                .query(StudioStore::post)
                .optional();
    }

    public boolean postExists(String id) {
        return db.sql("select count(*) from posts where id = :id").param("id", id).query(Long.class).single() > 0;
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public void insertPost(Post p, Instant createdAt) {
        bindPost(db.sql("insert into posts (id, title, slug, category, excerpt, body, image, video_url, author,"
                                + " publish_date, published, placeholder, created_at, updated_at) values (:id,"
                                + " :title, :slug, :category, :excerpt, :body, :image, :videoUrl, :author, :date,"
                                + " :published, :placeholder, :createdAt, :updatedAt)"), p)
                .param("createdAt", timestamp(createdAt))
                .update();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public boolean updatePost(Post p) {
        return bindPost(db.sql("update posts set title = :title, slug = :slug, category = :category,"
                                + " excerpt = :excerpt, body = :body, image = :image, video_url = :videoUrl,"
                                + " author = :author, publish_date = :date, published = :published,"
                                + " placeholder = :placeholder, updated_at = :updatedAt where id = :id"), p)
                        .update()
                > 0;
    }

    private static JdbcClient.StatementSpec bindPost(JdbcClient.StatementSpec spec, Post p) {
        return spec.param("id", p.id())
                .param("title", p.title())
                .param("slug", p.slug())
                .param("category", p.category())
                .param("excerpt", p.excerpt())
                .param("body", p.body())
                .param("image", p.image())
                .param("videoUrl", p.videoUrl())
                .param("author", p.author())
                .param("date", p.date())
                .param("published", p.published())
                .param("placeholder", p.placeholder())
                .param("updatedAt", p.updatedAt() == null ? null : timestamp(Instant.parse(p.updatedAt())));
    }

    /** Deletes the post and, by cascade, its comments. */
    public boolean deletePost(String id) {
        return db.sql("delete from posts where id = :id").param("id", id).update() > 0;
    }

    // Comments

    public List<PublicComment> approvedComments(String postId) {
        return db.sql("select id, name, message, created_at from comments"
                        + " where post_id = :postId and approved order by created_at")
                .param("postId", postId)
                .query((rs, n) -> new PublicComment(
                        rs.getString("id"), rs.getString("name"), rs.getString("message"), iso(rs, "created_at")))
                .list();
    }

    /** Adds a comment awaiting moderation; false when the post is gone or unpublished. */
    public boolean addPendingComment(String id, String postId, String name, String message) {
        return insertComment(id, postId, name, message, false, Instant.now(), true);
    }

    /** Imports a comment as-is; false when its post does not exist. */
    public boolean importComment(
            String id, String postId, String name, String message, boolean approved, Instant createdAt) {
        return insertComment(id, postId, name, message, approved, createdAt, false);
    }

    private boolean insertComment(
            String id, String postId, String name, String message, boolean approved, Instant createdAt,
            boolean publishedOnly) {
        return db.sql("insert into comments (id, post_id, post_title, name, message, approved, created_at)"
                        + " select :id, id, title, :name, :message, :approved, :createdAt from posts"
                        + " where id = :postId" + (publishedOnly ? " and published" : "")
                        + " on conflict (id) do nothing")
                .param("id", id)
                .param("postId", postId)
                .param("name", name)
                .param("message", message)
                .param("approved", approved)
                .param("createdAt", timestamp(createdAt))
                .update() > 0;
    }

    /** Every comment, oldest first (admin view). */
    public List<Comment> allComments() {
        return db.sql("select id, post_id, post_title, name, message, approved, created_at from comments"
                        + " order by created_at")
                .query((rs, n) -> new Comment(
                        rs.getString("id"),
                        rs.getString("post_id"),
                        rs.getString("post_title"),
                        rs.getString("name"),
                        rs.getString("message"),
                        rs.getBoolean("approved"),
                        iso(rs, "created_at")))
                .list();
    }

    public boolean approveComment(String id) {
        return db.sql("update comments set approved = true where id = :id").param("id", id).update() > 0;
    }

    public boolean deleteComment(String id) {
        return db.sql("delete from comments where id = :id").param("id", id).update() > 0;
    }

    // Inquiries

    public void addInquiry(
            String id, String name, String email, String message, String service, Instant createdAt) {
        db.sql("insert into inquiries (id, name, email, message, service, created_at)"
                        + " values (:id, :name, :email, :message, :service, :createdAt)"
                        + " on conflict (id) do nothing")
                .param("id", id)
                .param("name", name)
                .param("email", email)
                .param("message", message)
                .param("service", service)
                .param("createdAt", timestamp(createdAt))
                .update();
    }

    /** Every inquiry, oldest first (admin view). */
    public List<Inquiry> allInquiries() {
        return db.sql("select id, name, email, message, service, created_at from inquiries order by created_at")
                .query((rs, n) -> new Inquiry(
                        rs.getString("id"),
                        rs.getString("name"),
                        rs.getString("email"),
                        rs.getString("message"),
                        rs.getString("service"),
                        iso(rs, "created_at")))
                .list();
    }

    // Seeding

    /** Records that initial content was imported; true only the first time. */
    public boolean markSeeded() {
        return db.sql("insert into app_meta (key, value) values ('seeded', now()::text) on conflict do nothing")
                .update() > 0;
    }

    // Mapping helpers

    static String now() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS).toString();
    }

    private static OffsetDateTime timestamp(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    private static String iso(ResultSet rs, String column) throws SQLException {
        OffsetDateTime value = rs.getObject(column, OffsetDateTime.class);
        return value == null ? null : value.toInstant().truncatedTo(ChronoUnit.MILLIS).toString();
    }

    private static Post post(ResultSet rs, int row) throws SQLException {
        return new Post(
                rs.getString("id"),
                rs.getString("title"),
                rs.getString("slug"),
                rs.getString("category"),
                rs.getString("excerpt"),
                rs.getString("body"),
                rs.getString("image"),
                rs.getString("video_url"),
                rs.getString("author"),
                rs.getString("publish_date"),
                rs.getBoolean("published"),
                rs.getBoolean("placeholder"),
                iso(rs, "updated_at"));
    }
}
