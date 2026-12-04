package games.oooo.studio;

import java.util.List;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public services and their management ({@code services.manage}). */
@RestController
@RequestMapping("/api")
public class ServicesController {
    private final ServiceStore store;

    public ServicesController(ServiceStore store) {
        this.store = store;
    }

    @GetMapping("/services")
    Map<String, List<ServiceStore.Service>> services() {
        return Map.of("services", store.list(true, true));
    }

    @GetMapping("/services/{slug:[a-z0-9-]+}")
    Map<String, ServiceStore.Service> service(@PathVariable String slug) {
        return Map.of("service", store.bySlug(slug, true).orElseThrow(() -> new ApiException(404, "Service not found.")));
    }

    /** Every signed-in account can read services (inquiry and project pickers). */
    @GetMapping("/admin/services")
    Map<String, List<ServiceStore.Service>> all() {
        return Map.of("services", store.list(false, false));
    }

    @PostMapping("/admin/services")
    @Transactional
    public ResponseEntity<Map<String, ServiceStore.Service>> create(
            @RequestBody Map<String, Object> data, @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.SERVICES_MANAGE);
        String id = save(null, data);
        return ResponseEntity.status(201).body(Map.of("service", store.byId(id).orElseThrow()));
    }

    @PutMapping("/admin/services/{id:[a-zA-Z0-9-]+}")
    @Transactional
    public Map<String, ServiceStore.Service> update(
            @PathVariable String id,
            @RequestBody Map<String, Object> data,
            @RequestAttribute(CurrentUser.ATTRIBUTE) CurrentUser user) {
        user.require(CurrentUser.SERVICES_MANAGE);
        save(id, data);
        return Map.of("service", store.byId(id).orElseThrow());
    }

    private String save(String id, Map<String, Object> data) {
        try {
            return store.save(id, data, Db.ids(data, "memberIds", 20), Db.ids(data, "projectIds", 30));
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "That service URL is already in use.");
        }
    }
}
