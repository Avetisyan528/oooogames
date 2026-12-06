package games.oooo.studio;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public portfolio and its administration.
 *
 * <p>Rights per project: the main administrator and accounts with {@code projects.edit_all} edit
 * every project; others edit only projects they are editors of ({@code project_editors}). Publishing,
 * unpublishing, archiving and featuring need {@code projects.publish} or a per-project publish grant.
 * Public credit (authors/co-authors) never grants editing rights.
 */
@RestController
@RequestMapping("/api")
public class PortfolioController {
    private final PortfolioStore store;
    private final TeamStore team;

    public PortfolioController(PortfolioStore store, TeamStore team) {
        this.store = store;
        this.team = team;
    }

    @GetMapping("/portfolio")
    Map<String, Object> portfolio() {
        return Map.of("projects", store.publishedCards(), "categories", store.categories(true));
    }

    /** A published project, or {@code {"redirect": "<current slug>"}} when the slug was renamed. */
    @GetMapping("/portfolio/{slug:[a-z0-9-]+}")
    Map<String, Object> project(@PathVariable String slug) {
        var project = store.publishedBySlug(slug);
        if (project.isPresent()) return Map.of("project", project.get());
        return store.redirect(slug)
                .<Map<String, Object>>map(s -> Map.of("redirect", s))
                .orElseThrow(() -> new ApiException(404, "Project not found."));
    }

    // Categories

    @GetMapping("/admin/categories")
    Map<String, Object> categories() {
        return Map.of("categories", store.categories(false));
    }

    @PostMapping("/admin/categories")
    ResponseEntity<Map<String, Object>> createCategory(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.CATEGORIES_MANAGE);
        saveCategory(null, data);
        return ResponseEntity.status(201).body(categories());
    }

    @PutMapping("/admin/categories/{id:[a-zA-Z0-9-]+}")
    Map<String, Object> updateCategory(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.CATEGORIES_MANAGE);
        saveCategory(id, data);
        return categories();
    }

    @PutMapping("/admin/category-order")
    Map<String, Object> reorderCategories(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.CATEGORIES_MANAGE);
        store.reorderCategories(Db.ids(data, "ids", 500));
        return categories();
    }

    private void saveCategory(String id, Map<String, Object> data) {
        Map<String, String> name = I18n.text(data, "name", 80);
        if (!I18n.hasFallback(name))
            throw new ApiException(400, "Add an English name. It is shown when a translation is missing.");
        try {
            store.saveCategory(id, I18n.slug(data, "slug"), name, Boolean.TRUE.equals(data.get("archived")));
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "That category URL is already in use.");
        }
    }

    // Projects

    @GetMapping("/admin/projects")
    Map<String, Object> projects(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        Set<String> granted = store.editableBy(user.id());
        List<Map<String, Object>> rows = store.allCards().stream()
                .filter(card -> canSee(user, card.id(), card.publication(), granted))
                .map(card -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("project", card);
                    row.put("canEdit", canEdit(user, card.id(), granted));
                    row.put("canPublish", canPublish(user, card.id()));
                    return row;
                })
                .toList();
        return Map.of("projects", rows, "canCreate", user.can(CurrentUser.PROJECTS_CREATE));
    }

    /** Full project, drafts included, for the editor and preview. */
    @GetMapping("/admin/projects/{id:[a-zA-Z0-9-]+}")
    Map<String, Object> adminProject(@PathVariable String id, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        var project = store.byId(id).orElseThrow(() -> new ApiException(404, "Project not found."));
        if (!canSee(user, id, project.publication(), store.editableBy(user.id()))) throw CurrentUser.forbidden();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("project", project);
        result.put("editors", store.editors(id));
        result.put("canEdit", canEdit(user, id, store.editableBy(user.id())));
        result.put("canPublish", canPublish(user, id));
        result.put("canManageEditors", user.owner());
        return result;
    }

    @PostMapping("/admin/projects")
    @Transactional
    public ResponseEntity<Map<String, Object>> create(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.PROJECTS_CREATE);
        boolean publish = user.can(CurrentUser.PROJECTS_PUBLISH);
        var input = parse(data, "draft", false, publish);
        String id;
        try {
            id = store.save(null, input, user.id());
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        // The creator keeps access to their project even without projects.edit_all.
        if (!user.can(CurrentUser.PROJECTS_EDIT_ALL)) store.grantEditor(id, user.id());
        if (user.owner() && data.containsKey("editors")) store.setEditors(id, Db.objects(data, "editors", 100));
        return ResponseEntity.status(201).body(adminProject(id, user));
    }

    @PutMapping("/admin/projects/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, Object> update(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        var existing = store.byId(id).orElseThrow(() -> new ApiException(404, "Project not found."));
        if (!canEdit(user, id, store.editableBy(user.id()))) throw CurrentUser.forbidden();
        var input = parse(data, existing.publication(), existing.featured(), canPublish(user, id));
        try {
            store.save(id, input, user.id());
        } catch (DuplicateKeyException e) {
            throw slugTaken();
        }
        if (user.owner() && data.containsKey("editors")) store.setEditors(id, Db.objects(data, "editors", 100));
        return adminProject(id, user);
    }

    /** Publish, unpublish (draft) or archive. */
    @PutMapping("/admin/projects/{id:[a-zA-Z0-9-]+}/publication")
    Map<String, Object> publication(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        var existing = store.byId(id).orElseThrow(() -> new ApiException(404, "Project not found."));
        if (!canPublish(user, id)) throw CurrentUser.forbidden();
        String publication = Input.text(data, "publication", 20);
        if (!PortfolioStore.PUBLICATIONS.contains(publication)) throw new ApiException(400, "Choose draft, published or archived.");
        if (publication.equals("published")) requirePublishable(existing.title());
        store.setPublication(id, publication);
        return adminProject(id, user);
    }

    /**
     * Published projects are visible to every account; drafts and archived ones only to accounts that
     * can edit or publish them, or link projects to services.
     */
    private boolean canSee(CurrentUser user, String projectId, String publication, Set<String> granted) {
        return "published".equals(publication)
                || user.can(CurrentUser.SERVICES_MANAGE)
                || canEdit(user, projectId, granted)
                || canPublish(user, projectId);
    }

    private boolean canEdit(CurrentUser user, String projectId, Set<String> granted) {
        return user.can(CurrentUser.PROJECTS_EDIT_ALL) || granted.contains(projectId);
    }

    private boolean canPublish(CurrentUser user, String projectId) {
        return user.can(CurrentUser.PROJECTS_PUBLISH) || Boolean.TRUE.equals(store.editorRight(projectId, user.id()));
    }

    private PortfolioStore.ProjectInput parse(
            Map<String, Object> data, String currentPublication, boolean currentFeatured, boolean canPublish) {
        Map<String, String> title = I18n.text(data, "title", 180);
        if (!I18n.hasFallback(title))
            throw new ApiException(400, "Add an English title. It is shown when a translation is missing.");
        String publication = data.get("publication") instanceof String p ? p : currentPublication;
        if (!PortfolioStore.PUBLICATIONS.contains(publication)) throw new ApiException(400, "Choose draft, published or archived.");
        boolean featured = Boolean.TRUE.equals(data.get("featured"));
        if (!canPublish && (!publication.equals(currentPublication) || featured != currentFeatured))
            throw new ApiException(403, "You can edit this project, but publishing and featuring need publish permission.");
        String devStatus = Input.text(data, "devStatus", 30);
        if (!PortfolioStore.DEV_STATUSES.contains(devStatus)) throw new ApiException(400, "Choose a development status.");

        List<String> authors = Db.ids(data, "authors", 50), coauthors = Db.ids(data, "coauthors", 50);
        Set<String> credited = new HashSet<>(authors);
        for (String c : coauthors)
            if (!credited.add(c))
                throw new ApiException(400, "A person can be credited once per project: as an author or as a co-author.");
        for (String member : credited)
            if (!team.exists(member)) throw new ApiException(400, "Credits must reference existing team members.");

        return new PortfolioStore.ProjectInput(
                I18n.slug(data, "slug"),
                title,
                I18n.text(data, "summary", 600),
                I18n.text(data, "description", 20_000),
                I18n.text(data, "highlights", 3000),
                I18n.text(data, "origin", 600),
                I18n.httpsUrl(data, "originUrl"),
                I18n.mediaUrl(data, "coverImage"),
                Boolean.TRUE.equals(data.get("temporaryArtwork")),
                Input.text(data, "platforms", 120),
                devStatus,
                publication,
                featured,
                Db.integer(data, "sortOrder", 0),
                I18n.httpsUrl(data, "storeUrl"),
                I18n.httpsUrl(data, "demoUrl"),
                I18n.httpsUrl(data, "trailerUrl"),
                Db.ids(data, "categoryIds", 50),
                Db.objects(data, "media", 60),
                authors,
                coauthors);
    }

    private static void requirePublishable(Map<String, String> title) {
        if (!I18n.hasFallback(title))
            throw new ApiException(400, "Add an English title before publishing.");
    }

    private static ApiException slugTaken() {
        return new ApiException(409, "That project URL is already in use.");
    }
}
