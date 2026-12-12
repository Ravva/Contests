import assert from "node:assert/strict";
import test from "node:test";
import { compareRun, publish } from "./release.mjs";

const older = { runId: "prev", completedAt: "2026-01-02T00:00:00Z" };
const newer = { runId: "new", completedAt: "2026-01-03T00:00:00Z" };

test("only newer successful source runs can replace published ones", () => {
  assert.equal(compareRun(newer, older), "new");
  assert.equal(compareRun(older, older), "duplicate");
  assert.throws(() => compareRun(older, newer), /newer/);
  assert.throws(() => compareRun({ ...newer, runId: older.runId }, older), /already belongs/);
  assert.throws(() => compareRun({ ...newer, completedAt: "yesterday" }, older), /timestamp/);
});

function mock({ old = "old", status = "ready", rival = false, failCheck = false, failSmoke = false } = {}) {
  let active = old, readCount = 0;
  const events = [];
  const api = async (path, opts = {}) => {
    if (path === "/sites/catalog") {
      readCount++;
      if (rival && readCount === 2) active = "rival";
      return { enabled: true, adapter: "static", fallbackFile: "404.html", deploymentId: active };
    }
    if (path === "/sites/catalog/deployments" && opts.method === "POST") {
      assert.equal(opts.form.get("activate"), "false");
      assert.equal(opts.form.get("outputDirectory"), ".");
      assert.ok(opts.form.get("code") instanceof Blob);
      events.push("upload inactive");
      return { $id: "candidate" };
    }
    if (path === "/sites/catalog/deployments/candidate") {
      events.push("poll");
      return { status };
    }
    if (path === "/sites/catalog/deployments/candidate/download?type=output") {
      assert.equal(opts.binary, true);
      events.push("download");
      return Buffer.from("artifact");
    }
    if (path === "/sites/catalog/deployment" && opts.method === "PATCH") {
      active = opts.json.deploymentId;
      events.push("activate " + active);
      return { deploymentId: active };
    }
    assert.fail("Unexpected API call: " + path);
  };
  return {
    events, active: () => active, options: {
      api, siteId: "catalog", bytes: Buffer.from("local"),
      onDownload: (value) => {
        events.push("verify");
        assert.equal(value.toString(), "artifact");
        if (failCheck) throw new Error("Checksum mismatch");
      },
      smoke: () => {
        events.push("live smoke");
        if (failSmoke) throw new Error("Unexpected public page");
      },
      pause: async () => {},
      attempts: 2,
    },
  };
}

test("stages, waits, verifies output and activates only afterwards", async () => {
  const x = mock();
  assert.deepEqual(await publish(x.options), { deploymentId: "candidate", previous: "old" });
  assert.deepEqual(x.events, ["upload inactive", "poll", "download", "verify", "activate candidate", "live smoke"]);
});

test("bad or corrupt builds never replace the earlier version", async () => {
  for (const [options, error] of [[{ status: "failed" }, /did not complete/], [{ status: "waiting" }, /not ready/], [{ failCheck: true }, /Checksum/]]) {
    const x = mock(options);
    await assert.rejects(() => publish(x.options), error);
    assert.ok(!x.events.includes("activate candidate"));
    assert.equal(x.active(), "old");
  }
});

test("does not clobber an independently activated version", async () => {
  const x = mock({ rival: true });
  await assert.rejects(() => publish(x.options), /Another deployment/);
  assert.equal(x.active(), "rival");
});

test("restores and verifies the previous deployment if live smoke fails", async () => {
  const x = mock({ failSmoke: true });
  await assert.rejects(() => publish(x.options), /previous deployment restored/);
  assert.equal(x.active(), "old");
  assert.equal(x.events.at(-1), "activate old");
});
