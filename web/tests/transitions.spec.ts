import {test, expect, type Locator, type Page} from "@playwright/test";
import {keys} from "../src/design-system/tokens";

type Probe = {viewTransitions:number; popup:{items:number; out:number; open:boolean; closing:boolean}[]};
type TestWindow = Window & {motionProbe:Probe};

async function watch(page:Page) {
  const errors:string[] = [];
  page.on("pageerror",err=>errors.push(err.message));
  page.on("console",msg=>{ if(msg.type()==="error") errors.push(msg.text()); });
  await page.addInitScript(()=>{
    const trace:Probe = {viewTransitions:0,popup:[]};
    (window as TestWindow).motionProbe = trace;
    const vt=document.startViewTransition;
    if(vt) Object.defineProperty(document,"startViewTransition",{value:(...args:Parameters<typeof vt>)=>{
      trace.viewTransitions++;
      return vt.apply(document,args);
    }});
    // Observe the actual morph/show frames of the vendor popup, not a feature flag.
    new MutationObserver(records=>{
      for(const {target} of records) {
        if(!(target instanceof HTMLElement) || !target.matches("[data-glass-popup]")) continue;
        const row={
          items:Number(target.style.getPropertyValue("--glass-items")),
          out:Number(target.style.getPropertyValue("--glass-out")),
          open:target.hasAttribute("data-open"),
          closing:target.hasAttribute("data-ending-style"),
        };
        if(trace.popup.length<300) trace.popup.push(row);
      }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:["style","data-open","data-ending-style"]});
  });
  return errors;
}

async function nativePage(page:Page) {
  const state = await page.evaluate(()=>{
    const trace=(window as TestWindow).motionProbe;
    return {
      calls:trace.viewTransitions,
      sweep:performance.getEntriesByType("resource").some(e=>/glass-sweep|glass-wave|glass-gather/.test(new URL(e.name).pathname)),
      pageAnimation:document.getAnimations().some(animation=>{
        const target=animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        return target?.matches("html,body,main,.masthead,.page-ambient,.live-results,.live-card,.detail-intro,.sources");
      }),
      css:getComputedStyle(document.documentElement).scrollBehavior,
      width:document.documentElement.scrollWidth,
      viewport:innerWidth,
    }
  });
  expect(state.calls).toBe(0);
  expect(state.sweep).toBe(false);
  expect(state.pageAnimation).toBe(false);
  expect(state.css).toBe("auto");
  expect(state.width).toBeLessThanOrEqual(state.viewport);
  await expect(page.locator("canvas[data-sweep-band], [data-sweep], .sweep-glaze, link[rel=expect]")).toHaveCount(0);
}

async function pixels(node:Locator) {
  return node.evaluate(el=>{
    const canvas=el.querySelector<HTMLCanvasElement>(":scope > canvas")!;
    const b=el.getBoundingClientRect();
    const ctx=canvas.getContext("2d")!;
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const center=Array.from(ctx.getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data);
    let hash=2166136261;
    for(const n of data) hash=Math.imul(hash^n,16777619)>>>0;
    return {hash,center,width:canvas.width,height:canvas.height,box:[b.x,b.y,b.width,b.height],scale:getComputedStyle(el).scale};
  });
}
const bitmap = ({hash,width,height}:Awaited<ReturnType<typeof pixels>>) => ({hash,width,height});

for(const palette of keys) for(const theme of ["dark","light"] as const) {
  test("same button rim; local glass springs keep card fixed: "+palette+" "+theme,async({page},info)=>{
    const errors=await watch(page);
    await page.setViewportSize(theme==="dark"?{width:1280,height:840}:{width:360,height:800});
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.goto("/design-system/?palette="+palette+"&theme="+theme);
    test.skip(!await page.evaluate(()=>!!document.createElement("canvas").getContext("webgl2")),
      "Optical parity requires WebGL2.");
    const pair = page.locator(".rim-parity");
    const button=pair.getByRole("button",{name:"Кнопка"});
    const card=pair.locator(".rim-sample").last();
    await pair.scrollIntoViewIfNeeded();
    await expect(button).toHaveAttribute("data-glass-ready","");
    await expect(card).toHaveAttribute("data-glass-ready","");
    const beforeButton=await pixels(button), beforeCard=await pixels(card);
    expect(bitmap(beforeCard)).toEqual(bitmap(beforeButton));
    await pair.screenshot({path:info.outputPath("rest.png")});
    // The original Button now has its actual hover/press spring again.
    await button.hover();
    await expect.poll(async()=> (await pixels(button)).hash).not.toBe(beforeButton.hash);
    await expect.poll(async()=>Number((await pixels(button)).scale)).toBeCloseTo(1.04,2);
    await pair.screenshot({path:info.outputPath("button-hover.png")});
    // The card's glass changes using the same optical profile; its content does not swell.
    await card.hover();
    await expect.poll(async()=> (await pixels(card)).hash).not.toBe(beforeCard.hash);
    const hoverCard=await pixels(card);
    expect(hoverCard.box).toEqual(beforeCard.box);
    expect(hoverCard.scale).toBe(beforeCard.scale);
    expect(Math.max(...hoverCard.center.map((v,i)=>Math.abs(v-beforeCard.center[i])))).toBeLessThan(32);
    await pair.screenshot({path:info.outputPath("card-hover.png")});
    await expect.poll(async()=>bitmap(await pixels(button))).toEqual(bitmap(beforeButton));
    await page.mouse.move(14,150);
    await expect.poll(async()=>bitmap(await pixels(card))).toEqual(bitmap(beforeCard));
    await nativePage(page);
    expect(errors).toEqual([]);
  });
}

test("actual GlassSelect pointer morph and close; next page and Back have no transitions",async({page})=>{
  test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public catalogue.");
  const errors=await watch(page);
  await page.goto("/?grade=11&sort=date");
  await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
  const grade=page.getByRole("combobox",{name:"Класс"});
  const list=page.getByRole("listbox");
  const trace=()=>page.evaluate(()=> (window as TestWindow).motionProbe.popup);
  await grade.click();
  await expect(list).toBeVisible();
  await expect(list.locator("..")).not.toHaveAttribute("data-glass-off","");
  await expect.poll(async()=>(await trace()).filter(f=>f.open&&f.items>0&&f.items<.3).length).toBeGreaterThan(0);
  await expect(page.locator("[data-glass-popup][data-glass-arriving]")).toHaveCount(0);
  await expect(list).toHaveCSS("opacity","1");
  // Select with a pointer so the close uses motion; keyboard deliberately snaps.
  await page.getByRole("option",{name:"11 класс",exact:true}).click();
  await expect.poll(async()=>(await trace()).some(f=>f.closing&&f.out>0&&f.out<1)).toBe(true);
  await expect(list).toBeHidden();
  await expect(grade).toBeFocused();
  await nativePage(page);
  const card=page.locator(".live-card").last();
  const id=await card.getAttribute("data-contest-id");
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("link").press("Enter");
  await expect(page.locator(".detail-intro")).toHaveAttribute("data-detail-id",id!);
  await nativePage(page);
  await page.goBack();
  await expect(page).toHaveURL(/grade=11&sort=date$/);
  await expect(card).toBeInViewport();
  await nativePage(page);
  await page.locator(".nav-sources").press("Enter");
  await expect(page.locator(".source-sheet").first()).toBeVisible();
  await nativePage(page);
  expect(errors).toEqual([]);
});

test("reduced motion snaps the local glass, not the keyboard focus",async({page})=>{
  test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public catalogue.");
  const errors=await watch(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const grade=page.getByRole("combobox",{name:"Класс"});
  await grade.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.getByRole("listbox")).toHaveCSS("opacity","1");
  const samples=await page.evaluate(()=> (window as TestWindow).motionProbe.popup);
  expect(samples.some(f=>f.items>0&&f.items<.3)).toBe(false);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/grade=11/);
  await expect(grade).toBeFocused();
  await expect(page.locator(".live-card canvas")).toHaveCount(0);
  await nativePage(page);
  expect(errors).toEqual([]);
});

test("CSS-only edges still highlight on hover without WebGL2",async({page})=>{
  await watch(page);
  await page.addInitScript(()=>{
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind:string,...args:unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(original,this,[kind,...args]);
    } as typeof original;
  });
  await page.goto("/design-system/?theme=light&palette=coral");
  const pair=page.locator(".rim-parity");
  await expect(pair.locator("[data-glass-ready]")).toHaveCount(0);
  const a=pair.getByRole("button"), b=pair.locator("article");
  const edge=(x:Locator)=>x.evaluate(node=>getComputedStyle(node).boxShadow);
  const rest=await edge(a);
  expect(await edge(b)).toBe(rest);
  await a.hover();
  const hover=await edge(a);
  expect(hover).not.toBe(rest);
  await b.hover();
  expect(await edge(b)).toBe(hover);
  await nativePage(page);
});
