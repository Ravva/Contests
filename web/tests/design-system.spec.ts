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
  await expect(root).toHaveAttribute("data-palette","mint");
  const graphics = await page.evaluate(()=>!!document.createElement("canvas").getContext("webgl2"));
  for (const scheme of ["dark","light"]) {
    if(scheme==="light") await page.getByRole("button",{name:"Включить светлую тему"}).click();
    await expect(page.getByRole("button",{name:scheme==="light"?"Включить тёмную тему":"Включить светлую тему"})).toHaveCount(1);
    for (const key of keys) {
      await page.getByText(palettes[key].title,{exact:true}).click();
      await expect(root).toHaveAttribute("data-palette",key);
      await expect(root).toHaveAttribute("data-theme",scheme);
      // Check the pixels the glass reads, not a CSS filter over a green source.
      const scenes = await page.locator("#compare .pair-scene > img").evaluateAll(async nodes=>{
        const [left,right] = nodes as HTMLImageElement[];
        await Promise.all([left.decode(),right.decode()]);
        const canvas = document.createElement("canvas");
        canvas.width=64; canvas.height=48;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(left,0,0,64,48);
        const pixels = ctx.getImageData(0,0,64,48).data;
        let green=0, opaque=0;
        for(let i=0;i<pixels.length;i+=4) {
          if (pixels[i+1]>pixels[i]+8 && pixels[i+1]>pixels[i+2]+3) green++;
          if (pixels[i+3]===255) opaque++;
        }
        return {identical:left.currentSrc===right.currentSrc,opaque,green};
      });
      expect(scenes.identical).toBe(true);
      expect(scenes.opaque).toBe(64*48);
      expect(scenes.green>0).toBe(key==="mint");
      if (graphics) await expect(page.locator(".ds-scene [data-glass-ready]")).toHaveCount(1);
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await shot(page,key+"-"+scheme);
    }
  }
  await page.reload();
  await expect(root).toHaveAttribute("data-palette","coral");
  await expect(root).toHaveAttribute("data-theme","light");
  if(graphics) {
    await page.getByRole("switch",{name:"Liquid Glass"}).click();
    await expect(page.locator(".ds-scene [data-glass-ready]")).toHaveCount(0);
    await expect(page).toHaveURL(/glass=off/);
  }
  expect(errors).toEqual([]);
});

test("working catalogue components, intersection and local presets at 360",async ({page})=>{
  test.skip(production);
  await page.setViewportSize({width:360,height:800});
  await page.goto(route);
  await expect(page.locator(".lab[data-ready=true]")).toBeVisible();
  await shot(page,"mobile");
  const violations = (await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
  expect.soft(violations.map(v=>[v.id,v.nodes.slice(0,1).map(n=>[n.target,n.failureSummary])])).toEqual([]);
  const ui = page.locator("#components");
  const cards = ui.locator(".live-card");
  const field = ui.getByLabel("Поиск",{exact:true});
  const profile = ui.getByLabel("Профиль",{exact:true});
  const select = (name:string)=>ui.getByRole("combobox",{name,exact:true});
  await expect(cards).toHaveCount(2);
  await expect(ui.getByRole("combobox")).toHaveCount(4);
  await select("Сортировка").press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(cards.first()).toContainText("Орбита");
  await ui.getByRole("button",{name:"Заполнить"}).click();
  await expect(cards).toHaveCount(1);
  await expect(field).toHaveValue("Мост");
  await expect(profile).toHaveValue("Механика");
  await expect(select("Класс")).toContainText("10 класс");
  await expect(select("Льгота")).toContainText("Доп. баллы");
  await expect(select("Вуз")).toContainText("Условный технический университет");
  await ui.getByRole("button",{name:"Пустая выдача"}).click();
  await expect(cards).toHaveCount(0);
  await expect(ui.getByRole("heading",{name:"Ничего не найдено"})).toBeVisible();
  await ui.getByRole("button",{name:"Сбросить фильтры"}).click();
  await expect(cards).toHaveCount(2);
  await expect(field).toBeFocused();
  await field.fill("физика");
  await profile.fill("робот");
  for (const [label,choice] of [["Класс","7 класс"],["Льгота","БВИ или 100"],["Вуз","Учебный политехнический институт"]]) {
    await select(label).click();
    await page.getByRole("option",{name:choice,exact:true}).click();
  }
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Орбита");
  await expect(page).toHaveURL(route);
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await expect(profile).toHaveValue("робот");
  await expect(page).toHaveURL(/\/design-system\/\?palette=mint&theme=light/);
  await select("Вуз").press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(select("Вуз")).toBeFocused();
  await cards.getByRole("link").press("Enter");
  await expect(page.locator("#sample-orbit")).toBeVisible();
  await expect(page).toHaveURL(/#sample-orbit$/);
  await page.getByRole("link",{name:/К примерам/}).click();
  await expect(page.locator("#sample-orbit")).toBeHidden();
  await ui.getByRole("button",{name:"Сначала"}).click();
  await expect(cards).toHaveCount(2);
  await expect(page.getByRole("button",{name:"Приём завершён"})).toBeDisabled();
  await page.getByRole("link",{name:"Стекло",exact:true}).click();
  await page.getByRole("button",{name:"Условия конкурса"}).click();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
  await page.getByText("Мята",{exact:true}).click();
  await expect(page.getByRole("radio",{name:"Хвоя + мята"})).toBeChecked();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
  await shot(page,"mobile-light");
  await page.goto("/");
  await expect(page.locator('a[href*="design-system"]')).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
});

for (const width of [1440,360]) test("real glass controls: both themes, keyboard and toggle at "+width, async ({page})=>{
  test.skip(production);
  const unexpected:string[] = [];
  page.on("pageerror",err=>unexpected.push(err.message));
  page.on("request",r=>{
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin!==new URL(page.url()).origin && !r.isNavigationRequest())
      unexpected.push(r.url());
  });
  await page.setViewportSize({width,height:width>600?950:800});
  await page.goto(route+"#compare");
  await expect(page.locator(".lab[data-ready=true]")).toBeVisible();
  const pair = page.locator("#compare");
  const left = pair.getByRole("region",{name:"Liquid Glass UI"});
  const right = pair.getByRole("region",{name:"Glisse"});
  await expect(left.locator("[data-glass-host]")).toHaveCount(3);
  await expect(right.locator(".lg-glass")).toHaveCount(3);
  await expect(pair.locator(".pair-scene > img[src^='data:image/svg+xml,']")).toHaveCount(2);
  await expect(page.locator(".appearance-actions button.lg-button[data-icon=only]")).toHaveCount(2);
  await expect(pair.locator(".pair-card button")).toHaveCount(0);
  for (const scheme of ["dark","light"]) {
    if (scheme==="light") await page.getByRole("button",{name:"Включить светлую тему"}).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme",scheme);
    for (const column of [left,right]) {
      await expect(column.getByRole("heading",{name:"Мост будущего"})).toBeVisible();
      await expect(column.getByRole("button",{name:"Недоступно"})).toBeDisabled();
    }
    await shot(page,"compare-"+width+"-"+scheme);
    await left.getByRole("button",{name:"Условия"}).press("Enter");
    await expect(pair.locator("[aria-expanded=true]")).toHaveCount(2);
    await expect(pair.locator(".pair-more:visible")).toHaveCount(2);
    await expect(left.getByRole("button",{name:"Скрыть"})).toBeFocused();
    await right.getByRole("button",{name:"Скрыть"}).press("Space");
    await expect(pair.locator(".pair-more:visible")).toHaveCount(0);
    await expect(pair.locator("[aria-expanded=false]")).toHaveCount(2);
  }
  expect(unexpected).toEqual([]);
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
  await expect(page.locator(".ds-scene [data-glass-ready]")).toHaveCount(0);
  await expect(page.getByRole("switch")).toBeDisabled();
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked","false");
  await expect(page.locator(".appearance-actions")).toHaveAttribute("data-glisse-refraction","off");
  await page.locator(".palette-switch").press("Space");
  await expect(page.getByRole("menuitemradio",{checked:true})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".palette-switch")).toBeFocused();
  const pair = page.locator("#compare");
  await expect(pair.locator("[data-glass-ready]")).toHaveCount(0);
  await expect(pair.locator(".pair-card, button")).toHaveCount(6);
  expect(await pair.locator(".pair-card, button").evaluateAll(nodes=>
    nodes.every(node=>getComputedStyle(node).backdropFilter.includes("blur("))
  )).toBe(true);
  await pair.getByRole("button",{name:"Условия"}).first().click();
  await expect(pair.locator(".pair-more:visible")).toHaveCount(2);
  if(mode==="reduced-motion") expect(await pair.evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
  await pair.getByRole("button",{name:"Скрыть"}).last().click();
  await expect(pair.locator(".pair-more:visible")).toHaveCount(0);
  await expect(page.locator(".ds-scene").getByRole("heading",{name:"Мост будущего"})).toBeVisible();
  await shot(page,mode);
  await page.getByRole("button",{name:"Условия конкурса"}).click();
  await expect(page.getByText(/Нужны чертёж/)).toBeVisible();
});
