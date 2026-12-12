import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const pinned = {
  "dom-snapshot.ts": "b3a0eadfa044915a5ce15e12cc755da16353a5ca182a461326e27b3fea2d3dad",
  "engine.ts": "204cd470a79e5655c376c719a55cc9110e3b0d85fc3d4a1d92395bf4fd45f1c8",
  "glass-input.tsx": "0916056573e6857833f7a98a24b94fec05415ce051176f62d8fb8ba129c0e561",
  "glass-layer.tsx": "753e76d20341a800edeed3538a982e4d127709a2a71321a8fd738fe3ec387bf4",
  "glass-popup.tsx": "a3c67faf6c6d0a4e43bb36ddc8f62c7526afa24646bbfb2654e82247eb3988f4",
  "glass-select.tsx": "c8980ad251e0508c926aeef0f64af637309c491575e7dfa01da1f5a48f27a81f",
};
for (const [file, hash] of Object.entries(pinned)) {
  const contents = await readFile(new URL("../src/components/liquid-glass/" + file, import.meta.url));
  assert.equal(createHash("sha256").update(contents).digest("hex"), hash, file);
}
console.log("Liquid Glass UI: 6/6 files match the pinned registry snapshots.");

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
