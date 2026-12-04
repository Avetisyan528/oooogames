package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Studio services, their responsible team members (inquiry routing) and relevant portfolio work. */
@Repository
public class ServiceStore {

    public record Service(
            String id, String slug, Map<String, String> title, Map<String, String> summary,
            Map<String, String> description, Map<String, String> deliverables, Map<String, String> requestLabel,
            String tags, int sortOrder, boolean active, List<PortfolioStore.Person> members,
            List<PortfolioStore.Card> projects) {}

    private static final String SERVICE = "select id, slug, title::text as title, summary::text as summary,"
            + " description::text as description, deliverables::text as deliverables,"
            + " request_label::text as request_label, tags, sort_order, active from services";

    private final JdbcClient db;

    public ServiceStore(JdbcClient db) {
        this.db = db;
    }

    public List<Service> list(boolean activeOnly, boolean publishedProjectsOnly) {
        return db.sql(SERVICE + (activeOnly ? " where active" : "") + " order by sort_order, slug")
                .query((rs, n) -> service(rs, publishedProjectsOnly))
                .list();
    }

    public Optional<Service> bySlug(String slug, boolean activeOnly) {
        return db.sql(SERVICE + " where slug = :slug" + (activeOnly ? " and active" : ""))
                .param("slug", slug)
                .query((rs, n) -> service(rs, activeOnly))
                .optional();
    }

    public Optional<Service> byId(String id) {
        return db.sql(SERVICE + " where id = :id").param("id", id).query((rs, n) -> service(rs, false)).optional();
    }

    /** The account that receives inquiries for a service: its first responsible member with active access. */
    public Optional<String> assignee(String serviceId) {
        return db.sql("select a.id from service_members sm join accounts a on a.member_id = sm.member_id"
                        + " where sm.service_id = :s and a.active order by sm.position limit 1")
                .param("s", serviceId)
                .query(String.class)
                .optional();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public String save(String id, Map<String, Object> data, List<String> memberIds, List<String> projectIds) {
        Map<String, String> title = I18n.text(data, "title", 120);
        if (!I18n.hasFallback(title))
            throw new ApiException(400, "Add an English title. It is shown when a translation is missing.");
        boolean insert = id == null;
        if (insert) id = UUID.randomUUID().toString();
        String values = "slug = :slug, title = cast(:title as jsonb), summary = cast(:summary as jsonb),"
                + " description = cast(:description as jsonb), deliverables = cast(:deliverables as jsonb),"
                + " request_label = cast(:label as jsonb), tags = :tags, sort_order = :sort, active = :active";
        if (insert)
            db.sql("insert into services (id, slug) values (:id, :slug)")
                    .param("id", id)
                    .param("slug", I18n.slug(data, "slug"))
                    .update();
        int updated = db.sql("update services set " + values + ", updated_at = now() where id = :id")
                .param("id", id)
                .param("slug", I18n.slug(data, "slug"))
                .param("title", Json.write(title))
                .param("summary", Json.write(I18n.text(data, "summary", 400)))
                .param("description", Json.write(I18n.text(data, "description", 10_000)))
                .param("deliverables", Json.write(I18n.text(data, "deliverables", 3000)))
                .param("label", Json.write(I18n.text(data, "requestLabel", 60)))
                .param("tags", Input.text(data, "tags", 200))
                .param("sort", Db.integer(data, "sortOrder", 0))
                .param("active", !Boolean.FALSE.equals(data.get("active")))
                .update();
        if (updated == 0) throw new ApiException(404, "Service not found.");
        db.sql("delete from service_members where service_id = :id").param("id", id).update();
        for (int i = 0; i < memberIds.size(); i++)
            db.sql("insert into service_members (service_id, member_id, position)"
                            + " select :id, id, :pos from team_members where id = :m")
                    .param("id", id)
                    .param("m", memberIds.get(i))
                    .param("pos", i)
                    .update();
        db.sql("delete from service_projects where service_id = :id").param("id", id).update();
        for (int i = 0; i < projectIds.size(); i++)
            db.sql("insert into service_projects (service_id, project_id, position)"
                            + " select :id, id, :pos from projects where id = :p")
                    .param("id", id)
                    .param("p", projectIds.get(i))
                    .param("pos", i)
                    .update();
        return id;
    }

    private Service service(ResultSet rs, boolean publishedProjectsOnly) throws SQLException {
        String id = rs.getString("id");
        List<PortfolioStore.Person> members = db.sql("select m.id, m.slug, m.display_name, m.role::text as role,"
                        + " m.portrait, m.public_profile, m.status from service_members sm"
                        + " join team_members m on m.id = sm.member_id where sm.service_id = :id order by sm.position")
                .param("id", id)
                .query((r, n) -> new PortfolioStore.Person(
                        r.getString("id"),
                        r.getString("slug"),
                        r.getString("display_name"),
                        Db.text(r, "role"),
                        r.getString("portrait"),
                        r.getBoolean("public_profile"),
                        "former".equals(r.getString("status"))))
                .list();
        List<PortfolioStore.Card> projects = db.sql("select p.id, p.slug, p.title::text as title,"
                        + " p.summary::text as summary, p.cover_image, p.temporary_artwork, p.platforms, p.dev_status,"
                        + " p.publication, p.featured, p.sort_order, p.updated_at, '[]' as category_slugs"
                        + " from service_projects sp join projects p on p.id = sp.project_id"
                        + " where sp.service_id = :id" + (publishedProjectsOnly ? " and p.publication = 'published'" : "")
                        + " order by sp.position")
                .param("id", id)
                .query((r, n) -> new PortfolioStore.Card(
                        r.getString("id"),
                        r.getString("slug"),
                        Db.text(r, "title"),
                        Db.text(r, "summary"),
                        r.getString("cover_image"),
                        r.getBoolean("temporary_artwork"),
                        r.getString("platforms"),
                        r.getString("dev_status"),
                        r.getString("publication"),
                        r.getBoolean("featured"),
                        r.getInt("sort_order"),
                        List.of(),
                        Db.iso(r, "updated_at")))
                .list();
        return new Service(
                id,
                rs.getString("slug"),
                Db.text(rs, "title"),
                Db.text(rs, "summary"),
                Db.text(rs, "description"),
                Db.text(rs, "deliverables"),
                Db.text(rs, "request_label"),
                rs.getString("tags"),
                rs.getInt("sort_order"),
                rs.getBoolean("active"),
                publishedProjectsOnly
                        ? members.stream().filter(m -> m.profile()).toList()
                        : members,
                projects);
    }
}
