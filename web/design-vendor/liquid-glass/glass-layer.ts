// Application adapter, not upstream code. Reuse the catalogue's renderer and
// its CSS fallback without patching either of the two published controls.
import {createContext, createElement, useContext} from "react";
import {GlassLayer as Layer, GlassStyles, type GlassLayerProps} from "../../src/components/liquid-glass/glass-layer";
export {GlassSwap, type GlassMaterial, type GlassOptics} from "../../src/components/liquid-glass/glass-layer";

export const QuietGlass = createContext(false);
export function GlassLayer(props:GlassLayerProps) {
  const quiet = useContext(QuietGlass);
  // Filled buttons and tinted card surfaces share a fixed direction of light.
  // Keep the original cursor optics for the clear controls.
  const optics = props.material === "tinted" ? {cursorLight:false,...props.optics} : props.optics;
  return quiet ? createElement(GlassStyles) : createElement(Layer,{...props,optics});
}
