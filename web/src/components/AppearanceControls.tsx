import {useEffect, useRef, useState, type KeyboardEvent} from "react";
import {keys, palettes, type Palette, type Scheme} from "../design-system/tokens";
import {StaticGlisseButton} from "./StaticGlisseButton";
import {useAppearance} from "./CardGlass";

type Change = {palette?:Palette; scheme?:Scheme};
type Props = {onChange?:(patch:Change)=>void};

// Glisse's icon-only API makes these native buttons circular. These stable
// elements also keep label/menu updates from looking like a size change.
const paletteIcon = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M12 2a10 10 0 1 0 0 20 2 2 0 0 0 1.53-3.3c-.87-1.04-.33-2.7 1.17-2.7h2.06C19.94 16 22 13.82 22 10.8 22 5.94 17.44 2 12 2Z"/>
  <g fill="currentColor" stroke="none"><circle cx="7" cy="12.2" r="1.25"/><circle cx="9.5" cy="7.6" r="1.25"/>
    <circle cx="14.6" cy="7.3" r="1.25"/><circle cx="17.5" cy="11.4" r="1.25"/></g>
</svg>;
const sun = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
  <circle cx="12" cy="12" r="4"/>
  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>
</svg>;
const moon = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
  <path d="M21 13A9.2 9.2 0 0 1 11 3a9 9 0 1 0 10 10Z"/>
</svg>;

// The workbench can supply a URL-local handler instead of saving user preferences.
function save({palette,scheme}:Change) {
  const root = document.documentElement;
  if (palette) root.dataset.palette = palette;
  if (scheme) root.dataset.theme = scheme;
  try {
    if (palette) localStorage.setItem("contests-palette",palette);
    if (scheme) localStorage.setItem("contests-theme",scheme);
  } catch { /* Still apply the choice in this document. */ }
  dispatchEvent(new Event("contests-theme"));
}

export default function AppearanceControls({onChange=save}:Props) {
  const {scheme,palette,ready} = useAppearance();
  const [open,setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const label = scheme==="dark" ? "Включить светлую тему" : "Включить тёмную тему";
  const focusItem = (index:number) => {
    const items = menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]");
    if (items) items[(index+items.length)%items.length]?.focus({preventScroll:true});
  };
  function dismiss() {
    setOpen(false);
    group.current?.querySelector<HTMLButtonElement>(".palette-switch")?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if (!open) return;
    focusItem(keys.indexOf(palette));
    const outside = (e:PointerEvent) => {
      if (!group.current?.contains(e.target as Node)) setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown",outside);
    window.addEventListener("pagehide",close);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      window.removeEventListener("pagehide",close);
    };
  },[open,palette]);
  function choose(key:Palette) {
    onChange({palette:key});
    dismiss();
  }
  function navigate(e:KeyboardEvent,key:Palette) {
    const index = keys.indexOf(key);
    switch (e.key) {
      case "ArrowUp": focusItem(index-1); break;
      case "ArrowDown": focusItem(index+1); break;
      case "Home": focusItem(0); break;
      case "End": focusItem(keys.length-1); break;
      case "Escape": dismiss(); break;
      case "Enter": case " ": choose(key); break;
      default: return;
    }
    e.preventDefault();
  }
  return <div className="appearance-actions" data-ready={ready} data-glisse-refraction="off">
    <div className="palette-control" ref={group} onBlur={e=>{
      if (!e.currentTarget.contains(e.relatedTarget as Node|null)) setOpen(false);
    }}>
      <StaticGlisseButton className="palette-switch" icon={paletteIcon} size="lg" type="button"
        title={"Цветовая палитра: "+palettes[palette].title} aria-label="Цветовая палитра"
        aria-haspopup="menu" aria-expanded={open} aria-controls={open?"palette-menu":undefined}
        onClick={()=>setOpen(!open)}
        onKeyDown={e=>{
          if (e.key==="ArrowDown" || e.key==="ArrowUp") { e.preventDefault(); setOpen(true); }
          if (e.key==="Escape") dismiss();
        }}/>
      {open && <ul className="palette-menu" ref={menu} role="menu" aria-label="Цветовая палитра" id="palette-menu">
        {keys.map(key=>{
          const option = palettes[key];
          return <li key={key} role="menuitemradio" aria-checked={key===palette} tabIndex={-1}
            onKeyDown={e=>navigate(e,key)} onClick={()=>choose(key)}>
            <span className="palette-sample" aria-hidden="true">
              <i style={{background:option.dark.paper}}/><i style={{background:option[scheme].accent}}/>
            </span>
            {option.title}
            {key===palette && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>}
          </li>;
        })}
      </ul>}
    </div>
    <StaticGlisseButton className="theme-switch" type="button" size="lg" icon={scheme==="dark"?sun:moon} data-toggle-theme=""
      aria-label={label} title={label} onClick={()=>onChange({scheme:scheme==="light"?"dark":"light"})}/>
  </div>;
}
