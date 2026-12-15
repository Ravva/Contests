import { keys, palettes } from "./tokens";

// Keep ordinary links, browser history and streamed SSR.
// Only a real catalogue ↔ contest arrival gets a wave, never a filter, menu,
// reload or direct visit. pageshow also covers a restored back/forward entry.
const detail = /^\/contests\/([a-zA-Z0-9._-]+)\/$/;
const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");

function arrival() {
  const navigation = (window as Window & {navigation?: {activation?: NavigationActivation}}).navigation;
  const from = navigation?.activation;
  if (from?.navigationType === "reload") return;
  const previous = from ? from.from?.url : document.referrer;
  if (!previous) return;
  const source = new URL(previous);
  if (source.origin !== location.origin) return;
  if (source.pathname === "/" && detail.test(location.pathname)) {
    return {selector:".detail-intro[data-detail-id]", restore:false};
  }
  const id = detail.exec(source.pathname)?.[1];
  if (id && location.pathname === "/") {
    return {selector:'.live-card[data-contest-id="' + id + '"]', restore:from?.navigationType === "traverse"};
  }
}

async function reveal() {
  const route = arrival();
  if (!route || document.hidden) return;
  // A slow chunk must not interrupt someone already reading the new page.
  const loading = new AbortController();
  const cancel = () => loading.abort();
  for (const event of ["pagehide", "pointerdown", "wheel", "keydown", "contests-theme"]) {
    addEventListener(event, cancel, {signal: loading.signal, passive: true});
  }
  const start = performance.now();
  const glaze = document.createElement("div");
  try {
    // A sorted or filtered catalogue moves cards on hydration. Don't take
    // the wave snapshot until the final order is known. A restored document
    // usually already has this flag and needs no wait.
    const catalog = document.querySelector<HTMLElement>("section[data-hydrated]");
    while (catalog && catalog.dataset.hydrated !== "true") {
      if (loading.signal.aborted || performance.now() - start > 800 || document.hidden) return;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    const target = document.querySelector(route.selector);
    if (!target || loading.signal.aborted) return;
    if (route.restore && history.scrollRestoration === "auto") {
      const box = target.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= innerHeight) target.scrollIntoView({block:"center",behavior:"instant"});
    }
    if (quiet.matches || !document.startViewTransition) return;
    const {sweepPage} = await import("../components/liquid-glass/glass-sweep");
    if (loading.signal.aborted || performance.now() - start > 800 || quiet.matches || document.hidden) return;
    const root = document.documentElement;
    const key = keys.find(k => k === root.dataset.palette) ?? "mint";
    const light = root.dataset.theme === "light";
    const p = palettes[key][light ? "light" : "dark"];
    // Deep → vivid → light → pale. Sweep also measures the surface luminance
    // itself to soften the lens, wake and blur on light backgrounds.
    const colors = light ? [p.focus, p.shade, p.accent, p.sky] : [p.shade, p.accent, p.focus, p.ink];
    const rect = target.getBoundingClientRect();
    const visible = rect.top < innerHeight && rect.bottom > 0;
    const at = visible
      ? {x: rect.left + rect.width / 2, y: (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2}
      : {x: innerWidth / 2, y: innerHeight / 2};
    glaze.className = "sweep-glaze";
    glaze.setAttribute("aria-hidden", "true");
    document.body.append(glaze);
    const clear = () => glaze.remove();
    const playing = sweepPage({
      from: "center", at, under: null, colors, work: Promise.resolve(), change: clear,
      tune: {gather: 70, snap: 90, run: 920, wave: {
        anticipation: .13, travel: 1.65, linger: -.08, rimFade: 1.05,
        hairlineLinger: .18, hairlineFade: .95, particleLife: 1.1,
      }},
    });
    if (!playing) clear();
    else setTimeout(clear, 800); // fail open even if the graphics context is lost
  } catch {
    glaze.remove(); // Navigation already succeeded; the effect is optional.
  } finally {
    loading.abort();
  }
}

addEventListener("pageshow", reveal);
