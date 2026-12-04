package games.oooo.studio;

import java.util.Arrays;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class StudioApplication {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(StudioApplication.class);
        // One-off command (see OwnerBootstrap): no web server, so it can run next to the live backend.
        if (Arrays.stream(args).anyMatch(a -> a.startsWith("--" + OwnerBootstrap.INVITE_ARG + "=")))
            app.setWebApplicationType(WebApplicationType.NONE);
        app.run(args);
    }
}
