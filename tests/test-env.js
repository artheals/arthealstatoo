try {
  require("dotenv").config({ path: ".env.local" });
} catch {
  // dotenv is optional in CI environments where env vars are injected directly
}

const baseURL = process.env.BASE_URL || "http://localhost:3000";

function getAdminCredentials() {
  const email = process.env.TEST_ADMIN_EMAIL;
  const password = process.env.TEST_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Missing TEST_ADMIN_EMAIL or TEST_ADMIN_PASSWORD environment variables for E2E tests. Set them in your shell or .env.local (see .env.example)."
    );
  }
  return { email, password };
}

function getArtistCredentials() {
  const email = process.env.TEST_ARTIST_EMAIL;
  const password = process.env.TEST_ARTIST_PASSWORD;
  const name = process.env.TEST_ARTIST_NAME || "Erik";
  if (!email || !password) {
    throw new Error(
      "Missing TEST_ARTIST_EMAIL or TEST_ARTIST_PASSWORD environment variables for RBAC E2E tests. Set them in your shell or .env.local (see .env.example)."
    );
  }
  return { email, password, name };
}

module.exports = {
  baseURL,
  getAdminCredentials,
  getArtistCredentials,
};
