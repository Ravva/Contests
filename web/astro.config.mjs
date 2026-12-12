import { defineConfig } from "astro/config";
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
const isRelease = process.env.CONTESTS_MODE === "production";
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
  output: "static",
  site: isRelease ? productionOrigin() : undefined,
  trailingSlash: "always",
  integrations: [
    react(),
    ...(!isRelease ? [localDesignSystem] : []),
    ...(isRelease ? [sitemap({ filter: url => !/\/404(?:\.html|\/)?$/.test(url) })] : []),
  ],
  devToolbar: { enabled: false },
  vite: { envDir: false, plugins: [tailwindcss()] },
});
