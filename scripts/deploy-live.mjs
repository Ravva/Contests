import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

const repository = "Ravva/Contests";
const prodHost = "https://contests.ravva.su";
const validId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,35}$/;
const validCommit = /^[0-9a-f]{40}$/;
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const insist = (condition, message) => { if (!condition) throw new Error(message); };

export function appwriteApi({ endpoint, projectId, key, fetcher = fetch }) {
  const url = new URL(endpoint);
  insist(url.protocol === "https:" && /^\/v1\/?$/.test(url.pathname)
    && !url.search && !url.hash && !url.username && !url.password, "Expected Appwrite HTTPS /v1 endpoint.");
  insist(validId.test(projectId) && key, "Missing deployment project or key.");
  return async (path, method = "GET", data) => {
    const response = await fetcher(url.origin + "/v1" + path, {
      method, redirect: "error", signal: AbortSignal.timeout(20_000),
      headers: { "X-Appwrite-Project": projectId, "X-Appwrite-Key": key, "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    insist(response.ok, "Appwrite " + method + " request failed (HTTP " + response.status + ").");
    return response.json();
  };
}

export async function assertMain(sha, fetcher = fetch, token) {
  const response = await fetcher("https://api.github.com/repos/" + repository + "/git/ref/heads/main", {
    signal: AbortSignal.timeout(15_000), redirect: "error",
    headers: {
      "Accept": "application/vnd.github+json",
      ...(token ? { "Authorization": "Bearer " + token } : {}),
    },
  });
  insist(response.ok, "Could not verify GitHub main (HTTP " + response.status + ").");
  const current = await response.json();
  insist(current.object?.sha === sha, "This commit is no longer the tip of main; not publishing.");
}

export async function verifyPublic({ sha, origin = prodHost, fetcher = fetch }) {
  async function get(path, status) {
    const response = await fetcher(origin + path, {
      headers: { "Cache-Control": "no-cache" }, redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    insist(response.status === status, path + " returned " + response.status + " instead of " + status + ".");
    return response;
  }
  const main = await get("/", 200);
  insist(main.headers.get("x-contests-revision") === sha, "The expected commit is not being served.");
  insist(/\bno-store\b/i.test(main.headers.get("cache-control") || ""), "Live catalog HTML must not be cached.");
  const home = await main.text();
  insist(/<article\b[^>]*\bdata-contest-id="/.test(home) && /name="contests-source" content="live"/.test(home)
    && !/name="robots"[^>]*noindex/i.test(home), "Live indexable catalog HTML not found.");
  const path = home.match(/href="(\/contests\/[A-Za-z0-9_.-]+\/)"/)?.[1];
  insist(path, "Catalog HTML has no crawlable detail link.");
  const detail = await get(path, 200);
  const html = await detail.text();
  insist(/data-detail-id="/.test(html)
    && html.includes('rel="canonical" href="' + origin + path + '"')
    && detail.headers.get("x-contests-revision") === sha, "Live detail page or canonical URL failed verification.");
  const robots = await get("/robots.txt", 200);
  insist((await robots.text()).includes(origin + "/sitemap-index.xml"), "Robots does not advertise the site sitemap.");
  const index = await get("/sitemap-index.xml", 200);
  insist((await index.text()).includes(origin + "/sitemap-0.xml"), "Sitemap index has no live sitemap.");
  const sitemap = await get("/sitemap-0.xml", 200);
  insist((await sitemap.text()).includes(origin + path), "Live detail URL missing from sitemap.");
  await get("/contests/release-missing-" + randomUUID() + "/", 404);
}

export async function release({
  api, siteId, sha, activate = false, checkMain, verify, wait = pause, maxPolls = 120,
  report = console.log,
}) {
  insist(validId.test(siteId) && validCommit.test(sha), "Invalid site ID or commit SHA.");
  const path = "/sites/" + siteId;
  await checkMain(sha);
  let site = await api(path);
  insist(site.enabled && site.framework === "astro" && site.adapter === "ssr"
    && site.providerBranch === "main" && site.providerDeployments === false
    && String(site.providerRepositoryId) === "1493589110",
  "Expected the Contests SSR site connected to main with native deploy-on-push off.");
  const previous = site.deploymentId;
  insist(!activate || validId.test(previous || ""), "No known-good deployment is available for rollback.");
  const candidate = await api(path + "/deployments/vcs", "POST", { type: "commit", reference: sha, activate: false });
  const id = candidate.$id;
  insist(validId.test(id || "") && id !== previous, "Appwrite returned an invalid candidate ID.");
  report("Appwrite candidate " + id + " for " + sha + " (not activated).");
  const deploymentPath = path + "/deployments/" + id;
  let ready = false;
  for (let i = 0; i < maxPolls; i++) {
    const deployment = await api(deploymentPath);
    insist(!["failed", "canceled", "cancelled"].includes(deployment.status), "Appwrite build did not complete; see candidate logs.");
    if (deployment.status === "ready") {
      insist(deployment.providerCommitHash === sha, "Appwrite built a different commit.");
      ready = true;
      break;
    }
    await wait(5_000);
  }
  insist(ready, "Appwrite did not finish in time; candidate not activated.");
  site = await api(path);
  insist(site.deploymentId === previous, "Active deployment changed while building; nothing was switched.");
  if (!activate) return { id, activated: false };
  await checkMain(sha);
  insist((await api(path)).deploymentId === previous, "Active deployment changed before activation; nothing was switched.");
  try {
    await api(path + "/deployment", "PATCH", { deploymentId: id });
    for (let i = 0; i < 10; i++) {
      try {
        await verify(sha);
        insist((await api(path)).deploymentId === id, "Expected deployment is no longer active.");
        return { id, activated: true };
      } catch {
        if (i < 9) await wait(3_000);
      }
    }
    throw new Error("Public verification did not pass.");
  } catch {
    const active = (await api(path)).deploymentId;
    if (active === id) {
      await api(path + "/deployment", "PATCH", { deploymentId: previous });
      insist((await api(path)).deploymentId === previous, "Public verification failed; rollback could not be verified.");
      throw new Error("Public verification failed; previous Appwrite deployment restored.");
    }
    throw new Error("Activation did not pass verification; another active deployment was left untouched.");
  }
}

async function main() {
  insist(process.env.GITHUB_REPOSITORY === repository && process.env.GITHUB_REF === "refs/heads/main",
    "Deployment is restricted to this repository's main branch.");
  const mode = process.env.CONTESTS_DEPLOY_MODE;
  insist(mode === "stage" || mode === "activate", "Specify stage or activate.");
  const result = await release({
    api: appwriteApi({
      endpoint: process.env.APPWRITE_ENDPOINT,
      projectId: process.env.APPWRITE_PROJECT_ID,
      key: process.env.CONTESTS_DEPLOY_KEY,
    }),
    siteId: process.env.CONTESTS_SITE_ID,
    sha: process.env.GITHUB_SHA,
    activate: mode === "activate",
    checkMain: sha => assertMain(sha, fetch, process.env.GITHUB_TOKEN),
    verify: sha => verifyPublic({ sha }),
  });
  console.log(result.activated ? "Production verified at " + prodHost + "." : "Candidate ready; production unchanged.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "Contests deployment failed.");
    process.exitCode = 1;
  });
}
