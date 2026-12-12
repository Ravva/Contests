import {test, expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import type {Snapshot} from "../../scripts/catalog";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires public preview.");
for(const mobile of [false,true]) test("navigation, sorting, catalogue review: "+(mobile?"mobile":"desktop"), async({page})=>{
  const data = JSON.parse(readFileSync(".data/catalog.json","utf8")) as Snapshot;
  const day = new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Moscow"}).format(new Date(data.generatedAt));
  const latest = data.contests.map(c=>c.verifiedAt).filter(iso=>iso&&iso<=day&&Number.isFinite(Date.parse(iso))).sort().at(-1);
  const review = async () => {
    await expect(page.locator("main")).not.toContainText(/Сверка:|Дата сверки в каталоге:/);
    await expect(page.locator("footer .verification")).toHaveCount(1);
    if(latest) {
      await expect(page.locator("footer time")).toHaveCount(1);
      await expect(page.locator("footer time")).toHaveAttribute("datetime",latest);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  const capture = async (label:string)=>{
    if(!process.env.CONTESTS_CAPTURE)return;
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE,"shell-"+(mobile?"mobile-":"desktop-")+label+".png")});
  };
  await page.setViewportSize(mobile?{width:360,height:800}:{width:1440,height:960});
  await page.emulateMedia({colorScheme:mobile?"dark":"light"});
  await page.goto("/");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  await review();
  await expect(page.getByRole("link",{name:"Конкурсы",exact:true})).toHaveAttribute("aria-current","page");
  const sort = page.getByRole("combobox",{name:"Сортировка",exact:true});
  await expect(sort).toContainText("По значимости");
  const ids = ()=>page.locator("[data-contest-id]").evaluateAll(cards=>cards.map(c=>c.getAttribute("data-contest-id")));
  const initial = await ids();
  await capture("home");
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCSS("scrollbar-width","thin");
  await expect(page.getByRole("listbox").getByRole("option")).toHaveText(["По значимости","Ближайший срок"]);
  await page.locator("[data-glass-popup][data-glass-arriving]").waitFor({state:"detached"});
  await capture("sort");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/sort=date/);
  const next = new Map(data.contests.map(c=>[c.id,c.stages.map(s=>s.applicationDeadlineIso).filter(d=>d>=day).sort()[0]||"z"]));
  const expected = [...initial].sort((a,b)=>next.get(a!)!.localeCompare(next.get(b!)!));
  expect(await ids()).toEqual(expected);
  await page.reload();
  await expect(sort).toContainText("Ближайший срок");
  expect(await ids()).toEqual(expected);
  await page.getByRole("article").first().getByRole("link").click();
  await review();
  await page.goBack();
  await expect(sort).toContainText("Ближайший срок");
  await sort.click();
  await page.getByRole("option",{name:"По значимости"}).click();
  await expect(page).not.toHaveURL(/sort=/);
  expect(await ids()).toEqual(initial);
  await page.locator("footer").scrollIntoViewIfNeeded();
  expect(await page.locator(".masthead").evaluate(e=>e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
  await capture("footer");
  await page.getByRole("link",{name:"Источники",exact:true}).click();
  await expect(page.getByRole("link",{name:"Источники",exact:true})).toHaveAttribute("aria-current","page");
  await review();
  expect((await page.goto("/contests/missing-id/"))?.status()).toBe(404);
  await review();
});
