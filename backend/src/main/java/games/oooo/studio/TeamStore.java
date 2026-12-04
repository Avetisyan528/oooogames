package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Team member profiles. Credits reference these records, so members are never deleted, only marked former. */
@Repository
public class TeamStore {

    public record Link(String label, String url) {}

    public record Member(
            String id, String slug, String displayName, Map<String, String> role, Map<String, String> bio,
            String portrait, List<Link> links, int sortOrder, String status, boolean publicProfile,
            String accountId, String accountLogin, boolean accountActive) {}

    /** A credit on a member's profile. */
    public record Credit(
            String projectId, String slug, Map<String, String> title, Map<String, String> summary, String coverImage,
            String credit) {}

    private static final String MEMBER = "select m.id, m.slug, m.display_name, m.role::text as role, m.bio::text as bio,"
            + " m.portrait, m.links::text as links, m.sort_order, m.status, m.public_profile,"
            + " a.id as account_id, a.login as account_login, coalesce(a.active, false) as account_active"
            + " from team_members m left join accounts a on a.member_id = m.id";

    private final JdbcClient db;

    public TeamStore(JdbcClient db) {
        this.db = db;
    }

    public List<Member> all() {
        return db.sql(MEMBER + " order by m.sort_order, m.display_name").query(TeamStore::member).list();
    }

    /** Current members shown in the public team grid. */
    public List<Member> publicTeam() {
        return db.sql(MEMBER + " where m.public_profile and m.status = 'active' order by m.sort_order, m.display_name")
                .query(TeamStore::member)
                .list();
    }

    /** A public profile; former members keep theirs so their credits stay linked. */
    public Optional<Member> publicMember(String slug) {
        return db.sql(MEMBER + " where m.slug = :slug and m.public_profile")
                .param("slug", slug)
                .query(TeamStore::member)
                .optional();
    }

    public Optional<Member> byId(String id) {
        return db.sql(MEMBER + " where m.id = :id").param("id", id).query(TeamStore::member).optional();
    }

    public boolean exists(String id) {
        return db.sql("select count(*) from team_members where id = :id").param("id", id).query(Long.class).single() > 0;
    }

    /** Published projects crediting the member, authors first. */
    public List<Credit> credits(String memberId) {
        return db.sql("select p.id, p.slug, p.title::text as title, p.summary::text as summary, p.cover_image, c.credit"
                        + " from project_credits c join projects p on p.id = c.project_id"
                        + " where c.member_id = :member and p.publication = 'published'"
                        + " order by case c.credit when 'author' then 0 else 1 end, p.sort_order, p.published_at desc")
                .param("member", memberId)
                .query((rs, n) -> new Credit(
                        rs.getString("id"),
                        rs.getString("slug"),
                        Db.text(rs, "title"),
                        Db.text(rs, "summary"),
                        rs.getString("cover_image"),
                        rs.getString("credit")))
                .list();
    }

    /** @throws org.springframework.dao.DuplicateKeyException when the slug is taken */
    public String save(String id, Map<String, Object> data) {
        String displayName = Input.text(data, "displayName", 100);
        if (displayName.isEmpty()) throw new ApiException(400, "Add the team member’s display name.");
        String slug = I18n.slug(data, "slug");
        String status = "former".equals(data.get("status")) ? "former" : "active";
        List<Link> links = new ArrayList<>();
        for (Map<String, Object> link : Db.objects(data, "links", 8)) {
            String url = I18n.httpsUrl(link, "url");
            if (!url.isEmpty()) links.add(new Link(Input.text(link, "label", 40), url));
        }
        boolean insert = id == null;
        if (insert) id = UUID.randomUUID().toString();
        int updated = db.sql(insert
                        ? "insert into team_members (id, slug, display_name, role, bio, portrait, links, sort_order,"
                                + " status, public_profile) values (:id, :slug, :name, cast(:role as jsonb),"
                                + " cast(:bio as jsonb), :portrait, cast(:links as jsonb), :sort, :status, :public)"
                        : "update team_members set slug = :slug, display_name = :name, role = cast(:role as jsonb),"
                                + " bio = cast(:bio as jsonb), portrait = :portrait, links = cast(:links as jsonb),"
                                + " sort_order = :sort, status = :status, public_profile = :public, updated_at = now()"
                                + " where id = :id")
                .param("id", id)
                .param("slug", slug)
                .param("name", displayName)
                .param("role", Json.write(I18n.text(data, "role", 120)))
                .param("bio", Json.write(I18n.text(data, "bio", 4000)))
                .param("portrait", I18n.mediaUrl(data, "portrait"))
                .param("links", Json.write(links))
                .param("sort", Db.integer(data, "sortOrder", 0))
                .param("status", status)
                .param("public", !Boolean.FALSE.equals(data.get("publicProfile")))
                .update();
        if (updated == 0) throw new ApiException(404, "Team member not found.");
        return id;
    }

    public void reorder(List<String> ids) {
        for (int i = 0; i < ids.size(); i++)
            db.sql("update team_members set sort_order = :sort where id = :id")
                    .param("sort", (i + 1) * 10)
                    .param("id", ids.get(i))
                    .update();
    }

    private static Member member(ResultSet rs, int row) throws SQLException {
        List<Link> links = new ArrayList<>();
        for (Object o : Json.list(rs.getString("links")))
            if (o instanceof Map<?, ?> m && m.get("url") instanceof String url)
                links.add(new Link(m.get("label") instanceof String l ? l : "", url));
        return new Member(
                rs.getString("id"),
                rs.getString("slug"),
                rs.getString("display_name"),
                Db.text(rs, "role"),
                Db.text(rs, "bio"),
                rs.getString("portrait"),
                links,
                rs.getInt("sort_order"),
                rs.getString("status"),
                rs.getBoolean("public_profile"),
                rs.getString("account_id"),
                rs.getString("account_login"),
                rs.getBoolean("account_active"));
    }
}
