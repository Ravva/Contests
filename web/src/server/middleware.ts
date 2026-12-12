import { defineMiddleware } from "astro:middleware";
import { viewCatalog } from "../catalog";
import { makeSnapshot } from "./catalog.mjs";
import { readTables, restReader } from "./reader.mjs";

const dataRoutes = new Set(["/", "/sources", "/contests/[id]", "/sitemap-0.xml"]);
const commit = process.env.APPWRITE_VCS_COMMIT_HASH || "";
const revision = /^[0-9a-f]{7,64}$/i.test(commit) ? commit : __CONTESTS_REVISION__;

const codes = new Map<string, "timeout" | "tls" | "network">([
  ["ETIMEDOUT", "timeout"], ["UND_ERR_CONNECT_TIMEOUT", "timeout"],
  ["UND_ERR_HEADERS_TIMEOUT", "timeout"], ["UND_ERR_BODY_TIMEOUT", "timeout"],
  ["CERT_HAS_EXPIRED", "tls"], ["CERT_NOT_YET_VALID", "tls"], ["ERR_TLS_CERT_ALTNAME_INVALID", "tls"],
  ["DEPTH_ZERO_SELF_SIGNED_CERT", "tls"], ["SELF_SIGNED_CERT_IN_CHAIN", "tls"],
  ["UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "tls"], ["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "tls"],
  ["EPROTO", "tls"], ["ENOTFOUND", "network"], ["EAI_AGAIN", "network"],
  ["ECONNREFUSED", "network"], ["ECONNRESET", "network"], ["ENETUNREACH", "network"],
  ["EHOSTUNREACH", "network"], ["UND_ERR_SOCKET", "network"],
]);

class HttpFailure extends Error {
  constructor(readonly status: number) { super(); }
}

function classify(error: unknown, phase: "configuration" | "consistency") {
  if (error instanceof HttpFailure) return { kind: "http", status: error.status };
  if (error instanceof Error && error.name === "TimeoutError") return { kind: "timeout" };
  const cause = error instanceof Error ? error.cause ?? error : undefined;
  if (cause && typeof cause === "object" && "code" in cause && typeof cause.code === "string") {
    const kind = codes.get(cause.code);
    if (kind) return { kind, code: cause.code };
  }
  if (error instanceof TypeError && phase !== "configuration") return { kind: "network" };
  return { kind: phase };
}

async function loadCatalog(request: Request) {
  // Never relay the visitor's cookies, Appwrite's SSR key or a privileged writer key.
  const config = {
    endpoint: process.env.APPWRITE_ENDPOINT || process.env.APPWRITE_SITE_API_ENDPOINT,
    project: process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_SITE_PROJECT_ID,
    database: process.env.APPWRITE_DATABASE_ID,
  };
  let phase: "configuration" | "consistency" = "configuration";
  try {
    const reader = restReader(config, async (url, options) => {
      const response = await fetch(url, options);
      if (!response.ok) throw new HttpFailure(response.status);
      return response;
    }, AbortSignal.any([request.signal, AbortSignal.timeout(6_000)]));
    phase = "consistency";
    const tables = await readTables(reader);
    const data = makeSnapshot(tables, "live", new Date().toISOString());
    if (data.contests.some(contest => contest.id === "demo-bridge"))
      throw new Error("Unexpected demo record.");
    return viewCatalog(data);
  } catch (error) {
    // Exactly one bounded diagnostic per failed request, never the underlying exception.
    console.error(JSON.stringify({
      event: "catalog-unavailable", endpoint: !!config.endpoint, project: !!config.project,
      database: !!config.database, ...classify(error, phase),
    }));
    return undefined;
  }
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
    // One validated view per request, shared by page and layout, never reused for the next visitor.
    context.locals.catalog = await loadCatalog(context.request);
    if (!context.locals.catalog) response = unavailable();
  }
  response ??= await next();
  response.headers.set("Cache-Control", "no-store");
  if (revision) response.headers.set("X-Contests-Revision", revision);
  if (response.status >= 400) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
});
