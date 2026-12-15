import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const pinned = {
  "dom-snapshot.ts": "b3a0eadfa044915a5ce15e12cc755da16353a5ca182a461326e27b3fea2d3dad",
  "engine.ts": "59740922602553684212aded79fae149e0284843b67629c0f46af0b89c3686d1",
  "glass-gather.ts": "88124e11e2e1921835b6776e067a4558ddca9c19fc463c455edbe27d42baf5c1",
  "glass-sweep.ts": "5d84860ff26ca212b1881b25d64f478de28dc1c99ea11a44c1f47efc327a2a7d",
  "glass-wave-model.ts": "fc3783318dd216818719805ee6663a3c7fb0ded32fbbc8614b108ce2ea6d1404",
  "glass-wave-renderer.ts": "a9521f8658633bab086b5ea9c594db53d473e763ff88a92a27440afcb7c06974",
  "glass-input.tsx": "0916056573e6857833f7a98a24b94fec05415ce051176f62d8fb8ba129c0e561",
  "glass-layer.tsx": "700aff9aeb168bcaa4a7e533ee5843f725902adab9f635f44620eb3ec23167c7",
  "glass-popup.tsx": "a3c67faf6c6d0a4e43bb36ddc8f62c7526afa24646bbfb2654e82247eb3988f4",
  "glass-select.tsx": "c8980ad251e0508c926aeef0f64af637309c491575e7dfa01da1f5a48f27a81f",
};
for (const [file, hash] of Object.entries(pinned)) {
  const contents = await readFile(new URL("../src/components/liquid-glass/" + file, import.meta.url));
  assert.equal(createHash("sha256").update(contents).digest("hex"), hash, file);
}
console.log("Liquid Glass UI: 10/10 files match the pinned registry snapshots.");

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
