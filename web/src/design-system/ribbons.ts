import ribbons from "../../public/ribbons.svg?raw";
import {palettes, type Paint, type Palette, type Scheme} from "./tokens";

// Both glass engines sample pixels, not the CSS filter applied to an image.
// Only local artwork and trusted palette tokens are used to make the data URL.
function painted(p:Paint) {
  return ribbons.replace(/#12896f|#16af8e/g,p.shade).replace(/#61E5BC|#62E6BC/g,p.accent)
    .replace(/#0b7268|#097461/g,p.focus).replace(/\s+/g," ").trim();
}
const image = (svg:string) => "data:image/svg+xml,"+encodeURIComponent(svg);

export function ribbonLayer(key:Palette) {
  return image(painted(palettes[key].light));
}

// Bake the wash into the source too. A transparent image would sample black
// where the browser actually paints a CSS gradient behind the ribbons.
export function comparisonScene(key:Palette,scheme:Scheme) {
  const p = palettes[key][scheme];
  const dark = scheme==="dark";
  const wash = `<defs><linearGradient id="wash" x1="0" y1="0" x2="1" y2="1">
    <stop stop-color="${dark?p.ground:p.sky}"/>
    <stop offset=".54" stop-color="${dark?p.sky:p.accent}"/>
    <stop offset="1" stop-color="${p.shade}"/>
  </linearGradient></defs>
  <rect width="1120" height="836" fill="url(#wash)"/>
  <g opacity="${dark?".62":"1"}">`;
  return image(painted(p).replace("</defs>","</defs>"+wash).replace("</svg>","</g></svg>"));
}
