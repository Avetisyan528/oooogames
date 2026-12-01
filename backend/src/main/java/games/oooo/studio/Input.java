package games.oooo.studio;

import java.util.Map;

/** Lenient readers for untrusted JSON objects. */
final class Input {
    private Input() {}

    /** Trimmed string value truncated to {@code max} characters, or "" when absent or not a string. */
    static String text(Map<String, ?> data, String key, int max) {
        Object value = data == null ? null : data.get(key);
        if (!(value instanceof String s)) return "";
        s = s.strip();
        return s.length() > max ? s.substring(0, max) : s;
    }

    /** JavaScript-style truthiness, used for the contact form honeypot. */
    static boolean truthy(Object value) {
        return switch (value) {
            case null -> false;
            case Boolean b -> b;
            case String s -> !s.isEmpty();
            case Number n -> n.doubleValue() != 0 && !Double.isNaN(n.doubleValue());
            default -> true;
        };
    }
}
