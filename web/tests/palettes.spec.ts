import {test, expect} from "@playwright/test";
import {keys,palettes} from "../src/design-system/tokens";

for (const width of [1440,360]) test("all palettes and themes, keyboard and persistence at "+width, async({page})=>{
  const errors:string[] = [];
  page.on("pageerror",error=>errors.push(error.message));
  await page.setViewportSize({width,height:width===360?800:920});
  await page.emulateMedia({colorScheme:"light"});
  await page.goto("/?grade=11");
  const root = page.locator("html");
  const button = page.getByRole("button",{name:"Цветовая палитра"});
  const menu = page.getByRole("menu",{name:"Цветовая палитра"});
  const selected = menu.getByRole("menuitemradio",{checked:true});
  await expect(root).toHaveAttribute("data-theme","dark");
  await expect(root).toHaveAttribute("data-palette","mint");
  const icons = page.locator(".appearance-actions button.lg-glass.lg-button[data-icon=only]");
  await expect(icons).toHaveCount(2);
  await expect(page.locator(".appearance-actions [data-glass-host]")).toHaveCount(0);
  expect(await icons.evaluateAll(nodes=>nodes.map(el=>[el.clientWidth,el.clientHeight])))
    .toEqual(width===360?[[40,40],[40,40]]:[[44,44],[44,44]]);
  await button.press("Enter");
  await expect(menu.getByRole("menuitemradio")).toHaveText(keys.map(k=>palettes[k].title));
  await expect(selected).toBeFocused();
  await expect(selected).toHaveText("Хвоя + мята");
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitemradio",{name:"Слива + коралл"})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(root).toHaveAttribute("data-palette","mint");

  for (const scheme of ["dark","light"] as const) {
    if (scheme==="light") await page.getByRole("button",{name:"Включить светлую тему"}).click();
    for (const key of keys) {
      await button.press("Space");
      if (key==="amber") {
        await page.keyboard.press("Home");
        await page.keyboard.press("Enter");
      } else {
        await menu.getByRole("menuitemradio",{name:palettes[key].title}).click();
      }
      await expect(button).toBeFocused();
      await expect(root).toHaveAttribute("data-palette",key);
      await expect(root).toHaveAttribute("data-theme",scheme);
      await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
      await expect(page).toHaveURL(/grade=11/);
      expect(await root.evaluate(el=>getComputedStyle(el).getPropertyValue("--accent").trim().toUpperCase()))
        .toBe(palettes[key][scheme].accent);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
  await page.reload();
  await expect(root).toHaveAttribute("data-palette","coral");
  await expect(root).toHaveAttribute("data-theme","light");
  await page.getByRole("link",{name:"Источники",exact:true}).click();
  await expect(root).toHaveAttribute("data-palette","coral");
  await expect(root).toHaveAttribute("data-theme","light");
  await expect(page.locator(".crumbs a[data-glass-host]")).toHaveAttribute("href","/");
  await button.click();
  await page.getByRole("heading",{level:1}).click({position:{x:1,y:5}});
  await expect(menu).toBeHidden();
  expect(errors).toEqual([]);
});

test("forced colors and unavailable storage keep preferences usable",async({page})=>{
  await page.emulateMedia({forcedColors:"active"});
  await page.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new Error("blocked");}}));
  await page.goto("/");
  const button = page.getByRole("button",{name:"Цветовая палитра"});
  await button.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Space");
  await expect(page.locator("html")).toHaveAttribute("data-palette","coral");
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await expect(page.locator(".appearance-actions")).toHaveAttribute("data-glisse-refraction","off");
  await page.getByLabel("Поиск",{exact:true}).fill("заведомонеттакогоназвания786");
  await expect(page.locator(".empty .reset[data-glass-host]")).toBeVisible();
  await page.getByRole("button",{name:"Сбросить фильтры"}).press("Enter");
  await expect(page.getByLabel("Поиск",{exact:true})).toBeFocused();
});
