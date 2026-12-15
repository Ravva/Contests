import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { columns } from "../src/server/catalog.mjs";

const origin = "https://catalog.example.test";
const revision = "1234567890abcdef1234567890abcdef12345678";
const row = ($id, fields) => ({ $id, $updatedAt: "2026-01-03T02:01:00Z", ...fields });
function fixture(id = "school", title = "Турнир конструкторов") {
  const child = { contest_id: { $id: id } };
  return {
    contests: [row(id, {
      title, organizer: "Кружок", tags: ["points"], rank: 1, universities: [{ $id: "uni" }],
      verification: "Проверено 03.01.2026: служебная проверка.", internal: "NOT_PUBLIC",
    })],
    universities: [row("uni", { name: "Учебный вуз", rules_url: "https://uni.example.test/" })],
    contest_stages: [row("stage", { ...child, application_deadline: "30.01.2027" })],
    resources: [row("doc", { ...child, name: "Условия", url: "https://doc.example.test/" })],
    sections: [row("track", { ...child, name: "Инженерия", target_grades: "5–8 классы" })],
  };
}

test("standalone live build serves current Appwrite rows, never demo, from one request-local view", async t => {
  // No database, snapshot file, or browser required. Build once; mutate the fake backend later.
  execFileSync(process.execPath, ["node_modules/astro/bin/astro.mjs", "build"], {
    stdio: "inherit", env: {
      ...process.env, CONTESTS_MODE: "live", PUBLIC_SITE_URL: origin, CONTESTS_REVISION: revision,
      ASTRO_TELEMETRY_DISABLED: "1",
    },
  });
  Object.assign(process.env, {
    CONTESTS_MODE: "demo", APPWRITE_VCS_COMMIT_HASH: "", CONTESTS_REVISION: "",
    APPWRITE_ENDPOINT: "", APPWRITE_PROJECT_ID: "", APPWRITE_DATABASE_ID: "catalog",
    APPWRITE_SITE_API_ENDPOINT: "https://appwrite.example.test/v1", APPWRITE_SITE_PROJECT_ID: "example",
    APPWRITE_API_KEY: "NOT_PUBLIC", CONTESTS_READ_KEY: "NOT_PUBLIC", APPWRITE_SITE_API_KEY: "NOT_PUBLIC",
    ASTRO_NODE_AUTOSTART: "disabled", HOST: "127.0.0.1", PORT: "0",
  });
  const loopback = globalThis.fetch;
  const reads = [];
  let data = fixture();
  let failure;
  let inFlight = 0, peak = 0;
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    const table = url.pathname.split("/").at(-2);
    assert.equal(url.origin + url.pathname, "https://appwrite.example.test/v1/tablesdb/catalog/tables/" + table + "/rows");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.deepEqual(options.headers, { "X-Appwrite-Project": "example", Accept: "application/json" });
    const fields = JSON.parse(url.searchParams.get("queries[]")).values;
    const revisions = fields.length === 2;
    assert.deepEqual(fields, ["$id", "$updatedAt", ...(revisions ? [] : columns[table])]);
    reads.push(table);
    if (failure === "slow") {
      peak = Math.max(peak, ++inFlight);
      await new Promise(resolve => setTimeout(resolve, 10));
      inFlight--;
    }
    if (table === "sections" && failure === "transient") {
      failure = undefined;
      return new Response("NOT_PUBLIC", { status: 500 });
    }
    if (table === "sections" && typeof failure === "number")
      return new Response("NOT_PUBLIC", { status: failure });
    if (failure === "unavailable") return new Response("NOT_PUBLIC", { status: 503 });
    if (failure instanceof Error) throw failure;
    const rows = revisions
      ? data[table].map(({ $id, $updatedAt }) => ({
          $id, $updatedAt: failure === "race" ? "2026-01-04T02:01:00Z" : $updatedAt,
        }))
      : data[table];
    return Response.json({ total: rows.length, rows });
  });
  const { startServer } = await import("../dist/server/entry.mjs");
  const { server } = startServer();
  t.after(() => server.stop());
  await once(server.server, "listening");
  const base = "http://127.0.0.1:" + server.server.address().port;
  async function get(path, status = 200) {
    const res = await loopback(base + path, {
      redirect: "error", headers: { "X-Appwrite-Key": "NOT_PUBLIC", Cookie: "secret=NOT_PUBLIC" },
    });
    const html = await res.text();
    assert.equal(res.status, status, path);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-contests-revision"), revision);
    assert.doesNotMatch(html, /NOT_PUBLIC|demo-bridge|Мост будущего|appwrite\.example\.test|служебная проверка|contests-snapshot-time/);
    if (status >= 400) {
      assert.match(res.headers.get("x-robots-tag"), /noindex/);
      assert.match(html, /name="robots" content="noindex/);
      assert.doesNotMatch(html, /rel="canonical"/);
    }
    if (status === 503) assert.equal(res.headers.get("retry-after"), "60");
    return html;
  }

  await t.test("HTML and metadata are crawler-visible before hydration", async () => {
    const home = await get("/?grade=8");
    assert.deepEqual(reads, [...Object.keys(columns), ...Object.keys(columns)]);
    assert.match(home, /<article [^>]*data-contest-id="school"/);
    assert.match(home, /name="contests-source" content="live"/);
    assert.match(home, /href="\/contests\/school\/">Турнир конструкторов<\/a>/);
    assert.match(home, /<p class="verification">Данные обновляются ежедневно\.<\/p>/);
    assert.doesNotMatch(home, /datetime="2026-01-03"|Последняя сверка по каталогу|Дата последней сверки/);
    assert.doesNotMatch(home, /noindex/);
    assert.ok(home.includes('rel="canonical" href="' + origin + '/"'));
    const detail = await get("/contests/school/");
    // Local component effects are present, but routes never load a transition controller.
    for (const html of [home,detail]) {
      assert.doesNotMatch(html, /@view-transition|content-ready|nav-ready|rel="expect"|sweep-glaze|glass-sweep|data-glass-motion="off"/);
    }
    assert.match(home, /data-glass-popup/);
    assert.match(detail, /class="detail-intro"/);
    assert.match(detail, /<h1>Турнир конструкторов<\/h1>/);
    assert.match(detail, /datetime="2027-01-30"/);
    assert.ok(detail.includes('rel="canonical" href="' + origin + '/contests/school/"'));
    assert.match(await get("/sources/"), /href="https:\/\/doc\.example\.test\/"/);
    assert.ok((await get("/robots.txt")).includes("Sitemap: " + origin + "/sitemap-index.xml"));
    assert.ok((await get("/sitemap-index.xml")).includes("<loc>" + origin + "/sitemap-0.xml</loc>"));
  });

  await t.test("a current attributed stage action drives both views without disclosing raw notices", async () => {
    data.contests[0].official_url = "https://event.example.test/";
    data.contest_stages[0].application_start_date = "13.12.2026";
    data.contest_stages[0].final_conference_date = "20.03.2027";
    data.resources.push(row("notice", {
      contest_id: { $id:"school" }, name:"Этапы", type:"stage_notice", url:"https://event.example.test/faq",
      description:JSON.stringify({v:1,baseline:"2027-01-30",date:"2027-02-14",
        label:"Загрузить проект",details:"Только для участников второго тура."}),
    }));
    const home = await get("/");
    assert.match(home, /Загрузить проект/);
    assert.match(home, /<time datetime="2027-02-14"/i);
    assert.doesNotMatch(home, /Только для участников|baseline|2027-01-30/);
    const detail = await get("/contests/school/");
    assert.match(detail, /Загрузить проект/);
    assert.match(detail, /Только для участников второго тура/);
    assert.match(detail, /datetime="2027-02-14"/);
    assert.match(detail, /datetime="2027-03-20"/);
    assert.doesNotMatch(detail, /Подача заявки до|Начало приёма|baseline|2027-01-30/);
    data.contest_stages[0].application_deadline = "10.02.2027";
    const updated = await get("/contests/school/");
    assert.match(updated, /Подача заявки до/);
    assert.match(updated, /datetime="2027-02-10"/);
    assert.doesNotMatch(updated, /Только для участников|Загрузить проект/);
    data = fixture();
  });

  await t.test("new and removed rows immediately affect routes and sitemap without a rebuild", async () => {
    data = fixture("next", "Новый турнир");
    const home = await get("/");
    assert.match(home, /data-contest-id="next"/);
    assert.doesNotMatch(home, /Турнир конструкторов/);
    assert.match(await get("/contests/next/"), /<h1>Новый турнир<\/h1>/);
    assert.match(await get("/sources/"), /Новый турнир/);
    const xml = await get("/sitemap-0.xml");
    assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]),
      [origin + "/", origin + "/sources/", origin + "/contests/next/"]);
    await get("/contests/school/", 404);
    await get("/design-system/", 404);
    await get("/missing/", 404);
  });

  await t.test("two simultaneous visitors share only two permits and never share rows", async () => {
    failure = "slow";
    const start = reads.length;
    await Promise.all([get("/"), get("/sources/")]);
    assert.equal(peak, 2);
    assert.equal(reads.length - start, 20);
    failure = undefined;
  });

  await t.test("retry only a transient failed page; cap persistent errors and never retry 4xx", async t => {
    const logs = t.mock.method(console, "error", () => {});
    failure = "transient";
    const start = reads.length;
    assert.match(await get("/"), /Новый турнир/);
    assert.equal(reads.length - start, 11);
    assert.equal(reads.slice(start).filter(name => name === "sections").length, 3);
    assert.equal(logs.mock.callCount(), 0);
    for (const [status, count] of [[500, 3], [429, 1], [401, 1], [501, 1]]) {
      const before = reads.length;
      failure = status;
      await get("/", 503);
      assert.equal(reads.slice(before).filter(name => name === "sections").length, count);
      assert.equal(JSON.parse(logs.mock.calls.at(-1).arguments[0]).status, status);
    }
    failure = undefined;
    assert.equal(logs.mock.callCount(), 4);
  });

  await t.test("bad configuration, unavailable, changing, or unsafe rows fail closed and recover", async () => {
    const logs = t.mock.method(console, "error", () => {});
    process.env.APPWRITE_DATABASE_ID = "";
    await get("/", 503);
    process.env.APPWRITE_DATABASE_ID = "catalog";
    failure = "unavailable";
    for (const path of ["/", "/contests/next/", "/sources/", "/sitemap-0.xml"]) {
      assert.doesNotMatch(await get(path, 503), /Новый турнир/);
    }
    await get("/missing/", 404);
    failure = "race";
    await get("/", 503);
    failure = undefined;
    data = fixture("bad", "<script>NOT_PUBLIC</script>");
    await get("/", 503);
    data = fixture("demo-bridge");
    await get("/", 503);
    data = fixture();
    assert.match(await get("/"), /Турнир конструкторов/);
    for (const code of ["ENOTFOUND", "CERT_HAS_EXPIRED", "NOT_PUBLIC"]) {
      failure = new TypeError("NOT_PUBLIC", { cause: { code, detail: "NOT_PUBLIC" } });
      await get("/", 503);
    }
    failure = new DOMException("NOT_PUBLIC", "TimeoutError");
    await get("/", 503);
    failure = undefined;
    const baseLog = { event: "catalog-unavailable", endpoint: true, project: true, database: true };
    const expected = [
      { kind: "configuration", database: false },
      ...Array(4).fill({ kind: "http", status: 503 }),
      ...Array(3).fill({ kind: "consistency" }),
      { kind: "network", code: "ENOTFOUND" }, { kind: "tls", code: "CERT_HAS_EXPIRED" },
      { kind: "network" }, { kind: "timeout" },
    ];
    assert.deepEqual(logs.mock.calls.map(call => call.arguments), expected.map(fields =>
      [JSON.stringify({ ...baseLog, ...fields })]));
  });
});
