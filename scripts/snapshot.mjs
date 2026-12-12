// Run from the repository root. Read-only REST client, no dependency install or broad service key.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { asId, check, columns, counts, makeSnapshot } from "./catalog.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "web/.data/catalog.json");
const pageSize = 25;

export async function configuration() {
  let local = {};
  try {
    local = parseEnv(await readFile(resolve(root, ".env.local"), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return {
    endpoint: process.env.APPWRITE_ENDPOINT ?? local.APPWRITE_ENDPOINT,
    project: process.env.APPWRITE_PROJECT_ID ?? local.APPWRITE_PROJECT_ID,
    database: process.env.APPWRITE_DATABASE_ID ?? local.APPWRITE_DATABASE_ID,
    // These five source tables allow anonymous reads. Never reuse the agent's general key.
    key: process.env.CONTESTS_READ_KEY,
  };
}

export function restReader({ endpoint, project, database, key }, fetcher = fetch) {
  let url;
  try { url = new URL(endpoint); } catch { throw new Error("Missing or invalid Appwrite URL"); }
  check(url.protocol === "https:" && !url.search && !url.hash && !url.username && !url.password
    && /^\/v1\/?$/.test(url.pathname), "Expected an https Appwrite /v1 endpoint");
  const base = url.origin + "/v1/tablesdb/" + asId(database) + "/tables/";
  const headers = { "X-Appwrite-Project": asId(project), Accept: "application/json" };
  if (key) headers["X-Appwrite-Key"] = key;
  return async (table, fields, cursor) => {
    check(Object.hasOwn(columns, table), "Unknown source table");
    const params = new URLSearchParams();
    for (const q of [
      { method: "select", values: fields },
      { method: "orderAsc", attribute: "$id" },
      { method: "limit", values: [pageSize] },
      ...(cursor ? [{ method: "cursorAfter", values: [asId(cursor)] }] : []),
    ]) params.append("queries[]", JSON.stringify(q));
    const response = await fetcher(base + table + "/rows?" + params, {
      method: "GET", headers, redirect: "error", signal: AbortSignal.timeout(20_000),
    });
    check(response.ok, "Read failed for " + table + " (HTTP " + response.status + ")");
    return response.json();
  };
}

export async function readAll(readPage, table, fields) {
  const rows = [];
  const seen = new Set();
  let total;
  let cursor;
  do {
    const page = await readPage(table, ["$id", "$updatedAt", ...fields], cursor);
    check(Array.isArray(page.rows) && Number.isSafeInteger(page.total) && page.total >= 0,
      "Bad list response: " + table);
    total ??= page.total;
    check(page.total === total, "Row count changed while reading " + table);
    check(page.rows.length <= pageSize && rows.length + page.rows.length <= total,
      "Unexpected page size in " + table);
    check(page.rows.length > 0 || total === 0, "Incomplete pagination for " + table);
    for (const row of page.rows) {
      const id = asId(row.$id);
      check(!seen.has(id), "Duplicate cursor or row in " + table);
      check(typeof row.$updatedAt === "string" && Number.isFinite(Date.parse(row.$updatedAt)),
        "Missing revision in " + table);
      seen.add(id);
      rows.push(row);
      cursor = id;
    }
  } while (rows.length < total);
  return rows;
}

export async function readTables(readPage) {
  const tables = Object.keys(columns);
  const dataset = {};
  for (const table of tables) dataset[table] = await readAll(readPage, table, columns[table]);
  // The writer must still trigger us *after* completing all writes. This is a consistency
  // check, not a transaction: re-read only revisions to detect concurrent updates.
  for (const table of tables) {
    const revisions = await readAll(readPage, table, []);
    check(revisions.length === dataset[table].length &&
      revisions.every((row, i) => row.$id === dataset[table][i].$id &&
        row.$updatedAt === dataset[table][i].$updatedAt),
    "Data changed during snapshot: " + table);
  }
  return dataset;
}

async function previous(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

export function compareSnapshots(current, next) {
  if (!current) return "new";
  check(current.schemaVersion === 1 && Array.isArray(current.contests), "Invalid previous snapshot");
  if (current.runId === next.runId) {
    check(JSON.stringify(current) === JSON.stringify(next), "Run ID reused for different content");
    return "same";
  }
  check(Date.parse(current.generatedAt) < Date.parse(next.generatedAt), "Out-of-order run");
  const before = counts(current);
  const after = counts(next);
  for (const key of Object.keys(before)) {
    check(after[key] >= 0.75 * before[key], "Unexpected loss of more than 25%: " + key);
  }
  return "new";
}

export async function saveSnapshot(snapshot, path = output) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID() + ".tmp";
  const lock = path + ".lock";
  // A stale local lock is intentionally not stolen by a later build.
  await writeFile(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  try {
    const state = compareSnapshots(await previous(path), snapshot);
    if (state === "same") return "unchanged";
    await writeFile(temp, JSON.stringify(snapshot) + "\n", { flag: "wx", mode: 0o600 });
    await rename(temp, path);
    return "updated";
  } finally {
    await rm(temp, { force: true });
    await rm(lock, { force: true });
  }
}

export async function generate({ runId, completedAt, readPage, path = output }) {
  check(Date.parse(completedAt) <= Date.now() + 300_000, "Invalid or future completion time");
  const snapshot = makeSnapshot(await readTables(readPage), runId, completedAt);
  const status = await saveSnapshot(snapshot, path);
  return { status, ...counts(snapshot), generatedAt: snapshot.generatedAt };
}

async function main() {
  const { values } = parseArgs({
    options: {
      "manual": { type: "boolean" },
      "run-id": { type: "string" },
      "completed-at": { type: "string" },
    },
  });
  const manual = !!values.manual;
  check(manual
    ? !values["run-id"] && !values["completed-at"]
    : !!values["run-id"] && !!values["completed-at"],
    "Use --manual or --run-id <id> --completed-at <ISO UTC>");
  const runId = manual ? "manual-" + randomUUID() : values["run-id"];
  const completedAt = manual ? new Date().toISOString() : values["completed-at"];
  console.log(JSON.stringify(await generate({
    runId, completedAt, readPage: restReader(await configuration()),
  })));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Don't print raw server messages, credentials, source rows or argument values.
    const reason = error instanceof SyntaxError ? "Invalid JSON" :
      error.code ?? (error.constructor === Error ? error.message : "Snapshot failed");
    console.error("Contests: " + reason);
    process.exitCode = 1;
  });
}
