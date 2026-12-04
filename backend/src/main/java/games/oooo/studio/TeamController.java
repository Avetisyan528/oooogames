package games.oooo.studio;

import java.util.List;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public team profiles, and their management by the main administrator. */
@RestController
@RequestMapping("/api")
public class TeamController {

    /** What visitors see: never the linked account or its sign-in name. */
    public record PublicMember(
            String id, String slug, String displayName, Map<String, String> role, Map<String, String> bio,
            String portrait, List<TeamStore.Link> links, boolean former) {
        static PublicMember of(TeamStore.Member m) {
            return new PublicMember(m.id(), m.slug(), m.displayName(), m.role(), m.bio(), m.portrait(), m.links(),
                    "former".equals(m.status()));
        }
    }

    private final TeamStore team;
    private final StudioStore posts;

    public TeamController(TeamStore team, StudioStore posts) {
        this.team = team;
        this.posts = posts;
    }

    @GetMapping("/team")
    Map<String, List<PublicMember>> publicTeam() {
        return Map.of("members", team.publicTeam().stream().map(PublicMember::of).toList());
    }

    @GetMapping("/team/{slug:[a-z0-9-]+}")
    Map<String, Object> profile(@PathVariable String slug) {
        var member = team.publicMember(slug).orElseThrow(() -> new ApiException(404, "Team member not found."));
        return Map.of(
                "member", PublicMember.of(member),
                "credits", team.credits(member.id()),
                "posts", posts.publishedPostsBy(member.id()));
    }

    // Administration. Every signed-in account can read the list (credit and byline pickers);
    // only the main administrator changes profiles.

    @GetMapping("/admin/team")
    Map<String, List<TeamStore.Member>> all(@RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        List<TeamStore.Member> members = team.all();
        if (!user.owner())
            members = members.stream()
                    .map(m -> new TeamStore.Member(m.id(), m.slug(), m.displayName(), m.role(), m.bio(), m.portrait(),
                            m.links(), m.sortOrder(), m.status(), m.publicProfile(), null, null, false))
                    .toList();
        return Map.of("members", members);
    }

    @PostMapping("/admin/team")
    ResponseEntity<Map<String, TeamStore.Member>> create(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        String id = save(null, data);
        return ResponseEntity.status(201).body(Map.of("member", team.byId(id).orElseThrow()));
    }

    @PutMapping("/admin/team/{id:[a-zA-Z0-9-]+}")
    Map<String, TeamStore.Member> update(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        save(id, data);
        return Map.of("member", team.byId(id).orElseThrow());
    }

    @PutMapping("/admin/team-order")
    Map<String, Boolean> reorder(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.requireOwner();
        team.reorder(Db.ids(data, "ids", 500));
        return Map.of("ok", true);
    }

    private String save(String id, Map<String, Object> data) {
        try {
            return team.save(id, data);
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "That profile URL is already in use.");
        }
    }
}
