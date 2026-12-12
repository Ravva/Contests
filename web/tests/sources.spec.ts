import {test, expect} from "@playwright/test";
import {AxeBuilder} from "@axe-core/playwright";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import type {Snapshot} from "../../scripts/catalog";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires public preview.");
function expectedLinks() {
  const snapshot = JSON.parse(readFileSync(".data/catalog.json","utf8")) as Snapshot;
  return snapshot.contests.toSorted((a,b)=>(a.rank??Infinity)-(b.rank??Infinity) || a.title.localeCompare(b.title,"ru") || a.id.localeCompare(b.id,"en"))
    .map(c=>({
      contest:"/contests/"+c.id+"/",
      links:Array.from(new Set([c.officialUrl,...c.documents.map(d=>d.url),...c.universities.map(u=>u.rulesUrl)]
        .filter(url=>/^https?:\/\//i.test(url)).map(url=>new URL(url).href))),
    }));
}

for (const mobile of [false,true]) for (const scheme of ["light","dark"] as const) {
  const mode = (mobile?"mobile":"desktop")+"-"+scheme;
  test("sources presentation, links and accessibility: "+mode,async ({page})=>{
    await page.setViewportSize(mobile?{width:360,height:800}:{width:1440,height:960});
    await page.emulateMedia({colorScheme:scheme});
    await page.addInitScript(choice=>localStorage.setItem("contests-theme",choice),scheme);
    const capture = async (label:string) => {
      await page.evaluate(()=>document.fonts.ready);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if(process.env.CONTESTS_CAPTURE) await page.screenshot({path:resolve(process.env.CONTESTS_CAPTURE,label+"-"+mode+".png")});
    };
    await page.goto("/");
    await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
    if(await page.evaluate(()=>!!document.createElement("canvas").getContext("webgl2"))) {
      await expect(page.locator(".live-card[data-glass-ready]").first()).toBeVisible();
    }
    await capture("catalog");
    await page.getByRole("link",{name:"Источники",exact:true}).click();
    await expect(page.getByRole("heading",{level:1})).toHaveText("Источники и документы");
    await capture("sources");
    await expect(page.locator(".sources canvas")).toHaveCount(0);
    await expect(page.locator(".sources")).toHaveCSS("align-items","start");
    expect(await page.locator(".sources section").evaluateAll(groups=>groups.map(g=>({
      contest:g.querySelector("h2 a")!.getAttribute("href"),
      links:Array.from(g.querySelectorAll("ul a"),a=>a.getAttribute("href")),
    })))).toEqual(expectedLinks());
    const violations=(await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()).violations;
    expect(violations.map(v=>[v.id,v.nodes.slice(0,1).map(n=>n.failureSummary)])).toEqual([]);
    await page.locator(".sources h2 a").first().focus();
    await page.keyboard.press("Tab");
    await expect(page.locator(".sources ul a").first()).toBeFocused();
    expect(await page.locator(".sources ul a").first().evaluate(e=>e.getBoundingClientRect().top >
      document.querySelector(".masthead")!.getBoundingClientRect().bottom)).toBe(true);
  });
}
test("sources content persists without JS",async ({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,javaScriptEnabled:false,viewport:{width:360,height:800},colorScheme:"dark"});
  expect((await page.goto("/sources/"))?.status()).toBe(200);
  const links=expectedLinks();
  await expect(page.locator(".source-sheet")).toHaveCount(links.length);
  await expect(page.locator(".source-sheet ul a")).toHaveCount(links.reduce((n,g)=>n+g.links.length,0));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.close();
});
