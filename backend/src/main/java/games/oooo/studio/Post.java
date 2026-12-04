package games.oooo.studio;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * A blog/news/event post. Component names are the JSON field names the React app uses. Title,
 * excerpt and body are localized ({@code {"en": "...", "hy": "...", "ru": "..."}}); {@code author}
 * is a free-text byline used when no team member is credited.
 */
public record Post(
        String id,
        Map<String, String> title,
        String slug,
        String category,
        Map<String, String> excerpt,
        Map<String, String> body,
        String image,
        String videoUrl,
        String author,
        List<Byline> authors,
        String date,
        boolean published,
        boolean placeholder,
        String updatedAt,
        String createdBy) {

    /** A team-member byline. {@code profile} is false when the member has no public profile. */
    public record Byline(String id, String slug, String displayName, String portrait, boolean profile) {}

    /** Validated editor input; {@code authorIds} are team-member ids in byline order. */
    record Draft(
            Map<String, String> title, String slug, String category, Map<String, String> excerpt,
            Map<String, String> body, String image, String videoUrl, String author, List<String> authorIds,
            String date, boolean published, boolean placeholder) {}

    private static final Set<String> CATEGORIES = Set.of("Blog", "News", "Events");
    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    /** Validates editor input (also used for the seed file, whose text fields are plain English strings). */
    static Draft fromInput(Map<String, ?> data) {
        Map<String, String> title = I18n.text(data, "title", 180);
        String slug = Input.text(data, "slug", 100).toLowerCase(java.util.Locale.ROOT);
        if (!I18n.hasFallback(title) || !I18n.isSlug(slug))
            throw new ApiException(400, "An English title and a valid URL slug are required.");
        if (!(data.get("category") instanceof String category) || !CATEGORIES.contains(category))
            throw new ApiException(400, "Choose Blog, News, or Events.");
        Object date = data.get("date");
        if (Input.truthy(date) && !(date instanceof String s && DATE.matcher(s).matches()))
            throw new ApiException(400, "Choose a valid publication date.");
        return new Draft(
                title,
                slug,
                category,
                I18n.text(data, "excerpt", 600),
                I18n.text(data, "body", 50_000),
                imageUrl(Input.text(data, "image", 2000)),
                Input.text(data, "videoUrl", 2000),
                Input.text(data, "author", 100),
                Db.ids(data, "authorIds", 10),
                Input.text(data, "date", 10),
                Boolean.TRUE.equals(data.get("published")),
                Boolean.TRUE.equals(data.get("placeholder")));
    }

    private static final Pattern LOCAL_IMAGE = Pattern.compile("/images/[\\w./-]+|/uploads/[\\w.-]+");

    /** Keeps site images, uploads and HTTPS URLs; drops anything else. */
    private static String imageUrl(String value) {
        return value.isEmpty() || LOCAL_IMAGE.matcher(value).matches() || value.startsWith("https://") ? value : "";
    }
}
