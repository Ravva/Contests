import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { columns, counts, isoDay, makeSnapshot, schoolGrades } from "./catalog.mjs";
import { compareSnapshots, generate, readAll, readTables, restReader, saveSnapshot } from "./snapshot.mjs";

const time = "2026-01-03T02:01:00Z";
const row = ($id, fields = {}) => ({ $id, $updatedAt: time, ...fields });
function fixture() {
  const linked = { contest_id: { $id: "demo", dontExpose: "PRIVATE" } };
  return {
    contests: [row("demo", {
      title: "Тестовый мост", organizer: "Кружок", level: "Авиация", tags: ["junior", "bvi", "points", "PRIVATE"],
      rank: 1, official_url: "https://example.test/contest", verification: "Проверено 03.01.2026: страница недоступна.",
      bonus_summary: "Только при соблюдении условий.", benefit_points: "Уточнить", universities: [{ $id: "uni" }],
      secret: "PRIVATE",
    })],
    universities: [row("uni", { name: "Учебный вуз", admission_rules_summary: "См. правила", note: "PRIVATE" })],
    contest_stages: [row("stage", {
      ...linked, application_start_date: "2026-01-02", application_deadline: "30.01.2026",
      final_conference_date: "2026-02-01/2026-02-12", stages_description: "Два тура",
    })],
    resources: Array.from({length: 46}, (_, index) => row("doc-" + String(index).padStart(2, "0"), {
      ...linked, name: "Документ " + index, type: "link", url: "https://example.test/doc/" + index,
    })),
    sections: [row("junior", { ...linked, name: "Лётные испытания", target_grades: "5–8 классы; 1–2 курс СПО" }),
      row("senior", { ...linked, name: "Планер", target_grades: "8, 10–11 классы" })],
  };
}

function pages(data = fixture()) {
  return async (table, _fields, cursor) => {
    const rows = data[table];
    const start = cursor ? rows.findIndex(r => r.$id === cursor) + 1 : 0;
    return { rows: rows.slice(start, start + 25), total: rows.length };
  };
}

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), "contests-snapshot-"));
  const file = join(dir, "catalog.json");
  t.after(async () => {
    await unlink(file).catch(err => { if (err.code !== "ENOENT") throw err; });
    await rmdir(dir);
  });
  return { dir, file };
}

test("single dates only; invalid leap days and ranges remain unclassified", () => {
  assert.equal(isoDay("26.3.2027"), "2027-03-26");
  assert.equal(isoDay("2028-02-29"), "2028-02-29");
  for (const raw of ["", "2026-02-29", "31.04.2026", "2026-05-04/2026-05-10", "апрель 2027"]) {
    assert.equal(isoDay(raw), "");
  }
});

test("school grades do not include years of vocational education or unnumbered audiences", () => {
  assert.deepEqual(schoolGrades("Junior 5–7; школьники 8–11; студенты и СПО"), [5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(schoolGrades("8–11 классы; студенты 1–2 курсов СПО"), [8, 9, 10, 11]);
  assert.deepEqual(schoolGrades("Школьники 8–11 классов и студенты СПО"), [8, 9, 10, 11]);
  assert.deepEqual(schoolGrades("5, 7–9 классы"), [5, 7, 8, 9]);
  for (const raw of ["", "школьники, студенты", "1–2 курс СПО", "0–11", "5–12", "8–5", "2026/27"]) {
    assert.deepEqual(schoolGrades(raw), []);
  }
});

test("whitelisted projection, sorted links, original date text, no internal service fields", () => {
  const snapshot = makeSnapshot(fixture(), "one", time);
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.generatedAt, "2026-01-03T02:01:00.000Z");
  assert.equal(snapshot.staleAfter, "2026-01-05T02:01:00.000Z");
  assert.deepEqual(counts(snapshot), {contests: 1, linkedUniversities: 1, stages: 1, sections: 2, documents: 46});
  const [contest] = snapshot.contests;
  assert.equal(contest.verifiedAt, "2026-01-03");
  assert.match(contest.verification, /недоступна/);
  assert.deepEqual(contest.benefits.map(b => b.type), ["bvi", "points"]);
  assert.deepEqual(contest.grades, [5, 6, 7, 8, 10, 11]);
  assert.equal(contest.stages[0].applicationDeadlineIso, "2026-01-30");
  assert.equal(contest.stages[0].finalConferenceDate, "2026-02-01/2026-02-12");
  assert.equal(contest.stages[0].finalConferenceDateIso, "");
  assert.equal(contest.universities[0].rulesUrl, "");
  assert.doesNotMatch(JSON.stringify(snapshot), /PRIVATE|\$updatedAt|\$id|contest_id|secret/);
});

test("unknown rights and date of check are not inferred from arbitrary prose", () => {
  const data = fixture();
  Object.assign(data.contests[0], {
    tags: ["junior"], bonus_summary: "Не даёт БВИ и баллов.", verification: "Регистрация до 01.03.2027",
  });
  const result = makeSnapshot(data, "one", time).contests[0];
  assert.equal(result.verifiedAt, "");
  assert.deepEqual(result.benefits.map(b => b.type), ["unknown"]);
});

test("conflicting benefits remain visible for verification, not categorised by guesswork", () => {
  const data = fixture();
  const original = "БВИ или 100 баллов ЕГЭ";
  Object.assign(data.contests[0], {tags: ["points", "junior"], benefit_points: original});
  const result = makeSnapshot(data, "one", time).contests[0];
  assert.equal(result.benefitPoints, original);
  assert.deepEqual(result.tags, ["junior"]);
  assert.equal(result.benefits[0].type, "unknown");
  assert.match(result.benefits[0].description, /расходятся/);
});

test("remove operational annotations, retaining public uncertainty and the season", () => {
  const data = fixture();
  const note = "Заявки сезона 2025/26 закрыты. Данные application_* сезона 2025/26 очищены.";
  data.contest_stages[0].stages_description = note;
  data.contests[0].bonus_summary = "Действуют ограничения. Даты сверены 03.01.2026 — подтверждены без изменений.";
  data.contests[0].verification = "Проверено 03.01.2026: сайт не открылся ни напрямую, ни через прокси.";
  const result = makeSnapshot(data, "one", time).contests[0];
  assert.equal(result.stages[0].description, "Заявки сезона 2025/26 закрыты.");
  assert.equal(result.bonusSummary, "Действуют ограничения.");
  assert.equal(result.verification, "Проверено 03.01.2026: сайт не открылся при проверке.");
  data.contest_stages[0].stages_description = "Данные application_* сезона 2025/26 очищены — н/д (сезон не объявлен).";
  assert.equal(makeSnapshot(data, "one", time).contests[0].stages[0].description,
    "Сроки подачи заявки не указаны (сезон не объявлен).");
});

test("malformed rows and unsafe data stop the export", () => {
  for (const modify of [
    d => { d.contests[0].title = "  "; },
    d => { d.contests[0].$id = "../escape"; },
    d => { d.contests[0].universities = ["orphan"]; },
    d => { d.contests[0].bonus_summary = "<script>alert(1)</script>"; },
    d => { d.resources[0].contest_id = null; },
    d => { d.resources[0].url = "javascript:void(0)"; },
    d => { d.resources[0].url = "https://user:pass@example.test"; },
    d => { d.resources[0].url = "https://example.test/file?token=redacted"; },
    d => { d.resources[0].url = "data:text/html,hi"; },
    d => { d.sections[1].$id = d.sections[0].$id; },
    d => { d.sections[0].contest_id = { $id: "orphan" }; },
    d => { d.universities = []; },
  ]) {
    const data = fixture(); modify(data);
    assert.throws(() => makeSnapshot(data, "test", time));
  }
  assert.throws(() => makeSnapshot(fixture(), "test", "2026-02-31T00:00:00Z"));
  assert.throws(() => makeSnapshot(fixture(), "../oops", time));
});

test("only GET, fixed projection and scoped credentials; no redirects", async () => {
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push({url: new URL(url), opts});
    return Response.json({ total: 0, rows: [] });
  };
  const config = {endpoint: "https://example.test/v1", project: "demo", database: "catalog"};
  await restReader(config, fetcher)("resources", ["$id", "contest_id.$id"], "doc-24");
  await restReader({...config, key: "scoped"}, fetcher)("sections", ["$id"]);
  assert.equal(calls[0].opts.method, "GET");
  assert.equal(calls[0].opts.redirect, "error");
  assert.equal(calls[0].opts.headers["X-Appwrite-Key"], undefined);
  assert.equal(calls[1].opts.headers["X-Appwrite-Key"], "scoped");
  assert.equal(calls[0].url.pathname, "/v1/tablesdb/catalog/tables/resources/rows");
  const queries = calls[0].url.searchParams.getAll("queries[]").map(value => JSON.parse(value));
  assert.deepEqual(queries[0].values, ["$id", "contest_id.$id"]);
  assert.deepEqual(queries.at(-1), {method: "cursorAfter", values: ["doc-24"]});
  assert.throws(() => restReader({...config, endpoint: "http://example.test/v1"}));
  await assert.rejects(() => restReader(config, fetcher)("not_in_catalog", []));
  await assert.rejects(() => restReader(config, async () => new Response(null, {status: 401}))("resources", []), /401/);
});

test("cursor pages and revision pass cover all rows, never just the first 25", async () => {
  const reader = pages();
  const calls = [];
  const result = await readTables(async (...args) => { calls.push(args); return reader(...args); });
  assert.equal(result.resources.length, 46);
  const docs = calls.filter(([table]) => table === "resources");
  assert.equal(docs[1][2], "doc-24");
  assert.deepEqual(docs[0][1], ["$id", "$updatedAt", ...columns.resources]);
  assert.deepEqual(docs[2][1], ["$id", "$updatedAt"]);
  assert.equal(docs.length, 4);
});

test("repeated cursors, truncation, changing totals and concurrent updates fail closed", async () => {
  const reader = pages();
  await assert.rejects(readAll(async table => {
    const page = await reader(table);
    return { ...page, rows: page.rows.slice(0, 20) };
  }, "resources", []), /Duplicate/);
  await assert.rejects(readAll(async () => ({total: 46, rows: []}), "resources", []), /Incomplete/);
  await assert.rejects(readAll(async (...args) => {
    const page = await reader(...args); if (args[2]) page.total++;
    return page;
  }, "resources", []), /count changed/);
  await assert.rejects(readTables(async (...args) => {
    const page = await reader(...args);
    if (args[1].length === 2) page.rows[0] = {...page.rows[0], $updatedAt: "2026-02-01T04:00:00Z"};
    return page;
  }), /Data changed/);
});

test("a broken, stale or repeated run never replaces the last good file", async t => {
  const { dir, file } = await temp(t);
  const opts = {runId: "one", completedAt: time, readPage: pages(), path: file};
  assert.equal((await generate(opts)).status, "updated");
  const valid = await readFile(file, "utf8");
  assert.equal((await generate(opts)).status, "unchanged");
  await assert.rejects(generate({...opts, runId: "old", completedAt: "2026-01-01T00:00:00Z"}), /Out-of-order/);
  await assert.rejects(generate({...opts, runId: "late", readPage: async () => { throw new Error("offline"); }}), /offline/);
  const smaller = fixture(); smaller.resources = smaller.resources.slice(0, 30);
  const next = makeSnapshot(smaller, "two", "2026-01-04T00:00:00Z");
  await assert.rejects(saveSnapshot(next, file), /Unexpected loss/);
  assert.throws(() => compareSnapshots(JSON.parse(valid), {...next,runId:"one"}), /reused/);
  assert.equal(await readFile(file, "utf8"), valid);
  assert.deepEqual(await readdir(dir), ["catalog.json"]);
  const lock = file + ".lock";
  await writeFile(lock, "another process");
  try {
    await assert.rejects(saveSnapshot(next, file), {code: "EEXIST"});
    assert.equal(await readFile(lock, "utf8"), "another process");
  } finally { await unlink(lock); }
});
