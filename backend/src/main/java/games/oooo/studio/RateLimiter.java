package games.oooo.studio;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Fixed-window, in-memory request counter keyed by action and client IP. */
@Component
public class RateLimiter {
    private record Window(int count, long until) {}

    private final Map<String, Window> windows = new HashMap<>();

    /** Records a hit and returns true when {@code key} has exceeded {@code max} hits in the window. */
    public synchronized boolean limited(String key, int max, Duration window) {
        long now = System.currentTimeMillis();
        windows.values().removeIf(w -> w.until < now);
        Window current = windows.getOrDefault(key, new Window(0, now + window.toMillis()));
        current = new Window(current.count + 1, current.until);
        windows.put(key, current);
        return current.count > max;
    }

    /** True when {@code key} already has {@code max} hits in its window; records nothing. */
    public synchronized boolean reached(String key, int max) {
        Window current = windows.get(key);
        return current != null && current.until >= System.currentTimeMillis() && current.count >= max;
    }

    /** Records a hit without checking a limit (pair with {@link #reached}). */
    public synchronized void record(String key, Duration window) {
        limited(key, Integer.MAX_VALUE, window);
    }

    public synchronized void reset() {
        windows.clear();
    }
}
