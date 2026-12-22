// Creates the tables on first boot only.
import fs from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const client = new pg.Client({ connectionString: url });
await client.connect();
const { rows } = await client.query("SELECT to_regclass('public.jobs') AS t");
if (!rows[0].t) {
  await client.query(fs.readFileSync("database/postgres-schema.sql", "utf8"));
  console.log("Database schema created");
}
await client.end();
