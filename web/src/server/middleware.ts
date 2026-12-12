import { defineMiddleware } from "astro:middleware";
import { viewCatalog } from "../catalog";
import { makeSnapshot } from "./catalog.mjs";
import { readTables, restReader } from "./reader.mjs";

const dataRoutes = new Set(["/", "/sources", "/contests/[id]", "/sitemap-0.xml"]);
const commit = process.env.APPWRITE_VCS_COMMIT_HASH || "";
const revision = /^[0-9a-f]{7,64}$/i.test(commit) ? commit : __CONTESTS_REVISION__;

async function loadCatalog(request: Request) {
  // Never relay the visitor's cookies, Appwrite's SSR key or a privileged writer key.
  const reader = restReader({
    endpoint: process.env.APPWRITE_ENDPOINT || process.env.APPWRITE_SITE_API_ENDPOINT,
    project: process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_SITE_PROJECT_ID,
    database: process.env.APPWRITE_DATABASE_ID,
  }, fetch, AbortSignal.any([request.signal, AbortSignal.timeout(6_000)]));
  const tables = await readTables(reader);
  const data = makeSnapshot(tables, "live", new Date().toISOString());
  if (data.contests.some(contest => contest.id === "demo-bridge"))
    throw new Error("Unexpected demo record.");
  return viewCatalog(data);
}

function unavailable() {
  return new Response(`<!doctype html><html lang="ru"><head>
    <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow"><title>Каталог временно недоступен · Contests</title>
    </head><body><main><h1>Каталог временно недоступен</h1>
    <p>Не удалось загрузить данные. Попробуйте обновить страницу через минуту.</p>
    <a href="/">Вернуться в каталог</a></main></body></html>`, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "60" },
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  let response: Response | undefined;
  if (dataRoutes.has(context.routePattern)) {
    try {
      // One validated view per request, shared by page and layout, never reused for the next visitor.
      context.locals.catalog = await loadCatalog(context.request);
    } catch {
      // Do not leak credentials, source rows or backend errors. Never substitute old data.
      response = unavailable();
    }
  }
  response ??= await next();
  response.headers.set("Cache-Control", "no-store");
  if (revision) response.headers.set("X-Contests-Revision", revision);
  if (response.status >= 400) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
});
