// Application adapter, not upstream code. Reuse the catalogue's renderer and
// its CSS fallback without patching either of the two published controls.
import {createContext, createElement, useContext, type ReactNode} from "react";
import {GlassLayer as Layer, GlassStyles, type GlassLayerProps} from "../../src/components/liquid-glass/glass-layer";
export type {GlassMaterial, GlassOptics} from "../../src/components/liquid-glass/glass-layer";

// The original Button still renders its contents and semantics. Replace only the label tween.
export function GlassSwap({children}:{children?:ReactNode}) { return children; }

export const QuietGlass = createContext(false);
export function GlassLayer(props:GlassLayerProps) {
  const quiet = useContext(QuietGlass);
  return quiet ? createElement(GlassStyles) : createElement(Layer, props);
}
