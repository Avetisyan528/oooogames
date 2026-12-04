package games.oooo.studio;

import java.util.List;
import java.util.Set;

/**
 * The signed-in account for this request, set by {@link WebConfig}'s interceptor. Owners (the main
 * administrator) can do everything; members only what their permissions grant. Project-level edit
 * and publish rights come from {@code project_editors} and are checked in {@link PortfolioAdminController}.
 */
public record CurrentUser(
        String id, String login, String role, Set<String> permissions, String memberId, String displayName) {

    static final String ATTRIBUTE = "studio.currentUser";

    /** Every permission an owner can grant to a member. */
    static final String PROJECTS_CREATE = "projects.create",
            PROJECTS_EDIT_ALL = "projects.edit_all",
            PROJECTS_PUBLISH = "projects.publish",
            BLOG_WRITE = "blog.write",
            BLOG_EDIT_ALL = "blog.edit_all",
            BLOG_PUBLISH = "blog.publish",
            CATEGORIES_MANAGE = "categories.manage",
            SERVICES_MANAGE = "services.manage",
            INQUIRIES_MANAGE = "inquiries.manage",
            COMMENTS_MODERATE = "comments.moderate";

    static final List<String> PERMISSIONS = List.of(
            PROJECTS_CREATE, PROJECTS_EDIT_ALL, PROJECTS_PUBLISH,
            BLOG_WRITE, BLOG_EDIT_ALL, BLOG_PUBLISH,
            CATEGORIES_MANAGE, SERVICES_MANAGE, INQUIRIES_MANAGE, COMMENTS_MODERATE);

    public boolean owner() {
        return "owner".equals(role);
    }

    public boolean can(String permission) {
        return owner() || permissions.contains(permission);
    }

    public void require(String permission) {
        if (!can(permission)) throw forbidden();
    }

    public void requireOwner() {
        if (!owner()) throw forbidden();
    }

    static ApiException forbidden() {
        return new ApiException(403, "You don’t have permission to do that.");
    }
}
