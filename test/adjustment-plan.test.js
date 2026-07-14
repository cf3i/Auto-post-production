import test from "node:test";
import assert from "node:assert/strict";
import { validateAdjustmentPlan } from "../src/contracts/adjustment-plan.js";
import { adjustmentPlanToPP3, resizeToPP3 } from "../src/engines/rawtherapee/pp3-writer.js";

const validPlan = {
  version: "1.0",
  preset: "natural",
  confidence: 0.9,
  summary: "A balanced correction",
  global: {
    exposureEv: 0.25,
    brightness: 2,
    contrast: 5,
    saturation: 3,
    highlightCompression: 20,
    shadowCompression: 12,
    black: 0,
  },
  whiteBalance: { mode: "camera", temperature: 6500, green: 1 },
  localAdjustments: [],
};

test("validates a safe adjustment plan", () => {
  assert.equal(validateAdjustmentPlan(validPlan), validPlan);
});

test("rejects an unsafe exposure", () => {
  assert.throws(
    () => validateAdjustmentPlan({ ...validPlan, global: { ...validPlan.global, exposureEv: 4 } }),
    /between -1.5 and 1.5/,
  );
});

test("rejects fields outside the public contract", () => {
  assert.throws(
    () => validateAdjustmentPlan({ ...validPlan, arbitraryTool: "run-me" }),
    /unknown fields/,
  );
});

test("writes a partial PP3 profile", () => {
  const pp3 = adjustmentPlanToPP3(validPlan);
  assert.match(pp3, /\[Exposure\]/);
  assert.match(pp3, /Compensation=0.25/);
  assert.match(pp3, /\[White Balance\]/);
  assert.match(pp3, /Setting=Camera/);
});

test("validates and writes a restrained local RT-spot mask", () => {
  const plan = structuredClone(validPlan);
  plan.localAdjustments.push({
    name: "主体提亮",
    reason: "主体位于画面左侧阴影中，需要与背景分离。",
    mask: {
      shape: "ellipse",
      centerX: 0.3,
      centerY: 0.45,
      width: 0.28,
      height: 0.42,
      feather: 0.7,
      scope: 45,
    },
    adjustments: { exposureEv: 0.3, lightness: 4, contrast: 2, chroma: 1 },
  });
  assert.equal(validateAdjustmentPlan(plan), plan);
  const pp3 = adjustmentPlanToPP3(plan);
  assert.match(pp3, /\[Locallab\]/);
  assert.match(pp3, /Shape_0=ELI/);
  assert.match(pp3, /CenterX_0=-400/);
  assert.match(pp3, /Expcomp_0=0.3/);
});

test("writes a long-edge preview resize profile", () => {
  const pp3 = resizeToPP3(1600);
  assert.match(pp3, /\[Resize\]/);
  assert.match(pp3, /DataSpecified=4/);
  assert.match(pp3, /LongEdge=1600/);
  assert.match(pp3, /AllowUpscaling=false/);
});
