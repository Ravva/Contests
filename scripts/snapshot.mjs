// Run from the repository root. Read-only REST client, no dependency install or broad service key.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { check, counts, makeSnapshot } from "./catalog.mjs";
import { readTables, restReader } from "../web/src/server/reader.mjs";
export { readAll, readTables, restReader } from "../web/src/server/reader.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "web/.data/catalog.json");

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
