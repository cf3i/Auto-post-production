import test from "node:test";
import assert from "node:assert/strict";
import { validateVariantBatch } from "../src/contracts/variant-batch.js";

function makeVariant(index) {
  const axes = ["faithful", "luminous", "warm", "cool", "monochrome"];
  return {
    id: `choice-${index}`,
    title: `Choice ${index}`,
    intent: `A meaningfully different grading direction number ${index}.`,
    creativeAxis: axes[index - 1],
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
      localAdjustments: [],
    },
  };
}

test("validates an exact, distinct Codex variant batch", () => {
  const batch = makeBatch();
  assert.equal(validateVariantBatch(batch, { variantCount: 5, masterCount: 5 }), batch);
});

test("rejects duplicate Codex variant plans", () => {
  const variants = Array.from({ length: 5 }, (_, i) => makeVariant(i + 1));
  variants[4].plan = structuredClone(variants[0].plan);
  assert.throws(
    () => validateVariantBatch({ ...makeBatch(), variants }, { variantCount: 5, masterCount: 5 }),
    /Duplicate adjustment plan/,
  );
});

test("rejects duplicate creative axes even when parameters differ", () => {
  const variants = Array.from({ length: 5 }, (_, i) => makeVariant(i + 1));
  variants[4].creativeAxis = variants[0].creativeAxis;
  assert.throws(
    () => validateVariantBatch({ ...makeBatch(), variants }, { variantCount: 5, masterCount: 5 }),
    /Duplicate creative axis/,
  );
});

function makeBatch() {
  return {
    version: "1.0",
    sceneAnalysis: {
      scene: "一个有明确主体的测试画面",
      lighting: "侧向柔光",
      palette: "暖灰与蓝色",
      tonalRisks: "高光需要保护",
      localOpportunities: ["左侧主体可轻微提亮"],
    },
    masterPresetIds: [
      "doyle-neon", "eggleston-dye", "leiter-rain", "fanho-noir", "ghirri-pastel",
    ],
    variants: Array.from({ length: 5 }, (_, i) => makeVariant(i + 1)),
  };
}
