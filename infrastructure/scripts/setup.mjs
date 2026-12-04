// Creates or completes the private infrastructure/.env file:
//   ADMIN_PASSWORD_HASH  scrypt hash of a new random password (printed once) for the first main
//                        administrator account, created as OWNER_LOGIN (default "admin") on the
//                        backend's first start when no administrator exists. Alternative without
//                        a password in .env: docker compose run --rm backend --owner-invite=<login>
//   POSTGRES_PASSWORD    random database password for Docker Compose
// Values already set in .env are never changed. Run with: node infrastructure/scripts/setup.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { promises as fs } from "node:fs";

// .env sits next to compose.yaml, independent of the current directory.
const ENV_FILE = new URL("../.env", import.meta.url);

// "salt:hex" — the format the Spring backend's PasswordHasher verifies.
const passwordHash = (password, salt = randomBytes(16).toString("hex")) =>
  salt + ":" + scryptSync(password, salt, 64).toString("hex");

let env = "";
try {
  env = await fs.readFile(ENV_FILE, "utf8");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}

const added = [];
function setIfMissing(key, value) {
  if (new RegExp(`^${key}=\\S`, "m").test(env)) return false;
  const empty = new RegExp(`^${key}=[ \\t]*$`, "m");
  if (empty.test(env)) env = env.replace(empty, `${key}=${value}`);
  else env += (env && !env.endsWith("\n") ? "\n" : "") + `${key}=${value}\n`;
  added.push(key);
  return true;
}

const password = randomBytes(18).toString("base64url");
const createdAdmin = setIfMissing("ADMIN_PASSWORD_HASH", passwordHash(password));
setIfMissing("POSTGRES_PASSWORD", randomBytes(24).toString("hex"));

if (!added.length) {
  console.log(
    "infrastructure/.env already contains ADMIN_PASSWORD_HASH and POSTGRES_PASSWORD; nothing changed.\n" +
      "Passwords are changed in the admin (/admin → Account). To regain access to the main\n" +
      "administrator account: docker compose run --rm backend --owner-invite=<login>",
  );
} else {
  await fs.writeFile(ENV_FILE, env, { mode: 0o600 });
  console.log("Updated infrastructure/.env: " + added.join(", "));
  if (createdAdmin)
    console.log(
      "\nAdministrator password (shown once, keep it in your password manager):\n\n" +
        password +
        '\n\nStart the stack (docker compose up -d --build), open /admin and sign in as "admin"\n' +
        "(or your OWNER_LOGIN) with this password, then change it under Account.\n" +
        "This only creates the account while no main administrator exists." +
        "\nThe password cannot be recovered from the stored hash.",
    );
}
