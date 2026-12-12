import {test, expect, type Page} from "@playwright/test";
import {AxeBuilder} from "@axe-core/playwright";
import {resolve} from "node:path";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public preview snapshot.");
async function capture(page:Page,name:string) {
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if(process.env.CONTESTS_CAPTURE) await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE,name+".png")});
}
for(const mobile of [false,true]) test("mint switch, route persistence and glass cap "+(mobile?"mobile":"desktop"),async ({page})=>{
  const errors:string[] = [];
  page.on("pageerror",err=>errors.push(err.message));
  await page.setViewportSize(mobile?{width:360,height:800}:{width:1440,height:960});
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/");
  const html = page.locator("html");
  const expectTheme = (name:string)=>expect(html).toHaveAttribute("data-theme",name);
  await expectTheme("dark");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  const graphics = await page.evaluate(()=>!!document.createElement("canvas").getContext("webgl2"));
  const type = mobile?"mobile":"desktop";
  for(const theme of ["light","dark"]) {
    const button = page.getByRole("button",{name:/^Включить (тёмную|светлую) тему$/});
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute("title",theme==="dark"?"Включить тёмную тему":"Включить светлую тему");
    await button.press(theme==="dark"?"Enter":"Space");
    await expect(button).toHaveAttribute("aria-label",theme==="dark"?"Включить светлую тему":"Включить тёмную тему");
    await expect(button.locator("svg:visible")).toHaveCount(1);
    await expectTheme(theme);
    if(graphics) await expect(page.locator(".live-card[data-glass-ready]").first()).toBeVisible();
    expect(await page.locator(".live-card > canvas").count()).toBeLessThanOrEqual(mobile?2:4);
    await capture(page,"mint-"+type+"-"+theme);
  }
  await page.emulateMedia({colorScheme:"light"});
  await page.reload();
  await expectTheme("dark");
  const problems = (await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
  expect.soft(problems.map(v=>[v.id,v.nodes.slice(0,1).map(n=>n.failureSummary)])).toEqual([]);
  await page.getByRole("article").first().getByRole("link").click();
  await expectTheme("dark");
  if(graphics) await expect(page.locator(".detail-optic[data-glass-ready]")).toBeVisible();
  await capture(page,"mint-detail-"+type+"-dark");
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await expectTheme("light");
  await capture(page,"mint-detail-"+type+"-light");
  await page.getByRole("link",{name:"Источники",exact:true}).click();
  await expectTheme("light");
  expect((await page.goto("/contests/missing-id/"))?.status()).toBe(404);
  await expectTheme("light");
  expect(errors).toEqual([]);
});

for (const mode of ["no-webgl","reduced-motion"]) test("static cards "+mode,async ({page})=>{
  if(mode==="no-webgl") await page.addInitScript(()=>{
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind:string,...args:unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(original,this,[kind,...args]);
    } as typeof original;
  });
  else await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:360,height:800});
  await page.goto("/");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await expect(page.locator(".live-card canvas")).toHaveCount(0);
  await page.getByRole("article").first().getByRole("link").click();
  await expect(page.getByRole("heading",{name:"Что даёт диплом"})).toBeVisible();
  await expect(page.locator(".detail-optic canvas")).toHaveCount(0);
  await capture(page,"mint-"+mode);
});
