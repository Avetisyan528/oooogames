package games.oooo.studio;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import org.bouncycastle.crypto.generators.SCrypt;

/**
 * scrypt hashes in the format "salt:hexdigest", identical to Node's
 * {@code scryptSync(password, salt, 64)} (N=16384, r=8, p=1, salt used as UTF-8 text).
 */
public final class PasswordHasher {
    private static final int N = 16384, R = 8, P = 1, LENGTH = 64;
    private static final HexFormat HEX = HexFormat.of();
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordHasher() {}

    public static String hash(String password) {
        byte[] saltBytes = new byte[16];
        RANDOM.nextBytes(saltBytes);
        String salt = HEX.formatHex(saltBytes);
        return salt + ":" + HEX.formatHex(derive(password, salt));
    }

    public static boolean matches(String password, String stored) {
        try {
            int split = stored.indexOf(':');
            if (split < 1) return false;
            byte[] expected = HEX.parseHex(stored.substring(split + 1));
            byte[] actual = derive(password, stored.substring(0, split));
            return MessageDigest.isEqual(expected, actual);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static byte[] derive(String password, String salt) {
        return SCrypt.generate(password.getBytes(UTF_8), salt.getBytes(UTF_8), N, R, P, LENGTH);
    }
}
