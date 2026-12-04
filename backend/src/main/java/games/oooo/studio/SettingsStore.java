package games.oooo.studio;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Site-wide settings managed by the main administrator. Currently: the homepage hero. */
@Repository
public class SettingsStore {
    static final Set<String> HERO_TARGETS = Set.of("contact", "portfolio", "services", "about");

    private final JdbcClient db;

    public SettingsStore(JdbcClient db) {
        this.db = db;
    }

    public Map<String, Object> hero() {
        return db.sql("select value::text from site_settings where key = 'hero'")
                .query(String.class)
                .optional()
                .map(Json::object)
                .orElseGet(LinkedHashMap::new);
    }

    /** Validates and stores the hero: video and poster (uploads or HTTPS), localized headline and buttons. */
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
        db.sql("insert into site_settings (key, value) values ('hero', cast(:value as jsonb))"
                        + " on conflict (key) do update set value = excluded.value, updated_at = now()")
                .param("value", Json.write(hero))
                .update();
        return hero;
    }
}
