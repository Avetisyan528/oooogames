// Creates or completes the private infrastructure/.env file:
//   ADMIN_PASSWORD_HASH  scrypt hash of a new random admin password (printed once)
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
      "To rotate the administrator password, delete the ADMIN_PASSWORD_HASH line and run this again.",
  );
} else {
  await fs.writeFile(ENV_FILE, env, { mode: 0o600 });
  console.log("Updated infrastructure/.env: " + added.join(", "));
  if (createdAdmin)
    console.log(
      "\nAdministrator password (shown once, keep it in your password manager):\n\n" +
        password +
        "\n\nRestart the backend (docker compose up -d), then open /oooogames/#/admin." +
        "\nThe password cannot be recovered from the stored hash.",
    );
}
