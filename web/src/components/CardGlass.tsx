import {useEffect, useState, type RefObject} from "react";
import {GlassLayer} from "./liquid-glass/glass-layer";
import {getGlassEngine} from "./liquid-glass/engine";
import {keys, type Palette, type Scheme} from "../design-system/tokens";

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
export function useCardBudget(grid: RefObject<HTMLDivElement | null>, ids:string, enabled:boolean, attribute="data-contest-id") {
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
        const id = entry.target.getAttribute(attribute);
        if (!id) continue;
        if (entry.isIntersecting && entry.intersectionRatio>.01) visible.set(id,entry.intersectionRatio);
        else visible.delete(id);
      }
      choose();
    },{threshold:[0,.01,.25,.5,.75,1]});
    grid.current.querySelectorAll("["+attribute+"]").forEach(node=>observer.observe(node));
    narrow.addEventListener("change",choose);
    return ()=>{ observer.disconnect(); narrow.removeEventListener("change",choose); };
  },[enabled,grid,ids,attribute]);
  return active;
}

// The same first child, material, rim and hover endpoint as the original GlassButton.
// No parallel shading overrides. Only the card host's CSS radius and tint differ.
export function CardGlass({scheme,palette,interactive=true}:{scheme:Scheme;palette:Palette;interactive?:boolean}) {
  return <GlassLayer key={palette+scheme} material="tinted" swell={interactive} pull={false}
    restHeight={interactive ? undefined : 48}/>;
}

// Only the overlay hydrates on a detail page; the complete article is static HTML.
export default function DetailGlass() {
  const view = useAppearance();
  return <div className="detail-optic button-glass" aria-hidden="true" data-glass-host="">
    {view.enabled && <CardGlass scheme={view.scheme} palette={view.palette} interactive={false} />}
  </div>;
}
