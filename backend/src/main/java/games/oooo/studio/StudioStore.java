package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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

    /** The project, and optionally the gallery item, an inquiry started from. */
    public record InquiryOrigin(
            String projectId, String projectSlug, Map<String, String> projectTitle, String coverImage, String mediaId,
            String mediaUrl, String mediaKind) {}

    public record Inquiry(
            String id, String name, String email, String message, String service, String serviceId,
            Map<String, String> serviceTitle, InquiryOrigin origin, String references, String locale, String status,
            String assigneeId, String assigneeName, String createdAt, String updatedAt) {}

    /** A new inquiry from the contact form. */
    record NewInquiry(
            String id, String name, String email, String message, String service, String serviceId, String projectId,
            String mediaId, String references, String locale, String assigneeId, Instant createdAt) {}

    static final List<String> INQUIRY_STATUSES = List.of("new", "in_progress", "waiting", "done", "archived");

    private static final String POST_COLUMNS = "p.id, p.title::text as title, p.slug, p.category,"
            + " p.excerpt::text as excerpt, p.body::text as body, p.image, p.video_url, p.author, p.publish_date,"
            + " p.published, p.placeholder, p.updated_at, p.created_by,"
            + " coalesce((select json_agg(json_build_object('id', m.id, 'slug', m.slug, 'displayName', m.display_name,"
            + "   'portrait', m.portrait, 'profile', m.public_profile) order by pa.position)"
            + "   from post_authors pa join team_members m on m.id = pa.member_id where pa.post_id = p.id), '[]')::text"
            + " as bylines";
    /** Published and not scheduled for a later date. */
    private static final String VISIBLE = "p.published and (p.publish_date = '' or p.publish_date <= to_char(now(), 'YYYY-MM-DD'))";

    private final JdbcClient db;

    public StudioStore(JdbcClient db) {
        this.db = db;
    }

    // Posts

    /** Published posts, newest publication date first; undated posts last. */
    public List<Post> publishedPosts() {
        return db.sql("select " + POST_COLUMNS + " from posts p where " + VISIBLE
                        + " order by p.publish_date desc, p.created_at desc")
                .query(StudioStore::post)
                .list();
    }

    public List<Post> publishedPostsBy(String memberId) {
        return db.sql("select " + POST_COLUMNS + " from posts p where " + VISIBLE
                        + " and exists (select 1 from post_authors pa where pa.post_id = p.id and pa.member_id = :m)"
                        + " order by p.publish_date desc, p.created_at desc")
                .param("m", memberId)
                .query(StudioStore::post)
                .list();
    }

    /** Every post, most recently created first (admin view). */
    public List<Post> allPosts() {
        return db.sql("select " + POST_COLUMNS + " from posts p order by p.created_at desc").query(StudioStore::post).list();
    }

    public Optional<Post> publishedPost(String slug) {
        return db.sql("select " + POST_COLUMNS + " from posts p where p.slug = :slug and " + VISIBLE)
                .param("slug", slug)
                .query(StudioStore::post)
                .optional();
    }

    public Optional<Post> post(String id) {
        return db.sql("select " + POST_COLUMNS + " from posts p where p.id = :id")
                .param("id", id)
                .query(StudioStore::post)
                .optional();
    }

    /** The current slug of a published post that used to live at {@code oldSlug}. */
    public Optional<String> postRedirect(String oldSlug) {
        return db.sql("select p.slug from slug_redirects r join posts p on p.id = r.target_id"
                        + " where r.kind = 'post' and r.old_slug = :slug and " + VISIBLE)
                .param("slug", oldSlug)
                .query(String.class)
                .optional();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public void insertPost(String id, Post.Draft p, Instant createdAt, String updatedAt, String createdBy) {
        bindPost(db.sql("insert into posts (id, title, slug, category, excerpt, body, image, video_url, author,"
                                + " publish_date, published, placeholder, created_at, updated_at, created_by) values (:id,"
                                + " cast(:title as jsonb), :slug, :category, cast(:excerpt as jsonb), cast(:body as jsonb),"
                                + " :image, :videoUrl, :author, :date, :published, :placeholder, :createdAt, :updatedAt,"
                                + " :createdBy)"), id, p, updatedAt)
                .param("createdAt", Db.timestamp(createdAt))
                .param("createdBy", createdBy)
                .update();
        setBylines(id, p.authorIds());
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public void updatePost(String id, Post.Draft p, String oldSlug) {
        bindPost(db.sql("update posts set title = cast(:title as jsonb), slug = :slug, category = :category,"
                                + " excerpt = cast(:excerpt as jsonb), body = cast(:body as jsonb), image = :image,"
                                + " video_url = :videoUrl, author = :author, publish_date = :date, published = :published,"
                                + " placeholder = :placeholder, updated_at = :updatedAt where id = :id"), id, p, Db.now())
                .update();
        setBylines(id, p.authorIds());
        if (!oldSlug.equals(p.slug()))
            db.sql("insert into slug_redirects (kind, old_slug, target_id) values ('post', :old, :id)"
                            + " on conflict (kind, old_slug) do update set target_id = excluded.target_id")
                    .param("old", oldSlug)
                    .param("id", id)
                    .update();
    }

    private void setBylines(String postId, List<String> memberIds) {
        db.sql("delete from post_authors where post_id = :id").param("id", postId).update();
        for (int i = 0; i < memberIds.size(); i++)
            db.sql("insert into post_authors (post_id, member_id, position) select :id, id, :pos from team_members where id = :m")
                    .param("id", postId)
                    .param("m", memberIds.get(i))
                    .param("pos", i)
                    .update();
    }

    private static JdbcClient.StatementSpec bindPost(JdbcClient.StatementSpec spec, String id, Post.Draft p, String updatedAt) {
        return spec.param("id", id)
                .param("title", Json.write(p.title()))
                .param("slug", p.slug())
                .param("category", p.category())
                .param("excerpt", Json.write(p.excerpt()))
                .param("body", Json.write(p.body()))
                .param("image", p.image())
                .param("videoUrl", p.videoUrl())
                .param("author", p.author())
                .param("date", p.date())
                .param("published", p.published())
                .param("placeholder", p.placeholder())
                .param("updatedAt", updatedAt == null ? null : Db.timestamp(Instant.parse(updatedAt)));
    }

    /** Deletes the post and, by cascade, its comments and bylines. */
    public boolean deletePost(String id) {
        return db.sql("delete from posts where id = :id").param("id", id).update() > 0;
    }

    // Comments

    public List<PublicComment> approvedComments(String postId) {
        return db.sql("select id, name, message, created_at from comments"
                        + " where post_id = :postId and approved order by created_at")
                .param("postId", postId)
                .query((rs, n) -> new PublicComment(
                        rs.getString("id"), rs.getString("name"), rs.getString("message"), Db.iso(rs, "created_at")))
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
                        + " select :id, id, coalesce(title->>'en', ''), :name, :message, :approved, :createdAt from posts"
                        + " where id = :postId" + (publishedOnly ? " and published" : "")
                        + " on conflict (id) do nothing")
                .param("id", id)
                .param("postId", postId)
                .param("name", name)
                .param("message", message)
                .param("approved", approved)
                .param("createdAt", Db.timestamp(createdAt))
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
                        Db.iso(rs, "created_at")))
                .list();
    }

    public boolean approveComment(String id) {
        return db.sql("update comments set approved = true where id = :id").param("id", id).update() > 0;
    }

    public boolean deleteComment(String id) {
        return db.sql("delete from comments where id = :id").param("id", id).update() > 0;
    }

    // Inquiries

    public void addInquiry(NewInquiry i) {
        db.sql("insert into inquiries (id, name, email, message, service, service_id, project_id, media_id,"
                        + " reference_links, locale, assignee_id, created_at) values (:id, :name, :email, :message,"
                        + " :service, :serviceId, :projectId, :mediaId, :refs, :locale, :assignee, :createdAt)"
                        + " on conflict (id) do nothing")
                .param("id", i.id())
                .param("name", i.name())
                .param("email", i.email())
                .param("message", i.message())
                .param("service", i.service())
                .param("serviceId", i.serviceId())
                .param("projectId", i.projectId())
                .param("mediaId", i.mediaId())
                .param("refs", i.references())
                .param("locale", i.locale())
                .param("assignee", i.assigneeId())
                .param("createdAt", Db.timestamp(i.createdAt()))
                .update();
    }

    private static final String INQUIRY = "select i.*, s.title::text as service_title, p.slug as project_slug,"
            + " p.title::text as project_title, p.cover_image, pm.url as media_url, pm.kind as media_kind,"
            + " coalesce(m.display_name, a.login) as assignee_name"
            + " from inquiries i left join services s on s.id = i.service_id"
            + " left join projects p on p.id = i.project_id left join project_media pm on pm.id = i.media_id"
            + " left join accounts a on a.id = i.assignee_id left join team_members m on m.id = a.member_id";

    /**
     * Inquiries newest first. {@code assignee} limits the list to one account's requests; when
     * {@code includeUnassigned} is also set, general (unassigned) inquiries are included, which is
     * how they reach the main administrator.
     */
    public List<Inquiry> inquiries(String assignee, boolean includeUnassigned) {
        String where = assignee == null
                ? ""
                : " where i.assignee_id = :assignee" + (includeUnassigned ? " or i.assignee_id is null" : "");
        var spec = db.sql(INQUIRY + where + " order by i.created_at desc");
        if (assignee != null) spec = spec.param("assignee", assignee);
        return spec.query(StudioStore::inquiry).list();
    }

    public Optional<Inquiry> inquiry(String id) {
        return db.sql(INQUIRY + " where i.id = :id").param("id", id).query(StudioStore::inquiry).optional();
    }

    public void updateInquiry(String id, String status, String assigneeId) {
        db.sql("update inquiries set status = :status, assignee_id = :assignee, updated_at = now() where id = :id")
                .param("id", id)
                .param("status", status)
                .param("assignee", assigneeId)
                .update();
    }

    // Seeding

    /** Records that initial content was imported; true only the first time. */
    public boolean markSeeded() {
        return db.sql("insert into app_meta (key, value) values ('seeded', now()::text) on conflict do nothing")
                .update() > 0;
    }

    // Mapping

    private static Post post(ResultSet rs, int row) throws SQLException {
        List<Post.Byline> bylines = new ArrayList<>();
        for (Object o : Json.list(rs.getString("bylines")))
            if (o instanceof Map<?, ?> m)
                bylines.add(new Post.Byline(
                        (String) m.get("id"),
                        (String) m.get("slug"),
                        (String) m.get("displayName"),
                        (String) m.get("portrait"),
                        Boolean.TRUE.equals(m.get("profile"))));
        return new Post(
                rs.getString("id"),
                Db.text(rs, "title"),
                rs.getString("slug"),
                rs.getString("category"),
                Db.text(rs, "excerpt"),
                Db.text(rs, "body"),
                rs.getString("image"),
                rs.getString("video_url"),
                rs.getString("author"),
                bylines,
                rs.getString("publish_date"),
                rs.getBoolean("published"),
                rs.getBoolean("placeholder"),
                Db.iso(rs, "updated_at"),
                rs.getString("created_by"));
    }

    private static Inquiry inquiry(ResultSet rs, int row) throws SQLException {
        String projectId = rs.getString("project_id");
        InquiryOrigin origin = projectId == null
                ? null
                : new InquiryOrigin(
                        projectId,
                        rs.getString("project_slug"),
                        Db.text(rs, "project_title"),
                        rs.getString("cover_image"),
                        rs.getString("media_id"),
                        rs.getString("media_url"),
                        rs.getString("media_kind"));
        return new Inquiry(
                rs.getString("id"),
                rs.getString("name"),
                rs.getString("email"),
                rs.getString("message"),
                rs.getString("service"),
                rs.getString("service_id"),
                Db.text(rs, "service_title"),
                origin,
                rs.getString("reference_links"),
                rs.getString("locale"),
                rs.getString("status"),
                rs.getString("assignee_id"),
                rs.getString("assignee_id") == null ? null : rs.getString("assignee_name"),
                Db.iso(rs, "created_at"),
                Db.iso(rs, "updated_at"));
    }
}
