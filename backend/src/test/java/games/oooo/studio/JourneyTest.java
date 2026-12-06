package games.oooo.studio;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The acceptance journeys from the redesign brief, through the public and admin APIs:
 * categories and credited, featured projects; invitations, password changes and permissions;
 * service routing of a 3D inquiry that keeps its originating model; deactivation keeping credits.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class JourneyTest extends PostgresTestBase {
    static final String PASSWORD = "owner-" + UUID.randomUUID();

    @DynamicPropertySource
    static void studio(DynamicPropertyRegistry registry) throws IOException {
        database(registry, "studio_journeys");
        String uploads = Files.createTempDirectory("oooo-uploads-").toString();
        registry.add("studio.admin-password-hash", () -> PasswordHasher.hash(PASSWORD));
        registry.add("studio.uploads-dir", () -> uploads);
    }

    @Test
    void migratedPortfolioIsPublicExceptDrafts() {
        var portfolio = get("/api/portfolio", null);
        assertThat(slugs(portfolio.list("projects")))
                .containsSubsequence("timesplit", "truth-dealer", "gtc-sandbox-vr", "puffs-adventure")
                .doesNotContain("state-mixer");
        assertStatus(get("/api/portfolio/state-mixer", null), 404);
        assertThat(slugs(portfolio.list("categories"))).contains("games", "vr").doesNotContain("3d-art");
        assertThat(list(get("/api/portfolio/timesplit", null).map("project"), "media")).hasSize(5);
        assertThat(slugs(get("/api/services", null).list("services")))
                .containsExactly("game-development", "prototyping", "game-design");
        assertThat(get("/api/site", null).map("hero")).containsEntry("posterUrl", "/images/timesplit-3.jpg");

        // The sitemap lists published pages in every language, never drafts.
        String sitemap = get("/api/sitemap.xml", null).body();
        assertThat(sitemap)
                .contains("<loc>http://localhost:3000/en/portfolio/timesplit</loc>")
                .contains("hreflang=\"hy\" href=\"http://localhost:3000/hy/services/prototyping\"")
                .doesNotContain("state-mixer");
    }

    @Test
    void creditedFeaturedProjectReachesEveryPublicSurfaceAndInquiriesReachTheArtist() {
        String owner = signIn("admin", PASSWORD);
        String ownerId = (String) ((Map<?, ?>) get("/api/session", owner).json().get("user")).get("id");

        // Team profiles and a new category.
        String tonx = id(post("/api/admin/team", Map.of(
                "displayName", "TonX", "slug", "tonx", "role", Map.of("en", "3D artist", "ru", "3D-художник")), owner), "member");
        String ani = id(post("/api/admin/team", Map.of("displayName", "Ani", "slug", "ani"), owner), "member");
        assertStatus(post("/api/admin/categories", Map.of(
                "slug", "museum-installations",
                "name", Map.of("en", "Museum installations", "hy", "Թանգարանային ինստալյացիաներ", "ru", "Музейные инсталляции")), owner), 201);
        String category = get("/api/admin/categories", owner).list("categories").stream()
                .filter(c -> "museum-installations".equals(c.get("slug")))
                .findFirst().orElseThrow().get("id").toString();
        assertStatus(post("/api/admin/categories", Map.of("slug", "museum-installations", "name", Map.of("en", "Dup")), owner), 409);

        // A draft project with an author, a co-author, two categories and a gallery.
        Map<String, Object> project = new LinkedHashMap<>();
        project.put("slug", "echo-hall");
        project.put("title", Map.of("en", "Echo Hall", "hy", "Էխո սրահ"));
        project.put("summary", Map.of("en", "An interactive museum installation."));
        project.put("devStatus", "in_development");
        project.put("publication", "draft");
        project.put("categoryIds", List.of(category, "cat-education"));
        project.put("media", List.of(Map.of("kind", "image", "url", "/images/timesplit-1.jpg", "caption", Map.of("en", "Hero model"))));
        project.put("authors", List.of(tonx));
        project.put("coauthors", List.of(ani));
        Response created = post("/api/admin/projects", project, owner);
        assertStatus(created, 201);
        String projectId = (String) created.map("project").get("id");
        assertStatus(get("/api/portfolio/echo-hall", null), 404);

        project.put("coauthors", List.of(ani, tonx));
        assertStatus(put("/api/admin/projects/" + projectId, project, owner), 400);
        project.put("coauthors", List.of(ani));

        // Publish and feature it.
        project.put("publication", "published");
        project.put("featured", true);
        Response saved = put("/api/admin/projects/" + projectId, project, owner);
        assertStatus(saved, 200);
        String mediaId = (String) list(saved.map("project"), "media").getFirst().get("id");
        project.put("media", List.of(Map.of("id", mediaId, "kind", "image", "url", "/images/timesplit-1.jpg")));

        Response portfolio = get("/api/portfolio", null);
        assertThat(portfolio.list("projects")).anySatisfy(p -> {
            assertThat(p).containsEntry("slug", "echo-hall").containsEntry("featured", true);
            assertThat(strings(p.get("categories"))).contains("museum-installations", "education");
        });
        assertThat(slugs(portfolio.list("categories"))).contains("museum-installations", "education");
        Map<String, Object> detail = get("/api/portfolio/echo-hall", null).map("project");
        assertThat(slugs(list(detail, "authors"))).containsExactly("tonx");
        assertThat(slugs(list(detail, "coauthors"))).containsExactly("ani");
        assertThat(slugs(get("/api/team/tonx", null).list("credits"))).containsExactly("echo-hall");
        assertThat(get("/api/team/ani", null).list("credits")).singleElement().satisfies(c -> assertThat(c).containsEntry("credit", "coauthor"));
        assertThat(get("/api/team/tonx", null).map("member")).doesNotContainKeys("accountLogin", "accountId");

        // Category renames and archiving never move the project URL.
        assertStatus(put("/api/admin/categories/" + category, Map.of("slug", "installations", "name", Map.of("en", "Installations"), "archived", true), owner), 200);
        assertThat(slugs(get("/api/portfolio", null).list("categories"))).doesNotContain("installations", "museum-installations");
        assertStatus(get("/api/portfolio/echo-hall", null), 200);

        // TonX gets an account with no permissions and claims the invitation.
        String account = id(post("/api/admin/accounts", Map.of("login", "tonx@example.invalid", "memberId", tonx), owner), "account");
        Response link = post("/api/admin/accounts/" + account + "/links", Map.of(), owner);
        assertStatus(link, 201);
        assertThat(link.json()).containsEntry("purpose", "invite");
        Response claimed = post("/api/invitations/accept", Map.of("token", link.json().get("token"), "password", "tonx first password"), null);
        assertStatus(claimed, 200);
        String member = claimed.cookie();
        assertThat(object(get("/api/session", member).json().get("user"))).containsEntry("displayName", "TonX");

        // Credit is not editing rights.
        assertStatus(get("/api/admin/accounts", member), 403);
        assertStatus(put("/api/admin/projects/" + projectId, project, member), 403);
        assertStatus(post("/api/admin/projects", project, member), 403);
        assertStatus(put("/api/admin/settings/hero", Map.of("headline", Map.of("en", "x")), member), 403);
        assertStatus(put("/api/admin/settings/socials", Map.of("socials", List.of()), member), 403);
        assertStatus(put("/api/admin/settings/legal/terms/en", Map.of("blocks", List.of()), member), 403);
        assertStatus(put("/api/admin/settings/links", Map.of("items", List.of()), member), 403);

        // Drafts the account cannot edit stay hidden, and uploading needs a right to some content.
        String stateMixer = get("/api/admin/projects", owner).list("projects").stream()
                .map(row -> object(row.get("project")))
                .filter(p -> "state-mixer".equals(p.get("slug")))
                .map(p -> (String) p.get("id"))
                .findFirst().orElseThrow();
        assertThat(get("/api/admin/projects", member).list("projects").stream().map(row -> object(row.get("project")).get("slug")))
                .contains("timesplit")
                .doesNotContain("state-mixer");
        assertStatus(get("/api/admin/projects/" + stateMixer, member), 403);
        assertStatus(post("/api/admin/uploads", Map.of("data", "AAAA"), member), 403);

        // The owner grants editing (not publishing) on this one project.
        project.put("editors", List.of(Map.of("accountId", account, "canPublish", false)));
        assertStatus(put("/api/admin/projects/" + projectId, project, owner), 200);
        project.remove("editors");
        project.put("summary", Map.of("en", "Updated by TonX."));
        assertStatus(put("/api/admin/projects/" + projectId, project, member), 200);
        assertStatus(post("/api/admin/uploads", Map.of("data", "AAAA"), member), 400); // allowed now; not an image
        project.put("publication", "draft");
        assertStatus(put("/api/admin/projects/" + projectId, project, member), 403);
        assertStatus(put("/api/admin/projects/" + projectId + "/publication", Map.of("publication", "archived"), member), 403);
        project.put("publication", "published");

        // Password change: old password stops working, other sessions end, this one stays.
        String otherDevice = signIn("tonx@example.invalid", "tonx first password");
        assertStatus(post("/api/account/password", Map.of("currentPassword", "wrong one", "newPassword", "tonx second password"), member), 400);
        assertStatus(post("/api/account/password", Map.of("currentPassword", "tonx first password", "newPassword", "tonx second password"), member), 200);
        assertStatus(get("/api/admin/me", member), 200);
        assertStatus(get("/api/admin/me", otherDevice), 401);
        assertStatus(post("/api/login", Map.of("login", "tonx@example.invalid", "password", "tonx first password"), null), 401);

        // Revoked links stop working.
        Response reset = post("/api/admin/accounts/" + account + "/links", Map.of(), owner);
        assertThat(reset.json()).containsEntry("purpose", "reset");
        assertStatus(send("DELETE", "/api/admin/account-links/" + reset.json().get("id"), null, owner, ORIGIN), 200);
        assertStatus(post("/api/invitations/accept", Map.of("token", reset.json().get("token"), "password", "hijacked password!"), null), 404);

        // 3D character modeling goes live with TonX responsible and Echo Hall as relevant work.
        Map<String, Object> service = new LinkedHashMap<>();
        service.put("slug", "3d-character-modeling");
        service.put("title", Map.of("en", "3D character modeling"));
        service.put("requestLabel", Map.of("en", "Request a similar model"));
        service.put("active", true);
        service.put("memberIds", List.of(tonx));
        service.put("projectIds", List.of(projectId));
        assertStatus(put("/api/admin/services/service-3d-character-modeling", service, member), 403);
        assertStatus(put("/api/admin/services/service-3d-character-modeling", service, owner), 200);
        assertThat(slugs(list(get("/api/portfolio/echo-hall", null).map("project"), "services"))).containsExactly("3d-character-modeling");

        // A visitor requests a similar model from the project page.
        Response inquiry = post("/api/contact", Map.of(
                "name", "Visitor", "email", "visitor@example.invalid", "message", "Please make a similar knight.",
                "service", "3d-character-modeling", "project", "echo-hall", "media", mediaId,
                "references", "https://example.invalid/board", "locale", "hy"), null);
        assertStatus(inquiry, 201);
        List<Map<String, Object>> mine = get("/api/admin/inquiries", member).list("inquiries");
        assertThat(mine).singleElement().satisfies(i -> {
            assertThat(i).containsEntry("assigneeId", account).containsEntry("locale", "hy")
                    .containsEntry("references", "https://example.invalid/board");
            assertThat(object(i.get("origin"))).containsEntry("projectSlug", "echo-hall").containsEntry("mediaId", mediaId);
        });
        String inquiryId = (String) mine.getFirst().get("id");
        assertStatus(get("/api/admin/inquiries?scope=all", member), 403);
        assertStatus(put("/api/admin/inquiries/" + inquiryId, Map.of("status", "in_progress"), member), 200);
        assertStatus(put("/api/admin/inquiries/" + inquiryId, Map.of("assigneeId", ownerId), member), 403);

        // The owner's inbox holds general requests; all requests are reviewable and reassignable.
        assertThat(get("/api/admin/inquiries", owner).list("inquiries")).noneMatch(i -> inquiryId.equals(i.get("id")));
        assertThat(get("/api/admin/inquiries?scope=all", owner).list("inquiries")).anyMatch(i -> inquiryId.equals(i.get("id")));
        assertStatus(put("/api/admin/inquiries/" + inquiryId, Map.of("assigneeId", ownerId), owner), 200);
        assertThat(get("/api/admin/inquiries", member).list("inquiries")).isEmpty();

        // Deactivating TonX ends their sessions but keeps their public credits.
        Map<String, Object> deactivate = Map.of("role", "member", "permissions", List.of(), "active", false, "memberId", tonx);
        assertStatus(put("/api/admin/accounts/" + account, deactivate, owner), 200);
        assertStatus(get("/api/admin/me", member), 401);
        assertStatus(post("/api/login", Map.of("login", "tonx@example.invalid", "password", "tonx second password"), null), 403);
        assertThat(slugs(get("/api/team/tonx", null).list("credits"))).containsExactly("echo-hall");

        // The last owner cannot lock themselves out.
        assertStatus(put("/api/admin/accounts/" + ownerId, Map.of("role", "member", "active", true), owner), 400);
    }

    @Test
    void ownerManagesSocialLinksLegalPagesAndTheLinksPage() {
        String owner = signIn("admin", PASSWORD);

        // Social links: only visible networks with a link reach visitors, in footer order.
        assertStatus(put("/api/admin/settings/socials", Map.of("socials", List.of(
                Map.of("network", "x", "url", "https://x.com/oooo", "visible", true),
                Map.of("network", "instagram", "url", "https://instagram.com/oooo", "visible", true),
                Map.of("network", "discord", "url", "https://discord.gg/oooo", "visible", false))), owner), 200);
        assertThat(get("/api/site", null).list("socials")).containsExactly(
                Map.of("network", "instagram", "url", "https://instagram.com/oooo"),
                Map.of("network", "x", "url", "https://x.com/oooo"));
        assertThat(get("/api/admin/settings/socials", owner).list("socials")).hasSize(8);
        assertStatus(put("/api/admin/settings/socials", Map.of("socials", List.of(
                Map.of("network", "youtube", "url", "javascript:alert(1)", "visible", true))), owner), 400);
        assertStatus(put("/api/admin/settings/socials", Map.of("socials", List.of(
                Map.of("network", "youtube", "url", "", "visible", true))), owner), 400);

        // Legal pages are saved one language at a time as typed blocks; unknown types become paragraphs.
        var blocks = List.of(
                Map.of("type", "h2", "spans", List.of(Map.of("text", "Your data"))),
                Map.of("type", "script", "spans", List.of(
                        Map.of("text", "We keep "), Map.of("text", "very little", "b", true, "u", true, "x", true))),
                Map.of("type", "p", "spans", List.of(Map.of("text", "   "))));
        assertStatus(put("/api/admin/settings/legal/privacy/hy", Map.of("blocks", blocks), owner), 200);
        var hy = object(object(get("/api/legal/privacy", null).json().get("document")).get("hy"));
        assertThat(list(hy, "blocks")).containsExactly(
                Map.of("type", "h2", "spans", List.of(Map.of("text", "Your data"))),
                Map.of("type", "p", "spans", List.of(
                        Map.of("text", "We keep "), Map.of("text", "very little", "b", true, "u", true))));
        assertThat(object(get("/api/legal/terms", null).json().get("document"))).isEmpty();
        assertStatus(get("/api/legal/cookies", null), 404);
        assertStatus(put("/api/admin/settings/legal/privacy/hy", Map.of("blocks", List.of()), owner), 200);
        assertThat(object(get("/api/legal/privacy", null).json().get("document"))).doesNotContainKey("hy");

        // The links page hides hidden links and rejects unsafe addresses.
        assertStatus(put("/api/admin/settings/links", Map.of(
                "title", Map.of("en", "ooOo Games"),
                "items", List.of(
                        Map.of("label", Map.of("en", "Portfolio"), "url", "/en/portfolio", "visible", true),
                        Map.of("label", Map.of("en", "Secret"), "url", "https://example.com", "visible", false))), owner), 200);
        var links = get("/api/links", null).map("links");
        assertThat(list(links, "items")).extracting(i -> i.get("url")).containsExactly("/en/portfolio");
        assertThat(list(get("/api/admin/settings/links", owner).map("links"), "items")).hasSize(2);
        assertStatus(put("/api/admin/settings/links", Map.of("items", List.of(
                Map.of("label", Map.of("en", "Bad"), "url", "javascript:alert(1)"))), owner), 400);
        assertStatus(put("/api/admin/settings/links", Map.of("items", List.of(
                Map.of("label", Map.of("en", "Bad"), "url", "//evil.example"))), owner), 400);
    }

    private static String id(Response response, String key) {
        assertStatus(response, 201);
        return (String) response.map(key).get("id");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> list(Map<String, Object> map, String key) {
        return (List<Map<String, Object>>) map.get(key);
    }

    @SuppressWarnings("unchecked")
    private static List<String> strings(Object value) {
        return (List<String>) value;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> object(Object value) {
        return (Map<String, Object>) value;
    }

    private static List<Object> slugs(List<Map<String, Object>> rows) {
        return rows.stream().map(r -> r.get("slug")).toList();
    }
}
