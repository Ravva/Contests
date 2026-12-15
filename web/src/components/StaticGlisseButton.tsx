import "glisse/styles.css";
import type {ButtonHTMLAttributes,ReactNode} from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {icon?:ReactNode; size?:"sm"|"md"|"lg"};

// Glisse 1.0.2's static Button DOM and style sheet, without usePress or the
// width/label/spinner springs. Native links, keyboard and button states stay intact.
export function StaticGlisseButton({icon, size="md", type="button", children, className="", ...props}:Props) {
  return <button type={type} className={"lg-glass lg-button "+className} data-size={size}
    data-icon={icon==null?undefined:children==null?"only":""} {...props}>{icon}{children}</button>;
}
