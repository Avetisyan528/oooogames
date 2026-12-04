package games.oooo.studio;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Supported locales and validation of localized editor input. Localized text travels as
 * {@code {"en": "...", "hy": "...", "ru": "..."}}; English is required wherever a value is required,
 * because it is the fallback for missing translations.
 */
final class I18n {
    static final List<String> LOCALES = List.of("en", "hy", "ru");
    static final String FALLBACK = "en";

    private static final Pattern SLUG = Pattern.compile("[a-z0-9]+(?:-[a-z0-9]+)*");
    private static final Pattern LOCAL_MEDIA = Pattern.compile("/images/[\\w./-]+|/uploads/[\\w.-]+");

    private I18n() {}

    /**
     * Localized text from {@code data[key]}: only supported locales, trimmed, truncated to {@code max},
     * empty values dropped. A plain string is read as English (older clients and the seed file).
     */
    static Map<String, String> text(Map<String, ?> data, String key, int max) {
        Map<String, String> result = new LinkedHashMap<>();
        Object value = data == null ? null : data.get(key);
        if (value instanceof String s) {
            String v = clean(s, max);
            if (!v.isEmpty()) result.put(FALLBACK, v);
        } else if (value instanceof Map<?, ?> map) {
            for (String locale : LOCALES)
                if (map.get(locale) instanceof String s) {
                    String v = clean(s, max);
                    if (!v.isEmpty()) result.put(locale, v);
                }
        }
        return result;
    }

    static boolean hasFallback(Map<String, String> text) {
        return text.containsKey(FALLBACK);
    }

    static String fallback(Map<String, String> text) {
        return text.getOrDefault(FALLBACK, text.values().stream().findFirst().orElse(""));
    }

    static String slug(Map<String, ?> data, String key) {
        String slug = Input.text(data, key, 100).toLowerCase(java.util.Locale.ROOT);
        if (!SLUG.matcher(slug).matches())
            throw new ApiException(400, "Use a URL slug of lowercase letters, numbers and hyphens.");
        return slug;
    }

    static boolean isSlug(String value) {
        return value != null && SLUG.matcher(value).matches();
    }

    /** Site images, uploads or HTTPS URLs; anything else is rejected. */
    static String mediaUrl(Map<String, ?> data, String key) {
        String value = Input.text(data, key, 2000);
        if (value.isEmpty() || LOCAL_MEDIA.matcher(value).matches() || value.startsWith("https://")) return value;
        throw new ApiException(400, "Use an uploaded file or an HTTPS link for media.");
    }

    /** An external link: empty or HTTPS. */
    static String httpsUrl(Map<String, ?> data, String key) {
        String value = Input.text(data, key, 2000);
        if (value.isEmpty() || value.startsWith("https://")) return value;
        throw new ApiException(400, "Links must start with https://.");
    }

    static String locale(Object value) {
        return value instanceof String s && LOCALES.contains(s) ? s : FALLBACK;
    }

    private static String clean(String s, int max) {
        s = s.strip();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
