package games.oooo.studio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Small mapping helpers shared by the stores. Timestamps travel as ISO-8601 UTC strings with millis. */
final class Db {
    private Db() {}

    static String now() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS).toString();
    }

    static OffsetDateTime timestamp(Instant instant) {
        return instant == null ? null : instant.atOffset(ZoneOffset.UTC);
    }

    static String iso(Instant instant) {
        return instant == null ? null : instant.truncatedTo(ChronoUnit.MILLIS).toString();
    }

    static String iso(ResultSet rs, String column) throws SQLException {
        OffsetDateTime value = rs.getObject(column, OffsetDateTime.class);
        return value == null ? null : iso(value.toInstant());
    }

    static Map<String, String> text(ResultSet rs, String column) throws SQLException {
        return Json.text(rs.getString(column));
    }

    /** A list of ids from untrusted input; non-strings, blanks and duplicates are dropped, order kept. */
    static List<String> ids(Map<String, ?> data, String key, int max) {
        List<String> result = new ArrayList<>();
        if (data != null && data.get(key) instanceof List<?> list)
            for (Object item : list)
                if (item instanceof String s && s.matches("[A-Za-z0-9-]{1,100}") && !result.contains(s)) {
                    result.add(s);
                    if (result.size() >= max) break;
                }
        return result;
    }

    /** Maps from a JSON array of objects in untrusted input. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> objects(Map<String, ?> data, String key, int max) {
        List<Map<String, Object>> result = new ArrayList<>();
        if (data != null && data.get(key) instanceof List<?> list)
            for (Object item : list)
                if (item instanceof Map<?, ?> map && result.size() < max) result.add((Map<String, Object>) map);
        return result;
    }

    static int integer(Map<String, ?> data, String key, int fallback) {
        return data != null && data.get(key) instanceof Number n ? n.intValue() : fallback;
    }
}
