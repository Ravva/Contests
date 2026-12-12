import {useEffect, useState, type RefObject} from "react";
import {GlassLayer} from "./liquid-glass/glass-layer";
import {getGlassEngine} from "./liquid-glass/engine";
import {keys, materials, palettes, type Palette, type Scheme} from "../design-system/tokens";

/** Keep server HTML and initial hydration identical. AppearanceHead resolves saved
 * choices before paint; React reads only the resulting, validated state. */
export function useAppearance() {
  const [view,setView] = useState<{scheme:Scheme; palette:Palette; enabled:boolean; ready:boolean}>(
    {scheme:"dark",palette:"mint",enabled:false,ready:false}
  );
  useEffect(()=>{
    const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
    const refresh = () => {
      const scheme = document.documentElement.dataset.theme==="light" ? "light" : "dark";
      const palette = keys.find(key=>key===document.documentElement.dataset.palette) ?? "mint";
      let enabled = false;
      if (!quiet.matches) {
        try { enabled = !!getGlassEngine(); } catch { /* Leave the native CSS surface in place. */ }
      }
      setView({scheme,palette,enabled,ready:true});
    };
    refresh();
    quiet.addEventListener("change",refresh);
    window.addEventListener("contests-theme",refresh);
    return ()=>{
      quiet.removeEventListener("change",refresh);
      window.removeEventListener("contests-theme",refresh);
    };
  },[]);
  return view;
}

/** One shared renderer. Observe real cards only, select the most visible ones;
 * never allocate a canvas for each off-screen result. */
export function useCardBudget(grid: RefObject<HTMLDivElement | null>, ids:string, enabled:boolean) {
  const [active,setActive] = useState<string[]>([]);
  useEffect(()=>{
    if (!enabled || !grid.current || !("IntersectionObserver" in window)) {
      setActive([]);
      return;
    }
    const narrow = matchMedia("(max-width: 819px)");
    const visible = new Map<string,number>();
    const choose = () => {
      const next = Array.from(visible).sort((a,b)=>b[1]-a[1])
        .slice(0,narrow.matches ? 2 : 4).map(([id])=>id);
      setActive(old=>old.join("|")===next.join("|") ? old : next);
    };
    const observer = new IntersectionObserver(entries=>{
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.contestId!;
        if (entry.isIntersecting && entry.intersectionRatio>.01) visible.set(id,entry.intersectionRatio);
        else visible.delete(id);
      }
      choose();
    },{threshold:[0,.01,.25,.5,.75,1]});
    grid.current.querySelectorAll("[data-contest-id]").forEach(node=>observer.observe(node));
    narrow.addEventListener("change",choose);
    return ()=>{ observer.disconnect(); narrow.removeEventListener("change",choose); };
  },[enabled,grid,ids]);
  return active;
}

export function CardGlass({scheme,palette,detail=false}:{scheme:Scheme;palette:Palette;detail?:boolean}) {
  const p = palettes[palette][scheme];
  const light = scheme === "light";
  return <GlassLayer key={palette+scheme} material="clear" swell={false} pull={false} live={false}
    backdrop={detail?".detail-header":".live-results"}
    except={detail?".detail-intro":".live-card"} blur={materials.card.blur} tint={light?.63:materials.card.tint.dark}
    optics={{tintColor:p.paper, saturation:1.28, cursorLight:false, borderColor:"#ffffff", borderWidth:1,
      shadowFlush:true, frostMix:1,
      ...(light ? {
        bendMode:"bezel" as const, bendDepth:.12, refraction:1.45, rimShine:.83, dispersion:.18,
        rim:1.15, rimWidth:.92, bevel:.9, frostEdge:.43, borderAlpha:.79,
        outlineColor:palette==="mint"?"#106a58":p.focus, outlineAlpha:.27, outlineWidth:1.1,
        shadow:1.42, shadowSoftness:1.08, shadowOffset:1.14, reflection:1.03, inner:.8, caustic:.75,
      } : {
        refraction:1.03, rim:1.05, rimWidth:1, bevel:1, frostEdge:.75, borderAlpha:.26,
        shadow:.82, shadowSoftness:1.1, shadowOffset:1.08, reflection:.7, inner:.56, caustic:.6,
      })}}
  />;
}

// Only the overlay hydrates on a detail page; the complete article is static HTML.
export default function DetailGlass() {
  const view = useAppearance();
  return <div className="detail-optic" aria-hidden="true" data-glass-host="">
    {view.enabled && <CardGlass scheme={view.scheme} palette={view.palette} detail />}
  </div>;
}
