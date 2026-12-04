package games.oooo.studio;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Reads and writes the jsonb columns (localized text, links, permissions, settings). */
final class Json {
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final TypeReference<LinkedHashMap<String, String>> TEXT = new TypeReference<>() {};
    private static final TypeReference<LinkedHashMap<String, Object>> OBJECT = new TypeReference<>() {};
    private static final TypeReference<List<Object>> LIST = new TypeReference<>() {};

    private Json() {}

    static String write(Object value) {
        return MAPPER.writeValueAsString(value);
    }

    /** A localized text column: {"en": "...", "hy": "..."}; null or invalid becomes an empty map. */
    static Map<String, String> text(String json) {
        if (json == null || json.isBlank()) return new LinkedHashMap<>();
        try {
            return MAPPER.readValue(json, TEXT);
        } catch (RuntimeException e) {
            return new LinkedHashMap<>();
        }
    }

    static Map<String, Object> object(String json) {
        if (json == null || json.isBlank()) return new LinkedHashMap<>();
        return MAPPER.readValue(json, OBJECT);
    }

    static List<Object> list(String json) {
        if (json == null || json.isBlank()) return List.of();
        return MAPPER.readValue(json, LIST);
    }
}
