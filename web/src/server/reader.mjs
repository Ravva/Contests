import { asId, check, columns } from "./catalog.mjs";

const pageSize = 100;

/**
 * @param {{endpoint?: string, project?: string, database?: string, key?: string}} config
 * @param {typeof fetch} [fetcher]
 * @param {AbortSignal} [signal] Total request budget for live SSR, per-page timeouts for CLI otherwise.
 */
export function restReader({ endpoint, project, database, key }, fetcher = fetch, signal) {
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
      method: "GET", headers, redirect: "error", cache: "no-store",
      signal: signal ?? AbortSignal.timeout(20_000),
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
  await Promise.all(tables.map(async table => {
    dataset[table] = await readAll(readPage, table, columns[table]);
  }));
  // Two parallel waves with a barrier: detect changes during a read without
  // serialising independent tables. This is not a multi-table transaction.
  await Promise.all(tables.map(async table => {
    const revisions = await readAll(readPage, table, []);
    check(revisions.length === dataset[table].length &&
      revisions.every((row, i) => row.$id === dataset[table][i].$id &&
        row.$updatedAt === dataset[table][i].$updatedAt),
    "Data changed during snapshot: " + table);
  }));
  return dataset;
}
