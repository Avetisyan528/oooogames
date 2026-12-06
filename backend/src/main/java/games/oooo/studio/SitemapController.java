package games.oooo.studio;

import java.util.ArrayList;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /sitemap.xml} (nginx proxies it here): every public page in every language, built from
 * what is published right now. Addresses use the first {@code PUBLIC_ORIGIN}.
 */
@RestController
public class SitemapController {
    private static final List<String> LOCALES = List.of("en", "hy", "ru");
    private static final List<String> PAGES =
            List.of("", "portfolio", "services", "about", "blog", "contact", "privacy", "terms", "links");

    private final StudioProperties props;
    private final PortfolioStore portfolio;
    private final ServiceStore services;
    private final StudioStore posts;
    private final TeamStore team;

    public SitemapController(
            StudioProperties props, PortfolioStore portfolio, ServiceStore services, StudioStore posts, TeamStore team) {
        this.props = props;
        this.portfolio = portfolio;
        this.services = services;
        this.posts = posts;
        this.team = team;
    }

    @GetMapping("/api/sitemap.xml")
    ResponseEntity<String> sitemap() {
        List<String> paths = new ArrayList<>(PAGES);
        portfolio.publishedCards().forEach(p -> paths.add("portfolio/" + p.slug()));
        services.list(true, true).forEach(s -> paths.add("services/" + s.slug()));
        posts.publishedPosts().forEach(p -> paths.add("blog/" + p.slug()));
        team.publicTeam().forEach(m -> paths.add("team/" + m.slug()));

        String origin = props.allowedOrigins().getFirst();
        StringBuilder xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
                .append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" ")
                .append("xmlns:xhtml=\"http://www.w3.org/1999/xhtml\">\n");
        for (String path : paths) {
            for (String locale : LOCALES) {
                xml.append("  <url><loc>").append(url(origin, locale, path)).append("</loc>");
                // Each language version names the others, so search engines show the right one.
                for (String other : LOCALES)
                    xml.append("<xhtml:link rel=\"alternate\" hreflang=\"").append(other)
                            .append("\" href=\"").append(url(origin, other, path)).append("\"/>");
                xml.append("</url>\n");
            }
        }
        xml.append("</urlset>\n");
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_XML).body(xml.toString());
    }

    /** Slugs are [a-z0-9-] and the origin is validated, so nothing here needs XML escaping. */
    private static String url(String origin, String locale, String path) {
        return origin + "/" + locale + "/" + path;
    }
}
