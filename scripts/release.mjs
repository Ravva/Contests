import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile, rename, readdir, stat, rmdir } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = join(root, "web");
const stateDir = join(root, ".release");
const archiveLimit = 4_900_000;
const maxBuffer = 32 * 1024 * 1024;
const routeId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/;
const time = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s) && Number.isFinite(Date.parse(s));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const quiet = (message) => { throw new Error(message); };
const checkedId = (id, field) => routeId.test(id || "") ? id : quiet(field + " is missing or invalid.");
const safeURL = (value, versioned = false) => {
  let u;
  try { u = new URL(value); } catch { quiet("Invalid " + (versioned ? "Appwrite endpoint" : "canonical site origin") + "."); }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash ||
      (versioned ? !["/v1", "/v1/"].includes(u.pathname) : u.pathname !== "/")) {
    quiet("Expected HTTPS " + (versioned ? "Appwrite endpoint ending in /v1." : "canonical site origin only."));
  }
  return versioned ? u.origin + "/v1" : u.origin;
};
const keptEnv = () => Object.fromEntries(Object.entries(process.env)
  .filter(([k]) => /^(path|systemroot|windir|temp|tmp|home|userprofile|localappdata|appdata|lang|comspec|pathext)$/i.test(k)));

export function compareRun(run, last) {
  if (!time(run.completedAt)) quiet("Use --completed-at with the UTC timestamp of the successful run.");
  checkedId(run.runId, "run ID");
  if (Date.parse(run.completedAt) > Date.now() + 300_000) quiet("Run completion is in the future.");
  if (!last) return "new";
  if (!time(last.completedAt) || !routeId.test(last.runId || "")) quiet("Corrupt release state; inspect before publishing.");
  if (Date.parse(run.completedAt) === Date.parse(last.completedAt) && run.runId === last.runId) return "duplicate";
  if (Date.parse(run.completedAt) <= Date.parse(last.completedAt)) quiet("The active release is newer or from a different run at the same time.");
  if (run.runId === last.runId) quiet("This run ID already belongs to a different source timestamp.");
  return "new";
}

function command(program, args, opts = {}) {
  const result = spawnSync(program, args, { cwd: root, env: keptEnv(), maxBuffer, windowsHide: true, ...opts });
  if (result.error || result.status !== 0) quiet(program === process.execPath ? "Snapshot or Astro build failed; active site unchanged." : "Could not package or inspect release archive.");
  return result.stdout;
}

async function envFromDotfile() {
  const text = await readFile(join(root, ".env.local"), "utf8").catch(e => e.code === "ENOENT" ? "" : Promise.reject(e));
  // Deliberately keep only public endpoint/project from the cron config, never its writer key.
  const entries = [...text.matchAll(/^\s*(APPWRITE_ENDPOINT|APPWRITE_PROJECT_ID)\s*=\s*([^\r\n]+)\s*$/gm)];
  return Object.fromEntries(entries.map(([, k, v]) => [k, v.trim().replace(/^(['"])(.*)\1$/, "$2")]));
}

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return fallback; throw e; }
}

export function client(endpoint, projectId, key) {
  const base = safeURL(endpoint, true);
  projectId = checkedId(projectId, "Appwrite project ID");
  if (!key || /[\r\n]/.test(key)) quiet("Set a dedicated CONTESTS_DEPLOY_KEY (sites.read, sites.write).");
  return async (path, { method = "GET", json, form, binary = false } = {}) => {
    const headers = { "X-Appwrite-Project": projectId, "X-Appwrite-Key": key };
    if (json !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(base + path, { method, headers, body: form ?? (json === undefined ? undefined : JSON.stringify(json)), redirect: "error", signal: AbortSignal.timeout(45_000) });
    if (!res.ok) {
      let type = "";
      try { type = (await res.json()).type; } catch {}
      quiet("Appwrite " + method + " returned HTTP " + res.status + (/^[a-z0-9_]{2,80}$/.test(type ?? "") ? " (" + type + ")" : "") + ".");
    }
    if (binary) {
      const expected = Number(res.headers.get("content-length") || 0);
      if (expected > maxBuffer) quiet("Oversized Appwrite deployment output.");
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length > maxBuffer) quiet("Oversized Appwrite deployment output.");
      return bytes;
    }
    return res.json();
  };
}

async function relativeFiles(dir, out = [], basis = dir) {
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, f.name);
    if (f.isDirectory()) await relativeFiles(path, out, basis);
    else if (!f.isFile()) quiet("Static artifact contains a non-file.");
    else out.push(relative(basis, path).split(sep).join("/"));
  }
  return out.sort();
}

async function verifyDist(dir, origin, runId) {
  const files = await relativeFiles(dir);
  const details = files.filter(p => /^contests\/[a-zA-Z0-9_.-]+\/index\.html$/.test(p));
  if (!details.length || !files.includes("index.html") || !files.includes("404.html") ||
      !files.includes("robots.txt") || !files.some(x => /^sitemap(?:-index)?\.xml$/.test(x)) ||
      files.some(x => /(^|\/)\.(?!well-known\/)|\.(?:map|gz|ts|tsx|mjs)$|(^|\/)package(?:-lock)?\.json$/i.test(x))) {
    quiet("Static output is incomplete or contains files that must not be published.");
  }
  const asserted = ["index.html", details[0]];
  if (files.includes("sources/index.html")) asserted.push("sources/index.html");
  const expected = new Map();
  for (const entry of asserted) {
    const bytes = await readFile(join(dir, entry));
    const html = bytes.toString("utf8");
    const marker = html.match(/<meta[^>]*name=["']contests-run-id["'][^>]*>/i)?.[0];
    const canonical = html.match(/<link[^>]*rel=["']canonical["'][^>]*>/i)?.[0];
    const pageURL = origin + "/" + entry.replace(/index\.html$/, "");
    if (canonical?.match(/\bhref=["']([^"']+)["']/i)?.[1] !== pageURL ||
        marker?.match(/\bcontent=["']([^"']+)["']/i)?.[1] !== runId ||
        /<meta[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) quiet("Release HTML is missing its canonical origin or run ID, or is marked non-indexable.");
    expected.set(entry, sha(bytes));
  }
  return expected;
}

function verifyArchive(archive, expected) {
  const listed = command("tar", ["-tzf", archive], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  for (const [file, hash] of expected) {
    const matches = listed.filter(x => x.replace(/^\.\//, "") === file);
    if (matches.length !== 1 || sha(command("tar", ["-xOzf", archive, matches[0]])) !== hash) {
      quiet("Deployment output does not match the reviewed release (HTML checksum).");
    }
  }
}

async function publicSmoke(origin, runId, expected) {
  for (const p of expected.keys()) {
    const url = new URL("/" + p.replace(/index\.html$/, ""), origin);
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "follow", cache: "no-store" });
    const html = await res.text();
    const meta = html.match(/<meta[^>]*name=["']contests-run-id["'][^>]*>/i)?.[0];
    if (!res.ok || new URL(res.url).origin !== origin ||
        meta?.match(/\bcontent=["']([^"']+)["']/i)?.[1] !== runId) quiet("New deployment not yet visible on its canonical URL.");
  }
  const miss = await fetch(origin + "/__contests_missing_" + randomUUID() + "/", { signal: AbortSignal.timeout(15_000), redirect: "manual" });
  if (miss.status !== 404) quiet("Unknown contest paths must return HTTP 404.");
}

export async function publish({ api, siteId, archive, bytes, expected, onDownload, smoke, pause = sleep, attempts = 72 }) {
  const path = "/sites/" + checkedId(siteId, "site ID");
  const site = await api(path);
  if (!site.enabled || site.adapter !== "static" || (site.fallbackFile && site.fallbackFile !== "404.html")) {
    quiet("Site must be enabled and static, with no SPA fallback.");
  }
  const previous = site.deploymentId || "";
  const form = new FormData();
  form.set("code", new Blob([bytes], { type: "application/gzip" }), "release.tar.gz");
  form.set("activate", "false");
  form.set("outputDirectory", ".");
  // The Site must be configured for a prebuilt static bundle, not npm scripts.
  form.set("installCommand", "");
  form.set("buildCommand", "");
  const created = await api(path + "/deployments", { method: "POST", form });
  const deploymentId = checkedId(created.$id, "new deployment ID");
  const deployment = path + "/deployments/" + deploymentId;
  let ready = false;
  for (let i = 0; i < attempts; i++) {
    const current = await api(deployment);
    if (current.status === "ready") { ready = true; break; }
    if (["failed", "canceled", "cancelled"].includes(current.status)) quiet("Appwrite build did not complete; previous deployment unchanged.");
    await pause(5_000);
  }
  if (!ready) quiet("Appwrite build not ready in time; previous deployment unchanged.");
  const output = await api(deployment + "/download?type=output", { binary: true });
  await onDownload(output, archive, expected);
  if (((await api(path)).deploymentId || "") !== previous) quiet("Another deployment became active. Refusing to replace it.");
  await api(path + "/deployment", { method: "PATCH", json: { deploymentId } });
  try {
    let last;
    for (let i = 0; i < 10; i++) {
      try { await smoke(); return { deploymentId, previous }; } catch (e) { last = e; }
      await pause(3_000);
    }
    throw last;
  } catch {
    const current = await api(path);
    if (previous && current.deploymentId === deploymentId) {
      await api(path + "/deployment", { method: "PATCH", json: { deploymentId: previous } });
      if ((await api(path)).deploymentId !== previous) quiet("Public smoke failed; rollback could not be verified.");
      quiet("Public smoke failed; previous deployment restored.");
    }
    quiet("Public smoke failed; inspect the active deployment. No earlier deployment was available for rollback, or the site changed independently.");
  }
}

function parseArgs(args) {
  const out = {};
  for (let i = 0; i < args.length; i++) {
    const k = args[i];
    if (["--publish", "--manual"].includes(k) && !out[k]) out[k] = true;
    else if (["--run-id", "--completed-at"].includes(k) && args[i + 1] && !out[k]) out[k] = args[++i];
    else quiet("Usage: node scripts/release.mjs (--run-id ID --completed-at ISO-UTC | --manual) [--publish]");
  }
  if (out["--manual"] && (out["--completed-at"] || out["--run-id"])) quiet("--manual cannot be combined with a cron run ID/time.");
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const deploy = args["--publish"];
  const manual = args["--manual"];
  const run = manual
    ? { runId: "manual-" + randomUUID(), completedAt: new Date().toISOString() }
    : { runId: args["--run-id"], completedAt: args["--completed-at"] };
  const config = await readJson(join(root, "release.local.json"), {});
  const origin = safeURL(process.env.PUBLIC_SITE_URL ?? config.origin);
  const formConfig = await envFromDotfile();
  const api = deploy ? client(process.env.APPWRITE_ENDPOINT ?? formConfig.APPWRITE_ENDPOINT,
    process.env.APPWRITE_PROJECT_ID ?? formConfig.APPWRITE_PROJECT_ID, process.env.CONTESTS_DEPLOY_KEY) : null;
  const siteId = deploy ? checkedId(process.env.CONTESTS_SITE_ID ?? config.siteId, "site ID") : null;
  await mkdir(stateDir, { recursive: true });
  const lock = join(stateDir, "lock");
  try { await mkdir(lock); } catch (e) { if (e.code === "EEXIST") quiet("Another release is running, or a stale lock needs manual review."); throw e; }
  try {
    const stateFile = join(stateDir, "state.json");
    if (compareRun(run, deploy ? await readJson(stateFile, null) : null) === "duplicate") {
      console.log("This run is already published.");
      return;
    }
    const snapshotArgs = manual
      ? [join(root, "scripts", "snapshot.mjs"), "--manual"]
      : [join(root, "scripts", "snapshot.mjs"), "--run-id", run.runId, "--completed-at", run.completedAt];
    command(process.execPath, snapshotArgs, { env: {
      ...keptEnv(),
      ...(process.env.APPWRITE_ENDPOINT && { APPWRITE_ENDPOINT: process.env.APPWRITE_ENDPOINT }),
      ...(process.env.APPWRITE_PROJECT_ID && { APPWRITE_PROJECT_ID: process.env.APPWRITE_PROJECT_ID }),
      ...(process.env.APPWRITE_DATABASE_ID && { APPWRITE_DATABASE_ID: process.env.APPWRITE_DATABASE_ID }),
      ...(process.env.CONTESTS_READ_KEY && { CONTESTS_READ_KEY: process.env.CONTESTS_READ_KEY }),
    }, stdio: "inherit" });
    const snapshot = await readJson(join(web, ".data", "catalog.json"));
    const snapshotRun = checkedId(snapshot?.runId, "public snapshot run ID");
    if (!manual && snapshotRun !== run.runId) quiet("The public snapshot does not match the requested run.");
    const astroPkg = join(web, "node_modules", "astro", "package.json");
    const astro = await readJson(astroPkg, null);
    if (!astro) quiet("Install the locked frontend dependencies with npm --prefix web ci.");
    const bin = resolve(dirname(astroPkg), typeof astro.bin === "string" ? astro.bin : astro.bin.astro);
    command(process.execPath, [bin, "build"], { cwd: web, env: {
      ...keptEnv(), CONTESTS_MODE: "production", PUBLIC_SITE_URL: origin, ASTRO_TELEMETRY_DISABLED: "1",
    }, stdio: "inherit" });
    const dist = join(web, "dist");
    const expected = await verifyDist(dist, origin, snapshotRun);
    const archive = join(stateDir, "release-" + snapshotRun + ".tar.gz");
    command("tar", ["-czf", archive, "-C", dist, "."]);
    if ((await stat(archive)).size > archiveLimit) quiet("Release archive exceeds the safe single Appwrite upload limit.");
    verifyArchive(archive, expected);
    console.log("Local static bundle verified: " + relative(root, archive));
    if (!deploy) return;
    // Confirm canonical origin has a valid TLS connection without sending any credentials.
    await fetch(origin, { signal: AbortSignal.timeout(20_000), redirect: "manual" });
    const result = await publish({ api, siteId, archive, bytes: await readFile(archive), expected,
      onDownload: async (bytes) => {
        const out = join(stateDir, "output-" + snapshotRun + ".tar.gz");
        await writeFile(out, bytes);
        verifyArchive(out, expected);
      },
      smoke: () => publicSmoke(origin, snapshotRun, expected),
    });
    const pending = stateFile + "." + randomUUID();
    await writeFile(pending, JSON.stringify({ ...run, ...result }, null, 2), { flag: "wx" });
    await rename(pending, stateFile);
    console.log("Live release verified at " + origin + " (" + result.deploymentId + ").");
  } finally { await rmdir(lock); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "Release failed.");
    process.exitCode = 1;
  });
}
