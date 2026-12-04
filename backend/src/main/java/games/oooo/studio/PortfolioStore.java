package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Categories and portfolio projects, with their gallery, credits and editors. */
@Repository
public class PortfolioStore {
    static final Set<String> DEV_STATUSES =
            Set.of("concept", "prototype", "in_development", "early_access", "released", "completed");
    static final Set<String> PUBLICATIONS = Set.of("draft", "published", "archived");

    public record Category(
            String id, String slug, Map<String, String> name, int sortOrder, boolean archived, int publishedCount,
            int projectCount) {}

    public record Card(
            String id, String slug, Map<String, String> title, Map<String, String> summary, String coverImage,
            boolean temporaryArtwork, String platforms, String devStatus, String publication, boolean featured,
            int sortOrder, List<String> categories, String updatedAt) {}

    public record Media(String id, String kind, String url, Map<String, String> caption) {}

    public record Person(
            String id, String slug, String displayName, Map<String, String> role, String portrait, boolean profile,
            boolean former) {}

    public record ServiceRef(String id, String slug, Map<String, String> title, Map<String, String> requestLabel) {}

    public record Editor(String accountId, String login, String displayName, boolean canPublish) {}

    public record Project(
            String id, String slug, Map<String, String> title, Map<String, String> summary,
            Map<String, String> description, Map<String, String> highlights, Map<String, String> origin,
            String originUrl, String coverImage, boolean temporaryArtwork, String platforms, String devStatus,
            String publication, boolean featured, int sortOrder, String storeUrl, String demoUrl, String trailerUrl,
            String publishedAt, String updatedAt, List<String> categoryIds, List<Category> categories,
            List<Media> media, List<Person> authors, List<Person> coauthors, List<ServiceRef> services) {}

    /** Validated editor input. */
    record ProjectInput(
            String slug, Map<String, String> title, Map<String, String> summary, Map<String, String> description,
            Map<String, String> highlights, Map<String, String> origin, String originUrl, String coverImage,
            boolean temporaryArtwork, String platforms, String devStatus, String publication, boolean featured,
            int sortOrder, String storeUrl, String demoUrl, String trailerUrl, List<String> categoryIds,
            List<Map<String, Object>> media, List<String> authors, List<String> coauthors) {}

    private static final String CATEGORY_SLUGS = "coalesce((select json_agg(c.slug order by c.sort_order)"
            + " from project_categories pc join categories c on c.id = pc.category_id"
            + " where pc.project_id = p.id and not c.archived), '[]')::text as category_slugs";
    private static final String CARD = "select p.id, p.slug, p.title::text as title, p.summary::text as summary,"
            + " p.cover_image, p.temporary_artwork, p.platforms, p.dev_status, p.publication, p.featured, p.sort_order,"
            + " p.updated_at, " + CATEGORY_SLUGS + " from projects p";
    private static final String PROJECT = "select p.*, p.title::text as title_json, p.summary::text as summary_json,"
            + " p.description::text as description_json, p.highlights::text as highlights_json,"
            + " p.origin::text as origin_json from projects p";

    private final JdbcClient db;

    public PortfolioStore(JdbcClient db) {
        this.db = db;
    }

    // Categories

    /** Every category with counts (admin), or only active ones that have published work (public filters). */
    public List<Category> categories(boolean publicFilters) {
        return db.sql("select c.id, c.slug, c.name::text as name, c.sort_order, c.archived,"
                        + " count(p.id) filter (where p.publication = 'published') as published_count,"
                        + " count(p.id) as project_count"
                        + " from categories c left join project_categories pc on pc.category_id = c.id"
                        + " left join projects p on p.id = pc.project_id"
                        + (publicFilters ? " where not c.archived" : "")
                        + " group by c.id"
                        + (publicFilters ? " having count(p.id) filter (where p.publication = 'published') > 0" : "")
                        + " order by c.archived, c.sort_order, c.slug")
                .query((rs, n) -> new Category(
                        rs.getString("id"),
                        rs.getString("slug"),
                        Db.text(rs, "name"),
                        rs.getInt("sort_order"),
                        rs.getBoolean("archived"),
                        rs.getInt("published_count"),
                        rs.getInt("project_count")))
                .list();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public String saveCategory(String id, String slug, Map<String, String> name, boolean archived) {
        boolean insert = id == null;
        if (insert) id = UUID.randomUUID().toString();
        int updated = db.sql(insert
                        ? "insert into categories (id, slug, name, archived, sort_order) values (:id, :slug,"
                                + " cast(:name as jsonb), :archived, (select coalesce(max(sort_order), 0) + 10 from categories))"
                        : "update categories set slug = :slug, name = cast(:name as jsonb), archived = :archived,"
                                + " updated_at = now() where id = :id")
                .param("id", id)
                .param("slug", slug)
                .param("name", Json.write(name))
                .param("archived", archived)
                .update();
        if (updated == 0) throw new ApiException(404, "Category not found.");
        return id;
    }

    public void reorderCategories(List<String> ids) {
        for (int i = 0; i < ids.size(); i++)
            db.sql("update categories set sort_order = :sort where id = :id")
                    .param("sort", (i + 1) * 10)
                    .param("id", ids.get(i))
                    .update();
    }

    // Projects

    public List<Card> publishedCards() {
        return db.sql(CARD + " where p.publication = 'published' order by p.sort_order, p.published_at desc nulls last")
                .query(PortfolioStore::card)
                .list();
    }

    public List<Card> allCards() {
        return db.sql(CARD + " order by case p.publication when 'archived' then 1 else 0 end, p.sort_order, p.created_at desc")
                .query(PortfolioStore::card)
                .list();
    }

    public Optional<Project> publishedBySlug(String slug) {
        return db.sql(PROJECT + " where p.slug = :slug and p.publication = 'published'")
                .param("slug", slug)
                .query(this::project)
                .optional();
    }

    public Optional<Project> byId(String id) {
        return db.sql(PROJECT + " where p.id = :id").param("id", id).query(this::project).optional();
    }

    /** The current slug of a published project that used to live at {@code oldSlug}. */
    public Optional<String> redirect(String oldSlug) {
        return db.sql("select p.slug from slug_redirects r join projects p on p.id = r.target_id"
                        + " where r.kind = 'project' and r.old_slug = :slug and p.publication = 'published'")
                .param("slug", oldSlug)
                .query(String.class)
                .optional();
    }

    public Optional<String> publicationOf(String id) {
        return db.sql("select publication from projects where id = :id").param("id", id).query(String.class).optional();
    }

    public List<Editor> editors(String projectId) {
        return db.sql("select e.account_id, a.login, coalesce(m.display_name, a.login) as name, e.can_publish"
                        + " from project_editors e join accounts a on a.id = e.account_id"
                        + " left join team_members m on m.id = a.member_id where e.project_id = :id order by name")
                .param("id", projectId)
                .query((rs, n) -> new Editor(
                        rs.getString("account_id"), rs.getString("login"), rs.getString("name"), rs.getBoolean("can_publish")))
                .list();
    }

    /** Per-project rights of an account: null when it is not an editor, else whether it may publish. */
    public Boolean editorRight(String projectId, String accountId) {
        return db.sql("select can_publish from project_editors where project_id = :p and account_id = :a")
                .param("p", projectId)
                .param("a", accountId)
                .query(Boolean.class)
                .optional()
                .orElse(null);
    }

    /** Project ids the account may edit through a per-project grant. */
    public Set<String> editableBy(String accountId) {
        return new HashSet<>(db.sql("select project_id from project_editors where account_id = :a")
                .param("a", accountId)
                .query(String.class)
                .list());
    }

    /**
     * Inserts or updates a project and replaces its categories, gallery and credits. Gallery items keep
     * their ids, so inquiries that reference a model or screenshot stay linked.
     *
     * @throws org.springframework.dao.DuplicateKeyException when the slug is taken
     */
    public String save(String id, ProjectInput in, String accountId) {
        boolean insert = id == null;
        String oldSlug = null;
        if (insert) id = UUID.randomUUID().toString();
        else
            oldSlug = db.sql("select slug from projects where id = :id for update")
                    .param("id", id)
                    .query(String.class)
                    .optional()
                    .orElseThrow(() -> new ApiException(404, "Project not found."));
        String columns = "slug = :slug, title = cast(:title as jsonb), summary = cast(:summary as jsonb),"
                + " description = cast(:description as jsonb), highlights = cast(:highlights as jsonb),"
                + " origin = cast(:origin as jsonb), origin_url = :originUrl, cover_image = :cover,"
                + " temporary_artwork = :temporary, platforms = :platforms, dev_status = :devStatus,"
                + " publication = :publication, featured = :featured, sort_order = :sort, store_url = :store,"
                + " demo_url = :demo, trailer_url = :trailer,"
                + " published_at = case when :publication = 'published' then coalesce(published_at, now()) else published_at end";
        if (insert)
            db.sql("insert into projects (id, slug, created_by) values (:id, :slug, :account)")
                    .param("id", id)
                    .param("slug", in.slug())
                    .param("account", accountId)
                    .update();
        db.sql("update projects set " + columns + ", updated_at = now() where id = :id")
                .param("id", id)
                .param("slug", in.slug())
                .param("title", Json.write(in.title()))
                .param("summary", Json.write(in.summary()))
                .param("description", Json.write(in.description()))
                .param("highlights", Json.write(in.highlights()))
                .param("origin", Json.write(in.origin()))
                .param("originUrl", in.originUrl())
                .param("cover", in.coverImage())
                .param("temporary", in.temporaryArtwork())
                .param("platforms", in.platforms())
                .param("devStatus", in.devStatus())
                .param("publication", in.publication())
                .param("featured", in.featured())
                .param("sort", in.sortOrder())
                .param("store", in.storeUrl())
                .param("demo", in.demoUrl())
                .param("trailer", in.trailerUrl())
                .update();
        if (oldSlug != null && !oldSlug.equals(in.slug()))
            db.sql("insert into slug_redirects (kind, old_slug, target_id) values ('project', :old, :id)"
                            + " on conflict (kind, old_slug) do update set target_id = excluded.target_id")
                    .param("old", oldSlug)
                    .param("id", id)
                    .update();

        db.sql("delete from project_categories where project_id = :id").param("id", id).update();
        for (String category : in.categoryIds())
            db.sql("insert into project_categories (project_id, category_id) select :id, id from categories where id = :c")
                    .param("id", id)
                    .param("c", category)
                    .update();

        saveMedia(id, in.media());

        db.sql("delete from project_credits where project_id = :id").param("id", id).update();
        insertCredits(id, in.authors(), "author");
        insertCredits(id, in.coauthors(), "coauthor");
        return id;
    }

    public void setEditors(String projectId, List<Map<String, Object>> editors) {
        db.sql("delete from project_editors where project_id = :id").param("id", projectId).update();
        for (Map<String, Object> e : editors)
            if (e.get("accountId") instanceof String account)
                db.sql("insert into project_editors (project_id, account_id, can_publish)"
                                + " select :p, id, :publish from accounts where id = :a on conflict do nothing")
                        .param("p", projectId)
                        .param("a", account)
                        .param("publish", Boolean.TRUE.equals(e.get("canPublish")))
                        .update();
    }

    public void grantEditor(String projectId, String accountId) {
        db.sql("insert into project_editors (project_id, account_id) values (:p, :a) on conflict do nothing")
                .param("p", projectId)
                .param("a", accountId)
                .update();
    }

    public void setPublication(String id, String publication) {
        db.sql("update projects set publication = :publication, updated_at = now(),"
                        + " published_at = case when :publication = 'published' then coalesce(published_at, now()) else published_at end"
                        + " where id = :id")
                .param("id", id)
                .param("publication", publication)
                .update();
    }

    private void saveMedia(String projectId, List<Map<String, Object>> items) {
        List<String> keep = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            Map<String, Object> item = items.get(i);
            String url = I18n.mediaUrl(item, "url");
            if (url.isEmpty()) continue;
            String kind = "video".equals(item.get("kind")) ? "video" : "image";
            String caption = Json.write(I18n.text(item, "caption", 300));
            String id = item.get("id") instanceof String s && s.matches("[A-Za-z0-9-]{1,100}") ? s : null;
            int updated = id == null
                    ? 0
                    : db.sql("update project_media set position = :pos, kind = :kind, url = :url,"
                                    + " caption = cast(:caption as jsonb) where id = :id and project_id = :p")
                            .param("pos", i)
                            .param("kind", kind)
                            .param("url", url)
                            .param("caption", caption)
                            .param("id", id)
                            .param("p", projectId)
                            .update();
            if (updated == 0) {
                id = UUID.randomUUID().toString();
                db.sql("insert into project_media (id, project_id, position, kind, url, caption)"
                                + " values (:id, :p, :pos, :kind, :url, cast(:caption as jsonb))")
                        .param("id", id)
                        .param("p", projectId)
                        .param("pos", i)
                        .param("kind", kind)
                        .param("url", url)
                        .param("caption", caption)
                        .update();
            }
            keep.add(id);
        }
        if (keep.isEmpty())
            db.sql("delete from project_media where project_id = :p").param("p", projectId).update();
        else
            db.sql("delete from project_media where project_id = :p and id not in (:keep)")
                    .param("p", projectId)
                    .param("keep", keep)
                    .update();
    }

    private void insertCredits(String projectId, List<String> members, String credit) {
        for (int i = 0; i < members.size(); i++)
            db.sql("insert into project_credits (project_id, member_id, credit, position) values (:p, :m, :c, :pos)")
                    .param("p", projectId)
                    .param("m", members.get(i))
                    .param("c", credit)
                    .param("pos", i)
                    .update();
    }

    private Project project(ResultSet rs, int row) throws SQLException {
        String id = rs.getString("id");
        List<Person> authors = new ArrayList<>(), coauthors = new ArrayList<>();
        db.sql("select m.id, m.slug, m.display_name, m.role::text as role, m.portrait, m.public_profile, m.status, c.credit"
                        + " from project_credits c join team_members m on m.id = c.member_id"
                        + " where c.project_id = :id order by c.position")
                .param("id", id)
                .query((r, n) -> {
                    Person p = new Person(
                            r.getString("id"),
                            r.getString("slug"),
                            r.getString("display_name"),
                            Db.text(r, "role"),
                            r.getString("portrait"),
                            r.getBoolean("public_profile"),
                            "former".equals(r.getString("status")));
                    ("author".equals(r.getString("credit")) ? authors : coauthors).add(p);
                    return p;
                })
                .list();
        List<Category> categories = db.sql("select c.id, c.slug, c.name::text as name, c.sort_order, c.archived"
                        + " from project_categories pc join categories c on c.id = pc.category_id"
                        + " where pc.project_id = :id order by c.sort_order")
                .param("id", id)
                .query((r, n) -> new Category(
                        r.getString("id"), r.getString("slug"), Db.text(r, "name"), r.getInt("sort_order"),
                        r.getBoolean("archived"), 0, 0))
                .list();
        List<Media> media = db.sql("select id, kind, url, caption::text as caption from project_media"
                        + " where project_id = :id order by position")
                .param("id", id)
                .query((r, n) -> new Media(r.getString("id"), r.getString("kind"), r.getString("url"), Db.text(r, "caption")))
                .list();
        List<ServiceRef> services = db.sql("select s.id, s.slug, s.title::text as title, s.request_label::text as label"
                        + " from service_projects sp join services s on s.id = sp.service_id"
                        + " where sp.project_id = :id and s.active order by s.sort_order")
                .param("id", id)
                .query((r, n) -> new ServiceRef(r.getString("id"), r.getString("slug"), Db.text(r, "title"), Db.text(r, "label")))
                .list();
        return new Project(
                id,
                rs.getString("slug"),
                Db.text(rs, "title_json"),
                Db.text(rs, "summary_json"),
                Db.text(rs, "description_json"),
                Db.text(rs, "highlights_json"),
                Db.text(rs, "origin_json"),
                rs.getString("origin_url"),
                rs.getString("cover_image"),
                rs.getBoolean("temporary_artwork"),
                rs.getString("platforms"),
                rs.getString("dev_status"),
                rs.getString("publication"),
                rs.getBoolean("featured"),
                rs.getInt("sort_order"),
                rs.getString("store_url"),
                rs.getString("demo_url"),
                rs.getString("trailer_url"),
                Db.iso(rs, "published_at"),
                Db.iso(rs, "updated_at"),
                categories.stream().map(Category::id).toList(),
                categories.stream().filter(c -> !c.archived()).toList(),
                media,
                authors,
                coauthors,
                services);
    }

    private static Card card(ResultSet rs, int row) throws SQLException {
        List<String> categories = new ArrayList<>();
        for (Object o : Json.list(rs.getString("category_slugs"))) if (o instanceof String s) categories.add(s);
        return new Card(
                rs.getString("id"),
                rs.getString("slug"),
                Db.text(rs, "title"),
                Db.text(rs, "summary"),
                rs.getString("cover_image"),
                rs.getBoolean("temporary_artwork"),
                rs.getString("platforms"),
                rs.getString("dev_status"),
                rs.getString("publication"),
                rs.getBoolean("featured"),
                rs.getInt("sort_order"),
                categories,
                Db.iso(rs, "updated_at"));
    }
}
