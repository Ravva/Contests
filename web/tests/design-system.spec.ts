import {test, expect, type Page} from "@playwright/test";
import {AxeBuilder} from "@axe-core/playwright";
import {resolve} from "node:path";
import {keys,palettes} from "../src/design-system/tokens";

const route = "/design-system/";
const production = ["production", "live"].includes(process.env.CONTESTS_MODE ?? "");
async function shot(page:Page, name:string) {
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (!process.env.CONTESTS_CAPTURE) return;
  await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE,"design-"+name+".png")});
}

test("design route & all palette switches",async ({page})=>{
  const errors:string[] = [];
  page.on("pageerror",err=>errors.push(err.message));
  await page.setViewportSize({width:1440,height:960});
  const response = await page.goto(route);
  expect(response?.status()).toBe(production ? 404 : 200);
  if (production) return;
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content",/noindex/);
  const root = page.locator(".ds[data-ready=true]");
  await expect(root).toBeVisible();
  const graphics = await page.evaluate(()=>!!document.createElement("canvas").getContext("webgl2"));
  for (const scheme of ["light","dark"]) {
    if(scheme==="dark") await page.getByRole("button",{name:"Включить тёмную тему"}).click();
    await expect(page.getByRole("button",{name:scheme==="light"?"Включить тёмную тему":"Включить светлую тему"})).toHaveCount(1);
    for (const key of keys) {
      await page.getByText(palettes[key].title,{exact:true}).click();
      await expect(root).toHaveAttribute("data-palette",key);
      await expect(root).toHaveAttribute("data-theme",scheme);
      if (graphics) await expect(page.locator("[data-glass-ready]")).toHaveCount(3);
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await shot(page,key+"-"+scheme);
    }
  }
  await page.reload();
  await expect(root).toHaveAttribute("data-palette","coral");
  await expect(root).toHaveAttribute("data-theme","dark");
  if(graphics) {
    await page.getByRole("switch",{name:"Liquid Glass"}).click();
    await expect(page.locator("[data-glass-ready]")).toHaveCount(0);
    await expect(page).toHaveURL(/glass=off/);
  }
  expect(errors).toEqual([]);
});

test("mobile filters, details, contrast and controls",async ({page})=>{
  test.skip(production);
  await page.setViewportSize({width:360,height:800});
  await page.goto(route);
  await expect(page.locator(".ds[data-ready=true]")).toBeVisible();
  await shot(page,"mobile");
  const violations = (await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
  expect.soft(violations.map(v=>[v.id,v.nodes.slice(0,1).map(n=>[n.target,n.failureSummary])])).toEqual([]);
  const field = page.getByLabel("Поиск конкурса");
  await field.fill("физика");
  await expect(page.getByRole("heading",{name:"Ничего не найдено"})).toBeVisible();
  await page.getByRole("button",{name:"Сбросить фильтры"}).click();
  await field.fill("мост");
  await page.getByLabel("Класс",{exact:true}).selectOption("7");
  await expect(page.getByRole("heading",{name:"Ничего не найдено"})).toBeVisible();
  await page.getByLabel("Класс",{exact:true}).selectOption("10");
  await page.getByRole("button",{name:"Условия конкурса"}).click();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
  await page.getByText("Мята",{exact:true}).click();
  await page.getByRole("button",{name:"Включить тёмную тему"}).click();
  await expect(page.getByRole("radio",{name:"Хвоя + мята"})).toBeChecked();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const mode of ["no-webgl","reduced-motion"]) test("CSS fallback " + mode, async ({page})=>{
  test.skip(production);
  if(mode==="no-webgl") await page.addInitScript(()=>{
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind:string,...args:unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(original,this,[kind,...args]);
    } as typeof original;
  });
  else await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:390,height:844});
  await page.goto(route+"?palette=mint&theme=dark");
  await expect(page.locator(".ds[data-ready=true]")).toHaveAttribute("data-theme","dark");
  await expect(page.locator("[data-glass-ready]")).toHaveCount(0);
  await expect(page.getByRole("switch")).toBeDisabled();
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked","false");
  await expect(page.getByRole("heading",{name:"Мост будущего"})).toBeVisible();
  await shot(page,mode);
  await page.getByRole("button",{name:"Условия конкурса"}).click();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
});
