const nextJest = require("next/jest");

const createJestConfig = nextJest({ dir: "./" });

module.exports = createJestConfig({
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/src/setupTests.js"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    // Server modules import "server-only", which throws outside a server bundle.
    "^server-only$": "<rootDir>/node_modules/server-only/empty.js",
    "^@radix-ui/primitive/is-development$":
      "<rootDir>/node_modules/@radix-ui/primitive/dist/internal/is-development.true.js",
  },
});
