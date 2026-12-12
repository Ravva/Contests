import { defineMiddleware } from "astro:middleware";
import { setTimeout as delay } from "node:timers/promises";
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

// Limit Appwrite load across concurrent visitors, including reading response bodies.
// Only permits are shared; rows and revisions are always local to a single request.
const waiting = new Set<() => void>();
let active = 0;
function acquire(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      waiting.delete(start);
      reject(signal.reason);
    };
    const start = () => {
      waiting.delete(start);
      signal.removeEventListener("abort", abort);
      active++;
      resolve();
    };
    if (active < 2) start();
    else {
      waiting.add(start);
      signal.addEventListener("abort", abort, { once: true });
    }
  });
}

function limited(reader: ReturnType<typeof restReader>, signal: AbortSignal) {
  return async (...args: Parameters<typeof reader>) => {
    await acquire(signal);
    try {
      signal.throwIfAborted();
      return await reader(...args);
    } finally {
      active--;
      waiting.values().next().value?.();
    }
  };
}

const retryable = new Set([500, 502, 503, 504]);
const fetchPage: typeof fetch = async (url, options) => {
  const signal = options?.signal ?? undefined;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    const response = await fetch(url, options);
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (attempt === 2 || !retryable.has(response.status)) throw new HttpFailure(response.status);
    await delay(60 * 2 ** attempt + Math.floor(Math.random() * 60), undefined, { signal });
  }
};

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
  const stop = new AbortController();
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(8_000)]);
  try {
    const reader = restReader(config, fetchPage, signal);
    phase = "consistency";
    const tables = await readTables(limited(reader, signal));
    const data = makeSnapshot(tables, "live", new Date().toISOString());
    if (data.contests.some(contest => contest.id === "demo-bridge"))
      throw new Error("Unexpected demo record.");
    return viewCatalog(data);
  } catch (error) {
    const failure = classify(signal.aborted ? signal.reason : error, phase);
    stop.abort(); // Cancel this request's other in-flight reads and queued permits.
    // Exactly one bounded diagnostic per failed request, never the underlying exception.
    console.error(JSON.stringify({
      event: "catalog-unavailable", endpoint: !!config.endpoint, project: !!config.project,
      database: !!config.database, ...failure,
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
