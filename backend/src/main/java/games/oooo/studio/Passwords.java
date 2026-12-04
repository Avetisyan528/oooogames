package games.oooo.studio;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.concurrent.Semaphore;
import org.bouncycastle.crypto.generators.Argon2BytesGenerator;
import org.bouncycastle.crypto.params.Argon2Parameters;

/**
 * Account password hashes.
 *
 * <p>New hashes are Argon2id in the standard PHC string format
 * ({@code $argon2id$v=19$m=19456,t=2,p=1$salt$hash}, OWASP's minimum recommended parameters, which
 * keep memory low on the 1 GB server). Hashes migrated from the old {@code ADMIN_PASSWORD_HASH}
 * are stored as {@code scrypt$salt:hex} and verified with {@link PasswordHasher}; they are replaced
 * with Argon2id at the next successful sign-in.
 */
final class Passwords {
    static final int MIN_LENGTH = 12;
    static final int MAX_LENGTH = 1024;
    static final String LEGACY_PREFIX = "scrypt$";

    private static final int MEMORY_KB = 19_456, ITERATIONS = 2, PARALLELISM = 1, SALT_BYTES = 16, HASH_BYTES = 32;
    private static final String PREFIX = "$argon2id$v=19$m=" + MEMORY_KB + ",t=" + ITERATIONS + ",p=" + PARALLELISM + "$";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getDecoder();
    /** At most two hashes at a time (~19 MB each), so a burst of sign-ins cannot exhaust memory. */
    private static final Semaphore SLOTS = new Semaphore(2);
    private static final String DUMMY = hash("timing-equalizer-" + RANDOM.nextLong());

    private Passwords() {}

    static String hash(String password) {
        byte[] salt = new byte[SALT_BYTES];
        RANDOM.nextBytes(salt);
        return PREFIX + B64.encodeToString(salt) + "$" + B64.encodeToString(argon2(password, salt, MEMORY_KB, ITERATIONS, PARALLELISM, HASH_BYTES));
    }

    static boolean verify(String password, String stored) {
        if (password == null || stored == null) return false;
        if (stored.startsWith(LEGACY_PREFIX))
            return PasswordHasher.matches(password, stored.substring(LEGACY_PREFIX.length()));
        try {
            // $argon2id$v=19$m=..,t=..,p=..$salt$hash
            String[] parts = stored.split("\\$");
            if (parts.length != 6 || !parts[1].equals("argon2id") || !parts[2].equals("v=19")) return false;
            int m = 0, t = 0, p = 0;
            for (String param : parts[3].split(",")) {
                String[] kv = param.split("=");
                int v = Integer.parseInt(kv[1]);
                switch (kv[0]) {
                    case "m" -> m = v;
                    case "t" -> t = v;
                    case "p" -> p = v;
                    default -> {
                        return false;
                    }
                }
            }
            if (m < 8 || m > 262_144 || t < 1 || t > 10 || p < 1 || p > 4) return false;
            byte[] expected = B64D.decode(parts[5]);
            return MessageDigest.isEqual(expected, argon2(password, B64D.decode(parts[4]), m, t, p, expected.length));
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** True when the hash should be upgraded to current parameters after a successful sign-in. */
    static boolean needsRehash(String stored) {
        return stored == null || !stored.startsWith(PREFIX);
    }

    /** Spends the same time as a real check when no account matches, so logins cannot be probed. */
    static void burn(String password) {
        verify(password == null ? "" : password, DUMMY);
    }

    /** Rejects weak new passwords with a message for the person choosing it. */
    static String requireAcceptable(Object value, String login) {
        if (!(value instanceof String password) || password.length() < MIN_LENGTH)
            throw new ApiException(400, "Choose a password of at least 12 characters.");
        if (password.length() > MAX_LENGTH) throw new ApiException(400, "That password is too long.");
        if (password.strip().equalsIgnoreCase(login))
            throw new ApiException(400, "Your password cannot be the same as your sign-in name.");
        return password;
    }

    private static byte[] argon2(String password, byte[] salt, int memoryKb, int iterations, int parallelism, int length) {
        Argon2Parameters params = new Argon2Parameters.Builder(Argon2Parameters.ARGON2_id)
                .withVersion(Argon2Parameters.ARGON2_VERSION_13)
                .withMemoryAsKB(memoryKb)
                .withIterations(iterations)
                .withParallelism(parallelism)
                .withSalt(salt)
                .build();
        Argon2BytesGenerator generator = new Argon2BytesGenerator();
        generator.init(params);
        byte[] out = new byte[length];
        SLOTS.acquireUninterruptibly();
        try {
            generator.generateBytes(password.getBytes(UTF_8), out);
        } finally {
            SLOTS.release();
        }
        return out;
    }
}
