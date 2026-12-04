package games.oooo.studio;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Imports initial content exactly once, into a fresh database. The seed file is either
 * frontend/src/data/posts.json (an array of posts) or a legacy Node store .data/content.json
 * ({@code {posts, inquiries, comments}}). Deleting posts later never re-seeds.
 */
@Component
public class SeedRunner implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SeedRunner.class);

    private final StudioStore store;
    private final StudioProperties props;
    private final TransactionTemplate transaction;

    public SeedRunner(StudioStore store, StudioProperties props, TransactionTemplate transaction) {
        this.store = store;
        this.props = props;
        this.transaction = transaction;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        Path file = props.seedFile().isBlank() ? null : Path.of(props.seedFile());
        if (file == null || !Files.isRegularFile(file)) {
            log.warn("Seed file {} not found; starting without initial posts.", file);
            return;
        }
        String json = Files.readString(file).replaceFirst("^﻿", "");
        transaction.executeWithoutResult(status -> {
            if (!store.markSeeded()) return;
            int count = json.stripLeading().startsWith("[")
                    ? importPosts(JsonParserFactory.getJsonParser().parseList(json))
                    : importStore(JsonParserFactory.getJsonParser().parseMap(json));
            log.info("Imported initial content from {} ({} posts).", file, count);
        });
    }

    private int importStore(Map<String, Object> state) {
        int count = importPosts(list(state.get("posts")));
        for (Map<String, Object> c : maps(state.get("comments")))
            store.importComment(
                    id(c),
                    Input.text(c, "postId", 100),
                    Input.text(c, "name", 80),
                    Input.text(c, "message", 2000),
                    Boolean.TRUE.equals(c.get("approved")),
                    instant(c.get("createdAt")));
        for (Map<String, Object> i : maps(state.get("inquiries")))
            store.addInquiry(new StudioStore.NewInquiry(
                    id(i),
                    Input.text(i, "name", 100),
                    Input.text(i, "email", 254),
                    Input.text(i, "message", 10_000),
                    Input.text(i, "service", 100),
                    null,
                    null,
                    null,
                    "",
                    I18n.FALLBACK,
                    null,
                    instant(i.get("createdAt"))));
        return count;
    }

    /** Posts keep their file order: the first entry is treated as the most recently created. */
    private int importPosts(List<Object> posts) {
        Instant base = Instant.now();
        List<Map<String, Object>> items = maps(posts);
        for (int i = 0; i < items.size(); i++) {
            Map<String, Object> data = items.get(i);
            String updatedAt = data.get("updatedAt") instanceof String s && !s.isEmpty()
                    ? instant(s).toString()
                    : null;
            store.insertPost(id(data), Post.fromInput(data), base.minusMillis(i), updatedAt, null);
        }
        return items.size();
    }

    private static String id(Map<String, Object> data) {
        String id = Input.text(data, "id", 100);
        return id.matches("[a-zA-Z0-9-]+") ? id : UUID.randomUUID().toString();
    }

    private static Instant instant(Object value) {
        try {
            return value instanceof String s ? Instant.parse(s) : Instant.now();
        } catch (DateTimeParseException e) {
            return Instant.now();
        }
    }

    @SuppressWarnings("unchecked")
    private static List<Object> list(Object value) {
        return value instanceof List<?> l ? (List<Object>) l : List.of();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> maps(Object value) {
        return list(value).stream()
                .filter(Map.class::isInstance)
                .map(m -> (Map<String, Object>) m)
                .toList();
    }
}
