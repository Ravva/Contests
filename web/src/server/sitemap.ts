import type { APIRoute } from "astro";
import { catalogFor, contestPath } from "../catalog";

// Keep the published sitemap URLs valid after switching from a static deployment.
export const GET: APIRoute = ({ site, locals, routePattern }) => {
  const origin = site!.origin;
  const namespace = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
  // Only the configured HTTPS origin and validated alphanumeric ID segments are emitted.
  const loc = (path: string) => `<loc>${(origin + path).replaceAll("&", "&amp;")}</loc>`;
  const xml = routePattern === "/sitemap-index.xml"
    ? `<sitemapindex ${namespace}><sitemap>${loc("/sitemap-0.xml")}</sitemap></sitemapindex>`
    : `<urlset ${namespace}>${["/", "/sources/", ...catalogFor(locals).contests.map(contestPath)]
      .map(path => `<url>${loc(path)}</url>`).join("")}</urlset>`;
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' + xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
