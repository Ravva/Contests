import test from "node:test";
import assert from "node:assert/strict";
import { release, verifyPublic, appwriteApi } from "./deploy-live.mjs";

const sha = "a".repeat(40);
const siteId = "contest-on-test";
const old = "old-deployment";
const next = "new-deployment";
const root = "/sites/" + siteId;
const noWait = async () => {};
const noop = async () => {};

function plan({ wrongCommit = false, changeWhileBuilding = false, buildStatus = "ready" } = {}) {
  const calls = [];
  let active = old;
  const api = async (path, method = "GET", data) => {
    calls.push({ path, method, data });
    if (path === root && method === "GET") return {
      enabled: true, framework: "astro", adapter: "ssr", providerBranch: "main",
      providerDeployments: false, providerRepositoryId: "1493589110", deploymentId: active,
    };
    if (path === root + "/deployments/vcs" && method === "POST") {
      assert.deepEqual(data, { type: "commit", reference: sha, activate: false });
      return { $id: next };
    }
    if (path === root + "/deployments/" + next && method === "GET") {
      if (changeWhileBuilding) active = "independent-deploy";
      return { status: buildStatus, providerCommitHash: wrongCommit ? "b".repeat(40) : sha };
    }
    if (path === root + "/deployment" && method === "PATCH") {
      active = data.deploymentId;
      return {};
    }
    assert.fail("Unexpected API call: " + method + " " + path);
  };
  return {
    api, calls, active: () => active, plan: { api, siteId, sha, checkMain: noop, verify: noop, wait: noWait, report: noop },
  };
}

test("stage queues an exact commit and does not activate", async () => {
  const mock = plan();
  assert.deepEqual(await release(mock.plan), { id: next, activated: false });
  assert.equal(mock.active(), old);
  assert.equal(mock.calls.some(call => call.method === "PATCH"), false);
});

test("successful publish verifies the exact tip before build and before switching", async () => {
  const mock = plan();
  let checks = 0;
  let smoke = false;
  await release({
    ...mock.plan, activate: true,
    checkMain: async commit => { assert.equal(commit, sha); checks++; },
    verify: async commit => { assert.equal(commit, sha); assert.equal(mock.active(), next); smoke = true; },
  });
  assert.equal(mock.active(), next);
  assert.equal(checks, 2);
  assert.equal(smoke, true);
});

test("a failed, wrong, or competing candidate never replaces a running site", async () => {
  for (const [options, error] of [
    [{ buildStatus: "failed" }, /build did not complete/],
    [{ wrongCommit: true }, /different commit/],
    [{ changeWhileBuilding: true }, /changed while building/],
  ]) {
    const mock = plan(options);
    await assert.rejects(release({ ...mock.plan, activate: true }), error);
    assert.equal(mock.calls.some(call => call.method === "PATCH"), false);
  }
});

test("an older workflow is rejected before activating", async () => {
  const mock = plan();
  let checks = 0;
  await assert.rejects(release({
    ...mock.plan, activate: true, checkMain: async () => { if (++checks > 1) throw new Error("old revision"); },
  }), /old revision/);
  assert.equal(mock.active(), old);
});

test("failed public verification restores the previous known deployment", async () => {
  const mock = plan();
  await assert.rejects(release({ ...mock.plan, activate: true, verify: async () => { throw new Error("404"); } }),
    /previous Appwrite deployment restored/);
  assert.deepEqual(mock.calls.filter(c => c.method === "PATCH").map(c => c.data.deploymentId), [next, old]);
  assert.equal(mock.active(), old);
});

test("HTTP smoke needs live HTML, the specific Git revision, detail, SEO and a true 404", async () => {
  const origin = "https://contests.ravva.su";
  const detail = "/contests/example/";
  function fetcher({ revision = sha, noindex = false, missing = 404 } = {}) {
    return async (url, opts) => {
      assert.equal(opts.redirect, "error");
      const route = new URL(url).pathname;
      const headers = { "cache-control": "no-store", "x-contests-revision": revision };
      if (route === "/") return new Response('<meta name="contests-source" content="live">' +
        (noindex ? '<meta name="robots" content="noindex">' : "") +
        '<article data-contest-id="example"><a href="' + detail + '"></a></article>', { headers });
      if (route === detail) return new Response('<link rel="canonical" href="' + origin + detail +
        '"><div data-detail-id="example">', { headers });
      if (route === "/robots.txt") return new Response("Sitemap: " + origin + "/sitemap-index.xml", { headers });
      if (route === "/sitemap-index.xml") return new Response("<loc>" + origin + "/sitemap-0.xml</loc>", { headers });
      if (route === "/sitemap-0.xml") return new Response("<loc>" + origin + detail + "</loc>", { headers });
      assert.match(route, /^\/contests\/release-missing-/);
      return new Response("missing", { status: missing });
    };
  }
  await verifyPublic({ sha, origin, fetcher: fetcher() });
  await assert.rejects(verifyPublic({ sha, origin, fetcher: fetcher({ revision: "wrong" }) }), /expected commit/);
  await assert.rejects(verifyPublic({ sha, origin, fetcher: fetcher({ noindex: true }) }), /indexable catalog/);
  await assert.rejects(verifyPublic({ sha, origin, fetcher: fetcher({ missing: 200 }) }), /instead of 404/);
});

test("Appwrite errors do not echo responses, redirect, or allow non-HTTPS endpoints", async () => {
  assert.throws(() => appwriteApi({ endpoint: "http://example.test/v1", projectId: "p", key: "secret" }), /HTTPS/);
  const api = appwriteApi({
    endpoint: "https://example.test/v1", projectId: "p", key: "secret",
    fetcher: async (_, opts) => {
      assert.equal(opts.redirect, "error");
      return new Response("response data that must not leak", { status: 401 });
    },
  });
  await assert.rejects(api("/sites/site"), { message: "Appwrite GET request failed (HTTP 401)." });
});
