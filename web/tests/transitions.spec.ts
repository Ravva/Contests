import {test, expect, type Page} from "@playwright/test";

test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public catalogue.");
type Trace = {
  swap:boolean; reveal:boolean; done:boolean; error?:string;
  animation:{name:string; pseudo:string; duration:number}[];
};
type TestWindow = Window & {trace?:Trace};
async function observe(page:Page) {
  await page.addInitScript(()=>{
    window.addEventListener("pageswap",event=>{
      sessionStorage.setItem("route:swap",String(!!(event as PageSwapEvent).viewTransition));
    });
    window.addEventListener("pagereveal",event=>{
      const vt=(event as PageRevealEvent).viewTransition;
      const trace:Trace={swap:sessionStorage.getItem("route:swap")==="true",reveal:!!vt,
        animation:[],done:!vt};
      (window as TestWindow).trace=trace;
      if(!vt) return;
      vt.ready.then(()=>{
        for(const a of document.getAnimations()) {
          const effect=a.effect as KeyframeEffect;
          if (!effect?.pseudoElement?.includes("::view-transition")) continue;
          trace.animation.push({name:(a as CSSAnimation).animationName,pseudo:effect.pseudoElement,
            duration:Number(effect.getTiming().duration)});
        }
      },error=>{trace.error=error.name;});
      vt.finished.then(()=>{trace.done=true;});
    });
  });
}
async function check(page:Page,mode:"contest-card"|"nav-pill"|"skip"|"off") {
  await page.waitForFunction(()=>(window as TestWindow).trace?.done===true,undefined,{timeout:5000});
  const trace = await page.evaluate(()=>(window as TestWindow).trace!);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(page.locator('[style*="view-transition-name"]')).toHaveCount(0);
  expect(trace.animation.some(a=>a.name?.includes("route-"))).toBe(false);
  if(mode==="skip"||mode==="off"){
    expect(trace.animation).toEqual([]);
    if(mode==="off"){
      expect(trace.swap).toBe(false);
      expect(trace.reveal).toBe(false);
    }
    return;
  }
  expect(trace.error).toBeUndefined();
  expect(trace.swap).toBe(true);
  expect(trace.reveal).toBe(true);
  // Only the requested element moves, never the root, bar, or unselected cards.
  const list=trace.animation.map(a=>a.pseudo).sort();
  expect(list).toEqual(mode==="contest-card"?[
    "::view-transition-group(contest-card)",
    "::view-transition-new(contest-card)",
    "::view-transition-old(contest-card)",
  ]:["::view-transition-group(nav-pill)"]);
  expect(trace.animation.map(a=>a.duration)).toEqual(mode==="contest-card"?[300,300,300]:[235]);
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).viewTransitionName)).toBe("none");
}
for (const mobile of [false,true]) test("shared card and mint tab "+(mobile?"mobile":"desktop"),async ({page})=>{
  await observe(page);
  await page.setViewportSize(mobile?{width:360,height:800}:{width:1440,height:960});
  await page.emulateMedia({reducedMotion:"no-preference",colorScheme:mobile?"dark":"light"});
  if (!mobile) await page.addInitScript(()=>localStorage.setItem("contests-theme","light"));
  await page.goto("/");
  await expect(page.locator("section[data-hydrated=true]")).toBeVisible();
  const supported=await page.evaluate(()=>"CSSViewTransitionRule" in window && "navigation" in window);
  const card=page.locator(".live-card").first();
  const id=await card.getAttribute("data-contest-id");
  await card.evaluate(c=>c.scrollIntoView({block:"center",behavior:"instant"}));
  await card.getByRole("link").click();
  await page.waitForURL(/\/contests\//);
  await check(page,supported?"contest-card":"off");
  await expect(page.locator(".detail-intro")).toHaveAttribute("data-detail-id",id!);
  const detail=page.url();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await check(page,supported?"contest-card":"off");
  await expect(card).toBeInViewport();
  await page.goForward();
  await expect(page).toHaveURL(detail);
  await check(page,supported?"contest-card":"off");
  await page.getByRole("link",{name:"Перейти к содержанию"}).press("Enter");
  await expect(page).toHaveURL(/#content$/);
  await expect(page.locator("main")).toBeVisible();
  await page.goto("/?grade=11&sort=date");
  await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
  await page.locator(".nav-sources").press("Enter");
  await page.waitForURL(/\/sources\//);
  await check(page,supported?"nav-pill":"off");
  await expect(page.locator("html")).toHaveAttribute("data-theme",mobile?"dark":"light");
  await page.goBack();
  await expect(page).toHaveURL(/grade=11&sort=date$/);
  await check(page,supported?"nav-pill":"off");
  await expect(page.getByRole("combobox",{name:"Сортировка"})).toContainText("Ближайший срок");
  await card.getByRole("link").click();
  await page.waitForURL(/\/contests\//);
  await check(page,supported?"contest-card":"off");
  await page.goBack();
  await expect(page).toHaveURL(/grade=11&sort=date$/);
  await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
  await expect(page.getByRole("combobox",{name:"Сортировка"})).toContainText("Ближайший срок");
});
test("no orphan animation on an offscreen card or on sources to detail", async ({page})=>{
  await observe(page);
  await page.goto("/");
  const last = page.locator(".live-card").last();
  await expect(last).not.toBeInViewport();
  await last.locator("a").evaluate(a=>a.click());
  await page.waitForURL(/\/contests\//);
  await check(page,"skip");
  await page.locator(".nav-sources").click();
  await page.waitForURL(/\/sources\//);
  await check(page,"skip");
  await page.locator(".sources h2 a").first().click();
  await page.waitForURL(/\/contests\//);
  await check(page,"skip");
});
for(const quiet of ["reduced motion","forced colors"]) test(quiet+" disables both transitions",async ({page})=>{
  await observe(page);
  await page.emulateMedia(quiet==="reduced motion"?{reducedMotion:"reduce"}:{forcedColors:"active"});
  await page.goto("/");
  await page.locator(".live-card").first().getByRole("link").click();
  await page.waitForURL(/\/contests\//);
  await check(page,"off");
  await page.goBack();
  await check(page,"off");
  await page.locator(".nav-sources").click();
  await page.waitForURL(/\/sources\//);
  await check(page,"off");
});
