import {test, expect, type Locator, type Page} from "@playwright/test";
import {keys} from "../src/design-system/tokens";

type Probe = {waapi:number; viewTransitions:number; css:string[]};
type TestWindow = Window & {motionProbe:Probe};

async function watch(page:Page) {
  const errors:string[] = [];
  page.on("pageerror",err=>errors.push(err.message));
  page.on("console",msg=>{ if(msg.type()==="error") errors.push(msg.text()); });
  await page.addInitScript(()=>{
    const trace:Probe = {waapi:0, viewTransitions:0, css:[]};
    (window as TestWindow).motionProbe = trace;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function(...args) {
      trace.waapi++;
      return animate.apply(this,args);
    };
    const vt = document.startViewTransition;
    if(vt) Object.defineProperty(document,"startViewTransition",{value:(...args:Parameters<typeof vt>)=>{
      trace.viewTransitions++;
      return vt.apply(document,args);
    }});
    for(const event of ["animationstart","transitionrun"]) addEventListener(event,e=>trace.css.push(e.type),true);
  });
  return errors;
}

async function still(page:Page) {
  const state = await page.evaluate(()=>{
    const trace = (window as TestWindow).motionProbe;
    return {
      trace,
      running:document.getAnimations().length,
      css:getComputedStyle(document.documentElement).scrollBehavior,
      width:document.documentElement.scrollWidth,
      viewport:innerWidth,
    }
  });
  expect(state.trace).toEqual({waapi:0,viewTransitions:0,css:[]});
  expect(state.running).toBe(0);
  expect(state.css).toBe("auto");
  expect(state.width).toBeLessThanOrEqual(state.viewport);
  await expect(page.locator("canvas[data-sweep-band], [data-sweep], .sweep-glaze, [data-glass-hold], [data-glass-arriving], [data-glass-letter], [data-morphing]")).toHaveCount(0);
}

async function pixels(node:Locator) {
  return node.evaluate(el=>{
    const canvas=el.querySelector<HTMLCanvasElement>(":scope > canvas")!;
    const b=el.getBoundingClientRect();
    const ctx=canvas.getContext("2d")!;
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const center=Array.from(ctx.getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data);
    // Include the actual silhouette, fringe/specular highlights and glass fill.
    let hash=2166136261;
    for(const n of data) hash=Math.imul(hash^n,16777619)>>>0;
    return {hash,center,width:canvas.width,height:canvas.height,box:[b.x,b.y,b.width,b.height],scale:getComputedStyle(el).scale};
  });
}
const bitmap = ({hash,width,height}:Awaited<ReturnType<typeof pixels>>) => ({hash,width,height});

for(const palette of keys) for(const theme of ["dark","light"] as const) {
  test("same actual edge, instant hover, no layout motion: "+palette+" "+theme,async({page},info)=>{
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
    await button.hover();
    await expect.poll(async()=> (await pixels(button)).hash).not.toBe(beforeButton.hash);
    const hoverButton=await pixels(button);
    // Hover changes the rim, not the material family or readability.
    expect(Math.max(...hoverButton.center.map((v,i)=>Math.abs(v-beforeButton.center[i])))).toBeLessThan(32);
    expect(hoverButton.box).toEqual(beforeButton.box);
    expect(hoverButton.scale).toBe(beforeButton.scale);
    // Hover never follows the mouse around the control. No secondary animation.
    await button.hover({position:{x:12,y:12}});
    await pair.screenshot({path:info.outputPath("button-hover.png")});
    expect(await pixels(button)).toEqual(hoverButton);
    await card.hover();
    await expect.poll(async()=> (await pixels(card)).hash).not.toBe(beforeCard.hash);
    const hoverCard=await pixels(card);
    expect(bitmap(hoverCard)).toEqual(bitmap(hoverButton));
    expect(hoverCard.box).toEqual(beforeCard.box);
    expect(hoverCard.scale).toBe(beforeCard.scale);
    await pair.screenshot({path:info.outputPath("card-hover.png")});
    expect(await pixels(card)).toEqual(hoverCard);
    await expect.poll(async()=>bitmap(await pixels(button))).toEqual(bitmap(beforeButton));
    await page.mouse.move(14,150);
    await expect.poll(async()=>bitmap(await pixels(card))).toEqual(bitmap(beforeCard));
    await still(page);
    expect(errors).toEqual([]);
  });
}

test("filters, theme, sorting, source links and history remain usable with zero animation",async({page})=>{
  test.skip(process.env.CONTESTS_MODE !== "preview","Requires the public catalogue.");
  const errors=await watch(page);
  await page.goto("/?grade=11&sort=date");
  await expect(page.getByRole("combobox",{name:"Класс"})).toContainText("11 класс");
  await page.getByRole("button",{name:"Включить светлую тему"}).click();
  await page.getByRole("button",{name:"Цветовая палитра"}).click();
  await page.getByRole("menuitemradio",{name:"Слива + коралл"}).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-palette","coral");
  const search=page.getByRole("textbox",{name:"Поиск"});
  await search.fill("несуществующий запрос");
  await expect(page.getByRole("heading",{name:"Ничего не найдено"})).toBeVisible();
  await page.getByRole("button",{name:"Очистить поиск"}).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  const grade=page.getByRole("combobox",{name:"Класс"});
  await grade.click();
  const list=page.getByRole("listbox");
  await expect(list).toBeVisible();
  await expect(list).toHaveCSS("opacity","1");
  await still(page);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(grade).toBeFocused();
  const card=page.locator(".live-card").last();
  const id=await card.getAttribute("data-contest-id");
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("link").press("Enter");
  await expect(page.locator(".detail-intro")).toHaveAttribute("data-detail-id",id!);
  await still(page);
  await page.goBack();
  await expect(page).toHaveURL(/grade=11&sort=date$/);
  await expect(card).toBeInViewport();
  await still(page);
  await page.locator(".nav-sources").press("Enter");
  await expect(page.locator(".source-sheet").first()).toBeVisible();
  await still(page);
  expect(errors).toEqual([]);
});

test("CSS-only edges still highlight on hover, no animation without WebGL2",async({page})=>{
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
  await still(page);
});
