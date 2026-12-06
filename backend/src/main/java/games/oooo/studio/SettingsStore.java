package games.oooo.studio;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Site-wide settings managed by the main administrator, one {@code site_settings} row each: the
 * homepage hero, the footer's social links, the privacy policy and terms of use, and the /links page.
 */
@Repository
public class SettingsStore {
    static final Set<String> HERO_TARGETS = Set.of("contact", "portfolio", "services", "about");
    /** Footer order. */
    static final List<String> NETWORKS =
            List.of("instagram", "telegram", "discord", "youtube", "tiktok", "facebook", "x", "linkedin");
    static final Set<String> LEGAL_TYPES = Set.of("privacy", "terms");
    static final Set<String> BLOCK_TYPES = Set.of("h1", "h2", "h3", "h4", "h5", "h6", "p");

    private static final int MAX_BLOCKS = 500, MAX_SPANS = 200, MAX_DOCUMENT_CHARS = 60_000, MAX_LINKS = 50;
    private static final Pattern LINK_ID = Pattern.compile("[a-z0-9-]{1,40}");

    private final JdbcClient db;

    public SettingsStore(JdbcClient db) {
        this.db = db;
    }

    private Map<String, Object> read(String key) {
        return db.sql("select value::text from site_settings where key = :key")
                .param("key", key)
                .query(String.class)
                .optional()
                .map(Json::object)
                .orElseGet(LinkedHashMap::new);
    }

    private void write(String key, Object value) {
        db.sql("insert into site_settings (key, value) values (:key, cast(:value as jsonb))"
                        + " on conflict (key) do update set value = excluded.value, updated_at = now()")
                .param("key", key)
                .param("value", Json.write(value))
                .update();
    }

    // Hero

    public Map<String, Object> hero() {
        return read("hero");
    }

    /**
     * Validates and stores the hero: video and poster (uploads or HTTPS) and the localized headline,
     * which the homepage keeps for screen readers and search engines but does not draw over the video.
     */
    public Map<String, Object> saveHero(Map<String, Object> data) {
        Map<String, Object> hero = new LinkedHashMap<>();
        hero.put("videoUrl", I18n.mediaUrl(data, "videoUrl"));
        hero.put("posterUrl", I18n.mediaUrl(data, "posterUrl"));
        Map<String, String> headline = I18n.text(data, "headline", 160);
        if (!I18n.hasFallback(headline))
            throw new ApiException(400, "Add an English headline. It is shown when a translation is missing.");
        hero.put("headline", headline);
        hero.put("subline", I18n.text(data, "subline", 300));
        hero.put("primaryLabel", I18n.text(data, "primaryLabel", 40));
        hero.put("secondaryLabel", I18n.text(data, "secondaryLabel", 40));
        String target = Input.text(data, "secondaryTarget", 20);
        hero.put("secondaryTarget", HERO_TARGETS.contains(target) ? target : "contact");
        write("hero", hero);
        return hero;
    }

    // Social links

    /** Every supported network in footer order: {@code [{network, url, visible}]}. */
    public List<Map<String, Object>> socials() {
        Map<String, Object> stored = read("socials");
        List<Map<String, Object>> result = new ArrayList<>();
        for (String network : NETWORKS) {
            Map<?, ?> item = stored.get(network) instanceof Map<?, ?> m ? m : Map.of();
            String url = item.get("url") instanceof String s ? s : "";
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("network", network);
            entry.put("url", url);
            entry.put("visible", !url.isEmpty() && Boolean.TRUE.equals(item.get("visible")));
            result.add(entry);
        }
        return result;
    }

    /** What visitors see: visible networks that have a link, as {@code [{network, url}]}. */
    public List<Map<String, Object>> visibleSocials() {
        return socials().stream()
                .filter(s -> Boolean.TRUE.equals(s.get("visible")))
                .map(s -> Map.<String, Object>of("network", s.get("network"), "url", s.get("url")))
                .toList();
    }

    /** Accepts {@code {"socials": [{network, url, visible}]}}; links must be HTTPS. */
    public List<Map<String, Object>> saveSocials(Map<String, Object> data) {
        Map<String, Object> stored = new LinkedHashMap<>();
        if (data.get("socials") instanceof List<?> items)
            for (Object o : items) {
                if (!(o instanceof Map<?, ?> raw) || !(raw.get("network") instanceof String network)) continue;
                if (!NETWORKS.contains(network)) continue;
                @SuppressWarnings("unchecked")
                Map<String, Object> item = (Map<String, Object>) raw;
                String url = I18n.httpsUrl(item, "url");
                boolean visible = Boolean.TRUE.equals(item.get("visible"));
                if (visible && url.isEmpty())
                    throw new ApiException(400, "Add a link before showing " + network + " in the footer.");
                stored.put(network, Map.of("url", url, "visible", visible));
            }
        write("socials", stored);
        return socials();
    }

    // Privacy policy and terms of use

    /**
     * A legal page in every language that has one: {@code {en: {blocks, updatedAt}, ...}}. A block is
     * {@code {type: h1..h6|p, spans: [{text, b, i, u}]}}; the site renders it as text, never as HTML.
     */
    public Map<String, Object> legal(String type) {
        if (!LEGAL_TYPES.contains(type)) throw new ApiException(404, "Not found.");
        return read("legal." + type);
    }

    /** Replaces one language of a legal page. An empty document removes that language. */
    public Map<String, Object> saveLegal(String type, String locale, Map<String, Object> data) {
        if (!LEGAL_TYPES.contains(type) || !I18n.LOCALES.contains(locale)) throw new ApiException(404, "Not found.");
        List<Map<String, Object>> blocks = blocks(data.get("blocks"));
        Map<String, Object> document = read("legal." + type);
        if (blocks.isEmpty()) document.remove(locale);
        else document.put(locale, Map.of("blocks", blocks, "updatedAt", Instant.now().toString()));
        write("legal." + type, document);
        return document;
    }

    private static List<Map<String, Object>> blocks(Object value) {
        if (!(value instanceof List<?> list)) throw new ApiException(400, "Send the page as a list of blocks.");
        if (list.size() > MAX_BLOCKS)
            throw new ApiException(400, "This page has too many paragraphs. Split it up or shorten it.");
        List<Map<String, Object>> blocks = new ArrayList<>();
        int chars = 0;
        for (Object o : list) {
            if (!(o instanceof Map<?, ?> block)) continue;
            String type = block.get("type") instanceof String t && BLOCK_TYPES.contains(t) ? t : "p";
            List<Map<String, Object>> spans = new ArrayList<>();
            if (block.get("spans") instanceof List<?> rawSpans) {
                if (rawSpans.size() > MAX_SPANS) throw new ApiException(400, "A paragraph has too much formatting.");
                for (Object s : rawSpans) {
                    if (!(s instanceof Map<?, ?> span) || !(span.get("text") instanceof String text) || text.isEmpty())
                        continue;
                    chars += text.length();
                    Map<String, Object> clean = new LinkedHashMap<>();
                    clean.put("text", text);
                    for (String mark : List.of("b", "i", "u"))
                        if (Boolean.TRUE.equals(span.get(mark))) clean.put(mark, true);
                    spans.add(clean);
                }
            }
            if (spans.stream().allMatch(s -> ((String) s.get("text")).isBlank())) continue;
            blocks.add(Map.of("type", type, "spans", spans));
        }
        if (chars > MAX_DOCUMENT_CHARS)
            throw new ApiException(400, "This page is longer than " + MAX_DOCUMENT_CHARS + " characters. Shorten it.");
        return blocks;
    }

    // Links page

    /** The /links page: {@code {title, bio, showSocials, items: [{id, label, url, visible}]}}. */
    public Map<String, Object> links() {
        Map<String, Object> links = read("links");
        links.putIfAbsent("title", Map.of());
        links.putIfAbsent("bio", Map.of());
        links.putIfAbsent("showSocials", true);
        links.putIfAbsent("items", List.of());
        return links;
    }

    /** The links page for visitors: hidden links left out. */
    public Map<String, Object> publicLinks() {
        Map<String, Object> links = links();
        if (links.get("items") instanceof List<?> items)
            links.put("items", items.stream()
                    .filter(i -> i instanceof Map<?, ?> m && Boolean.TRUE.equals(m.get("visible")))
                    .toList());
        return links;
    }

    public Map<String, Object> saveLinks(Map<String, Object> data) {
        Map<String, Object> links = new LinkedHashMap<>();
        links.put("title", I18n.text(data, "title", 80));
        links.put("bio", I18n.text(data, "bio", 300));
        links.put("showSocials", !Boolean.FALSE.equals(data.get("showSocials")));
        List<Map<String, Object>> items = new ArrayList<>();
        if (data.get("items") instanceof List<?> list) {
            if (list.size() > MAX_LINKS) throw new ApiException(400, "Keep the page to " + MAX_LINKS + " links or fewer.");
            for (Object o : list) {
                if (!(o instanceof Map<?, ?> raw)) continue;
                @SuppressWarnings("unchecked")
                Map<String, Object> item = (Map<String, Object>) raw;
                Map<String, String> label = I18n.text(item, "label", 80);
                String url = linkUrl(Input.text(item, "url", 2000));
                if (label.isEmpty() && url.isEmpty()) continue;
                if (!I18n.hasFallback(label)) throw new ApiException(400, "Give every link an English label.");
                if (url.isEmpty()) throw new ApiException(400, "Add an address for “" + label.get("en") + "”.");
                String id = Input.text(item, "id", 40);
                Map<String, Object> clean = new LinkedHashMap<>();
                clean.put("id", LINK_ID.matcher(id).matches() ? id : UUID.randomUUID().toString());
                clean.put("label", label);
                clean.put("url", url);
                clean.put("visible", !Boolean.FALSE.equals(item.get("visible")));
                items.add(clean);
            }
        }
        links.put("items", items);
        write("links", links);
        return links;
    }

    /** HTTPS, email, or a page of this site ("/en/portfolio"). */
    private static String linkUrl(String url) {
        if (url.isEmpty() || url.startsWith("https://") || url.startsWith("mailto:")
                || (url.startsWith("/") && !url.startsWith("//") && !url.contains("\\")))
            return url;
        throw new ApiException(400, "Links must start with https://, mailto: or / for a page of this site.");
    }
}
