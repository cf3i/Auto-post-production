import test from "node:test";
import assert from "node:assert/strict";
import { validateVariantBatch } from "../src/contracts/variant-batch.js";

function makeVariant(index) {
  return {
    id: `choice-${index}`,
    title: `Choice ${index}`,
    intent: `A meaningfully different grading direction number ${index}.`,
    plan: {
      version: "1.0",
      preset: ["natural", "portrait", "landscape", "cinematic", "warm"][index - 1],
      confidence: 0.8,
      summary: `Bounded correction for grading direction ${index}.`,
      global: {
        exposureEv: (index - 3) * 0.1,
        brightness: index - 3,
        contrast: index * 2,
        saturation: index - 3,
        highlightCompression: 20 + index,
        shadowCompression: 10 + index,
        black: index - 3,
      },
      whiteBalance: { mode: "camera", temperature: 6500, green: 1 },
    },
  };
}

test("validates an exact, distinct Codex variant batch", () => {
  const batch = { version: "1.0", variants: Array.from({ length: 5 }, (_, i) => makeVariant(i + 1)) };
  assert.equal(validateVariantBatch(batch, 5), batch);
});

test("rejects duplicate Codex variant plans", () => {
  const variants = Array.from({ length: 5 }, (_, i) => makeVariant(i + 1));
  variants[4].plan = structuredClone(variants[0].plan);
  assert.throws(
    () => validateVariantBatch({ version: "1.0", variants }, 5),
    /Duplicate adjustment plan/,
  );
});
