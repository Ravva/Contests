import {Select, SelectContent, SelectItem, SelectLabel, SelectList, SelectTrigger, SelectValue} from "@ui-sdk/react/select";
import {GlassLayer} from "./liquid-glass/glass-layer";
import type {ReactNode} from "react";

type Option = {value:string; label:ReactNode; disabled?:boolean};
type Props = {label:string; options:Option[]; value:string; onValueChange:(value:string|null)=>void; className?:string};

// Keep the original GlassSelect's UI SDK primitives (keyboard, typeahead, focus,
// option roles and anchored positioning). Replace only the morphing popup optics.
export function StaticGlassSelect({label, options, value, onValueChange, className=""}:Props) {
  // Keep the combobox focused when opening by mouse. Otherwise UI SDK can
  // move focus on the next frame and drop an immediate Home/End keystroke.
  return <Select value={value} virtualFocus onValueChange={next=>onValueChange(typeof next==="string" ? next : null)}>
    <div className={"flex w-64 flex-col gap-2 "+className}>
      <SelectLabel className="text-sm font-medium">{label}</SelectLabel>
      <SelectTrigger data-glass-host=""
        // Open on click, not mouse-down. UI SDK only defers initial selection
        // to another frame for mouse-down, where it can undo an immediate End.
        onPointerDownCapture={event=>{
          if(event.pointerType==="mouse" && event.button===0) event.stopPropagation();
        }}
        className="flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-full border border-current/10 bg-white/60 pr-4 pl-5 text-[15px] font-medium select-none dark:border-white/15 dark:bg-white/10">
        <GlassLayer material="clear" pull={false} swell={false}/>
        <SelectValue />
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 opacity-60">
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </SelectTrigger>
    </div>
    <SelectContent data-glass-popup="" data-glass-skip="" sideOffset={12} align="start" className="select-sheet p-1.5">
      <SelectList className="max-h-72 overflow-y-auto rounded-[18px] outline-none">
        {options.map(o=><SelectItem key={o.value} value={o.value} disabled={o.disabled}
          className="relative flex h-10 cursor-pointer items-center rounded-2xl px-3.5 font-medium outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[selected]:font-semibold">
          {o.label}
        </SelectItem>)}
      </SelectList>
    </SelectContent>
  </Select>;
}
