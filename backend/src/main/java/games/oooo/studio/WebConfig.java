package games.oooo.studio;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final SessionService sessions;
    private final Path uploadsDir;

    public WebConfig(SessionService sessions, StudioProperties props) {
        this.sessions = sessions;
        this.uploadsDir = Path.of(props.uploadsDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(uploadsDir);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot create uploads directory " + uploadsDir, e);
        }
    }

    /** Every /api/admin route requires a valid administrator session. */
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
                    @Override
                    public boolean preHandle(
                            HttpServletRequest request, HttpServletResponse response, Object handler) {
                        if (!sessions.isValid(request))
                            throw new ApiException(401, "Please sign in to continue.");
                        return true;
                    }
                })
                .addPathPatterns("/api/admin/**");
    }

    /**
     * Serves uploaded images. In Docker, nginx serves /uploads directly from the shared volume;
     * this handler covers local development through the React dev proxy.
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/uploads/**")
                .addResourceLocations(uploadsDir.toUri().toString())
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }
}
