package games.oooo.studio;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** A blog/news/event post. Component names are the JSON field names the React app uses. */
public record Post(
        String id,
        String title,
        String slug,
        String category,
        String excerpt,
        String body,
        String image,
        String videoUrl,
        String author,
        String date,
        boolean published,
        boolean placeholder,
        String updatedAt) {

    private static final Set<String> CATEGORIES = Set.of("Blog", "News", "Events");
    private static final Pattern SLUG = Pattern.compile("[a-z0-9]+(?:-[a-z0-9]+)*");
    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern LOCAL_IMAGE = Pattern.compile("/images/[\\w./-]+|/uploads/[\\w.-]+");

    /** Validates editor input and builds a post with the given id. */
    static Post fromInput(Map<String, ?> data, String id, String updatedAt) {
        String title = Input.text(data, "title", 180);
        String slug = Input.text(data, "slug", 100).toLowerCase(Locale.ROOT);
        if (title.isEmpty() || !SLUG.matcher(slug).matches())
            throw new ApiException(400, "A title and a valid URL slug are required.");
        if (!(data.get("category") instanceof String category) || !CATEGORIES.contains(category))
            throw new ApiException(400, "Choose Blog, News, or Events.");
        Object date = data.get("date");
        if (Input.truthy(date) && !(date instanceof String s && DATE.matcher(s).matches()))
            throw new ApiException(400, "Choose a valid publication date.");
        return new Post(
                id,
                title,
                slug,
                category,
                Input.text(data, "excerpt", 600),
                Input.text(data, "body", 50_000),
                imageUrl(Input.text(data, "image", 2000)),
                Input.text(data, "videoUrl", 2000),
                Input.text(data, "author", 100),
                Input.text(data, "date", 10),
                Boolean.TRUE.equals(data.get("published")),
                Boolean.TRUE.equals(data.get("placeholder")),
                updatedAt);
    }

    /** Keeps site images, uploads and HTTPS URLs; drops anything else. */
    private static String imageUrl(String value) {
        return value.isEmpty() || LOCAL_IMAGE.matcher(value).matches() || value.startsWith("https://")
                ? value
                : "";
    }
}
