package games.oooo.studio;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sends visitors of unprefixed public URLs ({@code /}, {@code /portfolio/timesplit}, legacy
 * {@code /games/...}) to the same page under a locale: their saved choice first (cookie
 * {@code oooo_locale}, set when they pick a language), then the best match from Accept-Language
 * by preference weight, ignoring regional variants (ru-UA → ru), then English. URLs that already
 * carry a locale never reach this endpoint. nginx forwards the original URI in X-Original-URI.
 */
@RestController
public class LocaleController {
    static final String COOKIE = "oooo_locale";

    @GetMapping("/api/locale-redirect")
    ResponseEntity<Void> redirect(
            @RequestHeader(value = "X-Original-URI", required = false) String uri,
            @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @CookieValue(value = COOKIE, required = false) String saved) {
        String locale = saved != null && I18n.LOCALES.contains(saved) ? saved : negotiate(acceptLanguage);
        return ResponseEntity.status(302)
                .header(HttpHeaders.LOCATION, "/" + locale + publicPath(uri))
                .header(HttpHeaders.VARY, "Accept-Language, Cookie")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .build();
    }

    /** The highest-weighted supported language in an Accept-Language header, or English. */
    static String negotiate(String header) {
        if (header == null || header.isBlank()) return I18n.FALLBACK;
        List<Locale.LanguageRange> ranges;
        try {
            ranges = Locale.LanguageRange.parse(header);
        } catch (IllegalArgumentException e) {
            return I18n.FALLBACK;
        }
        return ranges.stream()
                .filter(r -> r.getWeight() > 0)
                .sorted(Comparator.comparingDouble(Locale.LanguageRange::getWeight).reversed())
                .map(r -> r.getRange().split("-")[0].toLowerCase(Locale.ROOT))
                .filter(I18n.LOCALES::contains)
                .findFirst()
                .orElse(I18n.FALLBACK);
    }

    /** Maps a request URI to its path under a locale; unsafe input collapses to the home page. */
    static String publicPath(String uri) {
        if (uri == null || uri.isEmpty()) return "/";
        int q = uri.indexOf('?');
        String path = q < 0 ? uri : uri.substring(0, q);
        String query = q < 0 ? "" : uri.substring(q + 1);
        if (!path.startsWith("/") || path.startsWith("//") || !path.matches("[A-Za-z0-9/._~-]*") || path.contains(".."))
            return "/";
        if (path.equals("/oooogames") || path.startsWith("/oooogames/")) path = path.substring("/oooogames".length());
        if (path.isEmpty()) path = "/";
        if (path.equals("/games") || path.startsWith("/games/")) path = "/portfolio" + path.substring("/games".length());
        if (path.equals("/team") || path.equals("/team/")) return "/about#team";
        if (!query.isEmpty() && query.matches("[A-Za-z0-9=&._~%+-]{1,500}")) path += "?" + query;
        return path;
    }
}
