import {GlassButton, type GlassButtonProps} from "../../design-vendor/liquid-glass/glass-button";
import {QuietGlass} from "../../design-vendor/liquid-glass/glass-layer";
import {useAppearance} from "./CardGlass";

// CSS first for SSR, hydration and decorative cues inside an already-glazed card.
// A caller enables optics only when the shared renderer and motion policy allow it.
export function ActionButton({enabled=false, className="", ...props}:GlassButtonProps & {enabled?:boolean}) {
  return <QuietGlass.Provider value={!enabled}>
    <GlassButton {...props} className={"action-glass " + (props.material === "tinted" ? "button-glass " : "") + className} pull={false} tempo="quick"/>
  </QuietGlass.Provider>;
}

type LinkProps = {href:string; label:string; external?:boolean; secondary?:boolean};
export function ActionLink({href,label,external,secondary}:LinkProps) {
  const {enabled} = useAppearance();
  return <ActionButton enabled={enabled} asChild material={secondary?"clear":"tinted"} size={secondary?"md":"lg"}>
    <a className={secondary?"back-action":"cta"} href={href}
      target={external?"_blank":undefined} rel={external?"noopener noreferrer":undefined}>
      {secondary && <span aria-hidden="true">←</span>}{label}{external && <span aria-hidden="true">↗</span>}
    </a>
  </ActionButton>;
}
