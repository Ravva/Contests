import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { resolve } from "node:path";

test.skip(["preview","production","live"].includes(process.env.CONTESTS_MODE ?? ""), "Synthetic fixture only.");
const detail = "/contests/demo-bridge/";
const title = "Мост будущего";

async function capture(page: Page, name: string) {
  if (!process.env.CONTESTS_CAPTURE) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path: resolve(process.env.CONTESTS_CAPTURE, name + ".png"), fullPage: true});
}
async function fit(page: Page) {
  const overflow = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= innerWidth) return [];
    return Array.from(document.querySelectorAll("*")).filter(e => e.getBoundingClientRect().right > innerWidth)
      .map(e => e.tagName + " " + e.className + " " + e.getBoundingClientRect().right).slice(0, 10);
  });
  expect(overflow).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}
for (const mode of ["desktop", "mobile", "fallback"] as const) {
  test("catalogue, filters, reset and back: " + mode, async ({page}) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize(mode === "desktop" ? {width: 1360, height: 900} : {width: 360, height: 800});
    if (mode === "fallback") {
      await page.emulateMedia({reducedMotion:"reduce", colorScheme:"dark"});
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind: string, ...args: unknown[]) {
          if (kind.startsWith("webgl")) return null;
          return Reflect.apply(original, this, [kind,...args]);
        } as typeof original;
      });
    }
    await page.goto("/");
    await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
    const search = page.getByLabel("Поиск", {exact:true});
    await expect(search).toHaveCount(1);
    await expect(page.getByRole("heading",{name:title})).toBeVisible();
    await fit(page);
    await capture(page, mode);
    const violations = (await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
    expect.soft(violations.map(v => [v.id,v.nodes.map(n => [n.target, n.failureSummary])])).toEqual([]);
    await search.fill("мОСТ");
    await expect(page.getByRole("article")).toHaveCount(1);
    await search.fill("другое");
    await expect(page.getByRole("heading", {name:"Ничего не найдено"})).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
    await page.getByRole("button", {name:"Сбросить фильтры"}).click();
    await expect(search).toHaveValue("");
    await page.getByRole("combobox",{name:"Класс"}).click();
    await page.getByRole("option",{name:"7 класс",exact:true}).click();
    await expect(page.getByRole("article")).toHaveCount(0);
    await page.getByRole("combobox",{name:"Класс"}).click();
    await page.getByRole("option",{name:"8 класс",exact:true}).click();
    await expect(page.getByRole("article")).toHaveCount(1);
    // Finish dismissing the grade popup before typing. Its delayed focus
    // return can otherwise steal Playwright's synthetic fill in CSS mode.
    await expect(page.getByRole("listbox")).toBeHidden();
    await search.click();
    await expect(search).toBeFocused();
    await search.fill("пролет");
    await expect(search).toHaveValue("пролет");
    await expect(page).toHaveURL(/[?&]q=/);
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(page).toHaveURL(/grade=8/);
    await page.getByRole("link",{name:"Условия конкурса"}).click();
    await expect(page).toHaveURL(new RegExp(detail + "$"));
    await expect(page.getByRole("heading",{level:1})).toHaveText(title);
    await fit(page);
    await capture(page, mode + "-detail");
    await page.goBack();
    await expect(search).toHaveValue("пролет");
    await expect(page.getByRole("article")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

test("pre-rendered HTML with JS disabled; unknown id is 404", async ({browser,baseURL}) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled:false, viewport:{width:360,height:800}});
  const r = await page.goto(detail);
  expect(r?.status()).toBe(200);
  await expect(page.getByRole("heading", {level:1})).toHaveText(title);
  await expect(page.getByText("Что даёт диплом")).toBeVisible();
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.getByRole("heading",{name:title})).toBeVisible();
  expect((await page.goto("/contests/missing/"))?.status()).toBe(404);
  await page.close();
});
