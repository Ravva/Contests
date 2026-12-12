/** Public-facing tokens are semantic. Only the palette definitions know hex values. */
export const version = "0.1.0";

export type Scheme = "light" | "dark";
export type Palette = "amber" | "mint" | "coral";
export type Paint = {
  ground: string;
  paper: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  focus: string;
  line: string;
  sky: string;
  shade: string;
};
type Theme = {title:string; short:string; light:Paint; dark:Paint};

export const palettes: Record<Palette,Theme> = {
  amber: {
    title: "Графит + янтарь", short:"Янтарь",
    light: {ground:"#F6F5F1", paper:"#FFFDF8", ink:"#23221F", muted:"#58554F", accent:"#FFB629", onAccent:"#231B0C", focus:"#844700", line:"#DCD9D1", sky:"#F7E5BC", shade:"#DB6617"},
    dark: {ground:"#191A1B", paper:"#252526", ink:"#FFF9EE", muted:"#D0CBC1", accent:"#FFBF45", onAccent:"#231B0C", focus:"#FFD584", line:"#434343", sky:"#342E25", shade:"#C85A0E"},
  },
  mint: {
    title: "Хвоя + мята", short:"Мята",
    light: {ground:"#F1F6F2", paper:"#FBFFFC", ink:"#0E352E", muted:"#36564F", accent:"#61E5BC", onAccent:"#082E27", focus:"#09624A", line:"#C9DFD7", sky:"#BCF3D9", shade:"#13806B"},
    dark: {ground:"#0A211F", paper:"#102D2A", ink:"#E2FFF2", muted:"#B2D3C7", accent:"#5AE5B9", onAccent:"#07271E", focus:"#80F7D0", line:"#31504B", sky:"#083832", shade:"#149175"},
  },
  coral: {
    title: "Слива + коралл", short:"Коралл",
    light: {ground:"#FBF4F7", paper:"#FFF9FB", ink:"#39213C", muted:"#62455F", accent:"#FF896E", onAccent:"#361524", focus:"#9C2E48", line:"#E9D1DE", sky:"#FFD4CE", shade:"#A23764"},
    dark: {ground:"#251727", paper:"#341F38", ink:"#FFF1F6", muted:"#DEC3D6", accent:"#FF977E", onAccent:"#341326", focus:"#FFB69F", line:"#54334F", sky:"#482339", shade:"#AC3669"},
  },
};
export const keys = Object.keys(palettes) as Palette[];
export const materials = {
  filter: {blur:5, tint:{light:.69, dark:.72}, radius:999},
  card: {blur:12, tint:{light:.72, dark:.79}, radius:28},
} as const;

// WCAG contrast of two opaque sRGB swatches, not of a composited glass surface.
function luminance(hex:string) {
  const values = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16) / 255)
    .map(c=>c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
  return values[0]*.2126 + values[1]*.7152 + values[2]*.0722;
}
export function contrast(a:string,b:string) {
  const x = luminance(a), y = luminance(b);
  return ((Math.max(x,y)+.05) / (Math.min(x,y)+.05)).toFixed(1).replace(".",",") + " : 1";
}
