import {test, expect, type Page} from "@playwright/test";
import {hexToRgb, oklab} from "../src/components/liquid-glass/glass-wave-model";
import {keys, palettes, type Palette, type Scheme} from "../src/design-system/tokens";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public catalogue.");

type Trace = {bands:number; frames:number; light?:number; color?:number[]};
type TestWindow = Window & {trace?:Trace};

// Observe the actual Sweep canvas and shader input, not a class set by the app.
async function observe(page:Page) {
  const errors:string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => { if (e.type() === "error") errors.push(e.text()); });
  await page.addInitScript(() => {
    const trace:Trace = {bands:0, frames:0};
    (window as TestWindow).trace = trace;
    window.addEventListener("pageshow", () => { trace.bands = trace.frames = 0; });
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLCanvasElement && node.hasAttribute("data-sweep-band")) trace.bands++;
      }
    }).observe(document, {subtree:true, childList:true});
    if (typeof WebGL2RenderingContext === "undefined") return;
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawArrays;
    gl.drawArrays = function(...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.hasAttribute("data-sweep-band")) {
        const program = this.getParameter(this.CURRENT_PROGRAM);
        const pal = this.getUniformLocation(program, "uPal[0]");
        if (pal) {
          trace.color = Array.from(this.getUniform(program, pal));
          trace.light = this.getUniform(program,this.getUniformLocation(program,"uLight")!);
          trace.frames++;
        }
      }
      return draw.apply(this,args);
    };
  });
  return errors;
}

async function check(page:Page, key?:Palette, scheme?:Scheme) {
  const read = () => page.evaluate(() => (window as TestWindow).trace!);
  if (key && scheme) {
    await expect.poll(async () => (await read()).frames).toBeGreaterThan(1);
    const trace = await read();
    expect(trace.light).toBe(scheme === "light" ? 1 : 0);
    const p = palettes[key][scheme];
    const expected = oklab(hexToRgb(scheme === "light" ? p.shade : p.accent));
    expected.forEach((v,i) => expect(trace.color![i]).toBeCloseTo(v,4));
  } else {
    await page.waitForLoadState("load");
  }
  await expect(page.locator("html[data-sweep], [data-sweep-band], .sweep-glaze")).toHaveCount(0);
  expect((await read()).bands).toBe(key ? 1 : 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('link[rel="expect"], style[data-transition-target]')).toHaveCount(0);
}

for (const key of keys) for (const scheme of ["dark","light"] as const) {
  test("one themed Sweep to contest and back: "+key+" "+scheme,async ({page}) => {
    const errors = await observe(page);
    const mobile = scheme === "light";
    await page.setViewportSize(mobile ? {width:360,height:800} : {width:1280,height:840});
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.addInitScript(({key,scheme}) => {
      localStorage.setItem("contests-theme",scheme);
      localStorage.setItem("contests-palette",key);
    }, {key,scheme});
    await page.goto("/?grade=11&sort=date");
    const supported = await page.evaluate(() => !!document.startViewTransition && !!document.createElement("canvas").getContext("webgl2"));
    test.skip(!supported,"WebGL2 and View Transitions required for optical checks.");
    await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
    await check(page);
    const card = page.locator(".live-card").last();
    const id = await card.getAttribute("data-contest-id");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-glass-ready","");
    if (mobile) await card.getByRole("link").press("Enter");
    else await card.getByRole("link").click();
    await page.waitForURL(/\/contests\//);
    await expect(page.locator(".detail-intro")).toHaveAttribute("data-detail-id",id!);
    await check(page,key,scheme);
    await page.goBack();
    await expect(page).toHaveURL(/grade=11&sort=date$/);
    await check(page,key,scheme);
    await expect(card).toBeInViewport();
    await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
    await expect(page.getByRole("combobox",{name:"Сортировка"})).toContainText("Ближайший срок");
    expect(errors).toEqual([]);
  });
}

test("theme, filters, source links and direct loads play no transition", async ({page}) => {
  const errors = await observe(page);
  await page.goto("/");
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await page.getByRole("combobox",{name:"Класс"}).press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await check(page);
  await page.locator(".nav-sources").press("Enter");
  await page.waitForURL(/\/sources\//);
  await check(page);
  await page.locator(".sources h2 a").first().click();
  await page.waitForURL(/\/contests\//);
  await check(page);
  await page.reload();
  await check(page);
  expect(errors).toEqual([]);
});

for (const quiet of ["reduced motion","forced colors","no View Transitions","no WebGL"]) {
  test(quiet+": native links stay usable without Sweep",async ({page}) => {
    const errors = await observe(page);
    if (quiet === "reduced motion") await page.emulateMedia({reducedMotion:"reduce"});
    if (quiet === "forced colors") await page.emulateMedia({forcedColors:"active"});
    if (quiet === "no View Transitions") await page.addInitScript(() =>
      Object.defineProperty(document,"startViewTransition",{value:undefined}));
    if (quiet === "no WebGL") await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind:string,...args:unknown[]) {
        return kind.startsWith("webgl") ? null : Reflect.apply(original,this,[kind,...args]);
      } as typeof original;
    });
    await page.goto("/");
    await page.locator(".live-card").first().getByRole("link").click();
    await page.waitForURL(/\/contests\//);
    await expect(page.locator(".detail-intro h1")).toBeVisible();
    await check(page);
    await page.locator(".crumbs a").click();
    await page.waitForURL("/");
    await check(page);
    expect(errors).toEqual([]);
  });
}
