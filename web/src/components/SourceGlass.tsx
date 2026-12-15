import {useEffect, useRef} from "react";
import {createPortal} from "react-dom";
import {CardGlass, useAppearance, useCardBudget} from "./CardGlass";

export default function SourceGlass() {
  const grid = useRef<HTMLDivElement|null>(null);
  const {scheme,palette,enabled} = useAppearance();
  useEffect(()=>{ grid.current = document.querySelector<HTMLDivElement>("#source-board"); },[]);
  const active = useCardBudget(grid,"sources",enabled,"data-source-glass");
  // Sources are authored as indexable HTML in Astro. Hydrate only the material
  // on visible sheets, without touching or duplicating their numerous links.
  return active.map(id=>{
    const host = grid.current?.querySelector('[data-source-glass="'+CSS.escape(id)+'"]');
    return host ? createPortal(<CardGlass scheme={scheme} palette={palette}/>,host,id) : null;
  });
}
