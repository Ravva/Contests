import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const pinned = {
  "dom-snapshot.ts": "b3a0eadfa044915a5ce15e12cc755da16353a5ca182a461326e27b3fea2d3dad",
  "glass-input.tsx": "0916056573e6857833f7a98a24b94fec05415ce051176f62d8fb8ba129c0e561",
  "glass-popup.tsx": "a3c67faf6c6d0a4e43bb36ddc8f62c7526afa24646bbfb2654e82247eb3988f4",
};
for (const [file, hash] of Object.entries(pinned)) {
  const contents = await readFile(new URL("../src/components/liquid-glass/" + file, import.meta.url));
  assert.equal(createHash("sha256").update(contents).digest("hex"), hash, file);
}
console.log("Liquid Glass UI: 3/3 unchanged files match the pinned registry snapshots.");

// Small Contests integrations: invalidate on palette changes, keep the card host
// fixed on hover, and prevent the select's next-frame keyboard focus race.
// The original shader and the spring/morph implementations stay in place.
const patched = {
  "engine.ts": "7b67b5045fc1555db645d616d0ae5d99ba0a233f974d49004aba04241decedb4",
  "glass-layer.tsx": "9959a8492034142f2f0b0472b205d4ebd325a1bbc6ced2f2a7da945a282b1cd1",
  "glass-select.tsx": "34328aba7fe0975e4730a390bbb567376930a7e6ce623cccf6b75ce20f19ff07",
};
for (const [file, hash] of Object.entries(patched)) {
  const contents = await readFile(new URL("../src/components/liquid-glass/" + file, import.meta.url));
  assert.equal(createHash("sha256").update(contents).digest("hex"), hash, file);
}
const engine = await readFile(new URL("../src/components/liquid-glass/engine.ts", import.meta.url), "utf8");
const glsl = ["VERTEX", "MIX", "FRAGMENT"].map(name => {
  const start = "const " + name + " = " + String.fromCharCode(96);
  const at = engine.indexOf(start);
  const close = engine.indexOf(String.fromCharCode(96), at + start.length);
  assert(at >= 0 && close > at, name);
  return engine.slice(at, close + 1);
}).join("\n");
assert.equal(createHash("sha256").update(glsl).digest("hex"), "23932ecbdaf8aa4bc8158fe3ed271be40d3d88b4064c83d6864f63d34dce12b9");
console.log("Contests: 3/3 local adaptations pinned, original Liquid Glass GLSL unchanged.");

// Original local showcase controls from bilalgursen/liquid-glass @ f5ca178e.
const controls = {
  "glass-button.tsx": "0d54e0b64d1592c38bad8e8f00254e37d3df82fb99ec846149068fcff24d31ad",
  "glass-card.tsx": "83cd1eb12d5e887bcd04331e3adc87a2d1ad0526c87276af31f4fa17269a3259",
};
for (const [file, hash] of Object.entries(controls)) {
  const contents = await readFile(new URL("../design-vendor/liquid-glass/" + file, import.meta.url));
  assert.equal(createHash("sha256").update(contents).digest("hex"), hash, file);
}
console.log("Liquid Glass UI: 2/2 local comparison controls match the official sources.");
