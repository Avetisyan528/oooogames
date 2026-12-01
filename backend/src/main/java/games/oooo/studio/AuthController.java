package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final StudioProperties props;
    private final SessionService sessions;
    private final RateLimiter limiter;

    public AuthController(StudioProperties props, SessionService sessions, RateLimiter limiter) {
        this.props = props;
        this.sessions = sessions;
        this.limiter = limiter;
    }

    @GetMapping("/session")
    Map<String, Boolean> session(HttpServletRequest request) {
        return Map.of("authenticated", sessions.isValid(request), "configured", props.adminConfigured());
    }

    @PostMapping("/login")
    ResponseEntity<Map<String, Boolean>> login(@RequestBody Map<String, Object> data, HttpServletRequest request) {
        if (!props.adminConfigured()) throw new ApiException(503, "Administration is not configured yet.");
        if (limiter.limited("login:" + request.getRemoteAddr(), 8, Duration.ofMinutes(15)))
            throw new ApiException(429, "Too many sign-in attempts. Try again in 15 minutes.");
        if (!(data.get("password") instanceof String password)
                || password.length() > 1024
                || !PasswordHasher.matches(password, props.adminPasswordHash()))
            throw new ApiException(401, "Incorrect password.");
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessions.cookie(sessions.create(), SessionService.TTL))
                .body(Map.of("ok", true));
    }

    @PostMapping("/logout")
    ResponseEntity<Map<String, Boolean>> logout(HttpServletRequest request) {
        sessions.end(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessions.cookie("", Duration.ZERO))
                .body(Map.of("ok", true));
    }
}
