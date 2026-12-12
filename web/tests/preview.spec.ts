import {test, expect} from "@playwright/test";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import {AxeBuilder} from "@axe-core/playwright";
import type {Snapshot} from "../../scripts/catalog";

test.skip(process.env.CONTESTS_MODE !== "preview","Use an explicit local preview build.");
const snapshot = () => JSON.parse(readFileSync(".data/catalog.json","utf8")) as Snapshot;

for(const mobile of [false,true]) test("real snapshot " + (mobile ? "mobile" : "desktop"),async ({page})=>{
  const kind = mobile ? "mobile" : "desktop";
  await page.setViewportSize(mobile ? {width:360,height:800} : {width:1440,height:960});
  const errors: string[] = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  const data = snapshot();
  await expect(page.getByRole("article")).toHaveCount(data.contests.length);
  await expect(page.locator('meta[name=contests-run-id]')).toHaveAttribute("content",data.runId);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute("content",/noindex/);
  const capture = async (label: string, fullPage = false) => {
    await page.evaluate(()=>document.fonts.ready);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if(process.env.CONTESTS_CAPTURE) await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE, "live-"+kind+"-"+label+".png"),fullPage});
  };
  await capture("catalog");
  await page.getByRole("article").first().getByRole("link").first().click();
  await expect(page.getByRole("heading",{level:1})).toBeVisible();
  await capture("details", true);
  expect(errors).toEqual([]);
});

test("live filters, university, topic, URL, back and reset at 360px", async ({page}) => {
  const data = snapshot();
  await page.setViewportSize({width:360,height:800});
  await page.goto("/");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  const violations = (await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
  expect.soft(violations.map(v => [v.id,v.nodes.slice(0,1).map(n => [n.target, n.failureSummary])])).toEqual([]);
  const cards = page.getByRole("article");
  const search = page.getByLabel("Поиск",{exact:true});
  await search.fill("несуществующийпоисковыйзапрос987654321");
  await expect(cards).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Ничего не найдено"})).toBeVisible();
  await page.getByRole("button",{name:"Сбросить фильтры"}).click();
  await expect(cards).toHaveCount(data.contests.length);
  for (const [label,types] of [["Доп. баллы",["points"]],["БВИ или 100",["bvi","ege100"]]] as const) {
    await page.getByRole("combobox",{name:"Льгота"}).click();
    await page.getByRole("option",{name:label,exact:true}).click();
    const expected = data.contests.filter(c=>c.benefits.some(b=>types.some(t=>t===b.type)));
    await expect(cards).toHaveCount(expected.length);
    for (const c of expected) await expect(page.getByRole("heading",{name:c.title,exact:true})).toBeVisible();
  }
  await page.getByRole("button",{name:"Сбросить фильтры"}).click();
  const example = data.contests.find(c=>c.universities.length && c.sections.length);
  if (!example) return;
  await expect(page.getByPlaceholder("Название, направление")).toBeVisible();
  await page.getByRole("combobox",{name:"Вуз",exact:true}).click();
  await page.getByRole("option",{name:example.universities[0].name,exact:true}).click();
  const profile = page.getByLabel("Профиль",{exact:true});
  await profile.fill(example.sections[0].name.slice(0,30));
  await search.fill(example.title);
  await expect(page.getByRole("heading",{name:example.title,exact:true})).toBeVisible();
  await expect(page).toHaveURL(/university=/);
  await expect(page).toHaveURL(/profile=/);
  await page.getByRole("combobox",{name:"Сортировка"}).click();
  await page.getByRole("option",{name:"Ближайший срок"}).click();
  await expect(page).toHaveURL(/sort=date/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("heading",{name:example.title,exact:true}).getByRole("link").click();
  await expect(page.getByRole("heading",{level:1})).toHaveText(example.title);
  await page.goBack();
  await expect(search).toHaveValue(example.title);
  await expect(profile).toHaveValue(example.sections[0].name.slice(0,30));
  await page.getByRole("button",{name:"Сбросить фильтры"}).click();
  await expect(cards).toHaveCount(data.contests.length);
  await expect(page).toHaveURL(/\/$/);
});

test("no JS: each detail route, sources and HTTP 404", async ({browser,baseURL}) => {
  const page = await browser.newPage({baseURL, javaScriptEnabled:false, viewport:{width:360,height:800}});
  const data = snapshot();
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.getByRole("article")).toHaveCount(data.contests.length);
  for (const card of data.contests) {
    expect((await page.goto("/contests/"+card.id+"/"))?.status()).toBe(200);
    await expect(page.getByRole("heading",{level:1})).toHaveText(card.title);
    await expect(page.getByRole("heading",{name:"Что даёт диплом"})).toBeVisible();
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content",/noindex/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect((await page.goto("/sources/"))?.status()).toBe(200);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await page.goto("/contests/unknown-test-route/"))?.status()).toBe(404);
  await page.close();
});
