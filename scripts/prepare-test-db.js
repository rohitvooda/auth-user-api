import "dotenv/config";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { fileURLToPath } from "node:url";
import path from "node:path";

const { Client } = pg;
const source = new URL(process.env.DATABASE_URL);
const sourceName = decodeURIComponent(source.pathname.slice(1));
const testName = "auth_user_api_test";
if (sourceName !== "auth_user_db" || !["localhost", "127.0.0.1", "::1"].includes(source.hostname)
  || process.env.NODE_ENV === "production") {
  throw new Error("Tests may only provision a local auth_user_api_test database from the local auth_user_db development URL");
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [testName]);
if (existing.rowCount === 0) {
  await client.query(`CREATE DATABASE "${testName}"`);
}
await client.end();

const testUrl = new URL(process.env.DATABASE_URL);
testUrl.pathname = `/${testName}`;
const env = { ...process.env, DATABASE_URL: testUrl.toString(), NODE_ENV: "test" };
const prismaCli = path.resolve("node_modules/prisma/build/index.js");
const result = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  env,
  stdio: "inherit",
});
if (result.status !== 0) process.exit(result.status || 1);
console.log("Isolated auth_user_api_test database is migrated.");
