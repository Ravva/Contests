import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

function productionOrigin() {
  const url = new URL(process.env.PUBLIC_SITE_URL ?? "");
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/")
    throw new Error("PUBLIC_SITE_URL must be an HTTPS origin without a path.");
  return url.origin;
}
// Bake the mode into the bundle. A missing runtime variable must never enable demo data.
const mode = process.env.CONTESTS_MODE ?? "demo";
if (!["demo", "preview", "production", "live"].includes(mode))
  throw new Error("Unrecognised CONTESTS_MODE.");
const live = mode === "live";
if (process.env.APPWRITE_SITE_ID && !live)
  throw new Error("Appwrite Sites builds require CONTESTS_MODE=live. Static rollback uses a prebuilt archive.");
const isRelease = live || mode === "production";
const revision = process.env.CONTESTS_REVISION || process.env.APPWRITE_VCS_COMMIT_HASH || "";
if (live && revision && !/^[0-9a-f]{7,64}$/i.test(revision))
  throw new Error("Expected a Git revision for CONTESTS_REVISION.");
const liveRoutes = {
  name: "contests-live",
  hooks: {
    "astro:config:setup": ({injectRoute, addMiddleware}) => {
      addMiddleware({
        order: "pre",
        entrypoint: fileURLToPath(new URL("./src/server/middleware.ts", import.meta.url)),
      });
      for (const pattern of ["/sitemap-index.xml", "/sitemap-0.xml"]) injectRoute({
        pattern,
        entrypoint: fileURLToPath(new URL("./src/server/sitemap.ts", import.meta.url)),
      });
    },
  },
};
const localDesignSystem = {
  name: "contests-local-design-system",
  hooks: {
    "astro:config:setup": ({injectRoute}) => injectRoute({
      pattern: "/design-system",
      entrypoint: fileURLToPath(new URL("./src/design-system/index.astro", import.meta.url)),
    }),
  },
};
export default defineConfig({
  output: live ? "server" : "static",
  adapter: live ? node({ mode: "standalone" }) : undefined,
  session: false,
  site: isRelease ? productionOrigin() : undefined,
  trailingSlash: "always",
  integrations: [
    react(),
    ...(!isRelease ? [localDesignSystem] : []),
    ...(live ? [liveRoutes] : []),
    ...(mode === "production" ? [sitemap({ filter: url => !/\/404(?:\.html|\/)?$/.test(url) })] : []),
  ],
  devToolbar: { enabled: false },
  vite: {
    envDir: false, plugins: [tailwindcss()],
    define: {
      __CONTESTS_MODE__: JSON.stringify(mode),
      __CONTESTS_REVISION__: JSON.stringify(live ? revision : ""),
    },
  },
});
