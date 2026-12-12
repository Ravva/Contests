import {test, expect} from "@playwright/test";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import type {Snapshot} from "../../scripts/catalog";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires public preview.");
const labels = ["Все классы","7 класс","8 класс","9 класс","10 класс","11 класс"];
for (const mobile of [false,true]) test("grade menu + obsolete URL: "+(mobile?"mobile":"desktop"),async ({page})=>{
  const data = JSON.parse(readFileSync(".data/catalog.json","utf8")) as Snapshot;
  await page.setViewportSize(mobile?{width:360,height:430}:{width:1400,height:940});
  await page.emulateMedia({colorScheme:mobile?"dark":"light"});
  if (!mobile) await page.addInitScript(()=>localStorage.setItem("contests-theme","light"));
  await page.goto("/?grade=6&sort=date#content");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  await expect(page).toHaveURL(/\/\?sort=date#content$/);
  const trigger = page.getByRole("combobox",{name:"Класс"});
  const list = page.getByRole("listbox");
  const cards = page.getByRole("article");
  await expect(trigger).toContainText(labels[0]);
  await expect(cards).toHaveCount(data.contests.length);
  await trigger.click();
  await expect(list.getByRole("option")).toHaveText(labels);
  await expect(list).toHaveCSS("overflow-y","auto");
  await expect(list).toHaveCSS("scrollbar-width","thin");
  const state = await list.evaluate(node=>({
    color:getComputedStyle(node).scrollbarColor,
    scroll:node.scrollHeight>node.clientHeight,
  }));
  expect(state.color).toContain(mobile?"rgb(128, 247, 208)":"rgb(9, 98, 74)");
  expect(state.scroll).toBe(mobile);
  if(mobile){
    await list.hover();
    await page.mouse.wheel(0,100);
    await expect.poll(()=>list.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  }
  if(process.env.CONTESTS_CAPTURE) await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE,mobile?"grade-mobile.png":"grade-desktop.png")});
  await page.getByRole("option",{name:"7 класс",exact:true}).click();
  await expect(page).toHaveURL(/grade=7/);
  await expect(cards).toHaveCount(data.contests.filter(c=>c.grades.includes(7)).length);
  await trigger.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/grade=11/);
  await expect(cards).toHaveCount(data.contests.filter(c=>c.grades.includes(11)).length);
  await page.reload();
  await expect(trigger).toContainText("11 класс");
  await trigger.click();
  await page.getByRole("option",{name:"Все классы",exact:true}).click();
  await expect(cards).toHaveCount(data.contests.length);
  await expect(page).not.toHaveURL(/grade=/);
  await page.getByRole("combobox",{name:"Льгота"}).click();
  await expect(list).toHaveCSS("scrollbar-width","auto");
});
