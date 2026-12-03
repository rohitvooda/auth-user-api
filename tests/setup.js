import "dotenv/config";

const databaseUrl = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(databaseUrl.pathname.slice(1)) === "auth_user_db") {
  databaseUrl.pathname = "/auth_user_api_test";
}
if (decodeURIComponent(databaseUrl.pathname.slice(1)) !== "auth_user_api_test") {
  throw new Error("Integration tests only run against the dedicated auth_user_api_test database");
}
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) {
  throw new Error("Integration tests only run against a local PostgreSQL instance");
}
process.env.DATABASE_URL = databaseUrl.toString();
process.env.NODE_ENV = "test";
