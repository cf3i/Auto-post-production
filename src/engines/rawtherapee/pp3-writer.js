import { validateAdjustmentPlan } from "../../contracts/adjustment-plan.js";

const WHITE_BALANCE_MODES = Object.freeze({
  camera: "Camera",
  auto: "Auto",
  custom: "Custom",
});

/** Convert the engine-neutral adjustment contract into a partial PP3 profile. */
export function adjustmentPlanToPP3(plan) {
  validateAdjustmentPlan(plan);
  const global = plan.global;
  const whiteBalance = plan.whiteBalance;

  return [
    "[Exposure]",
    "Auto=false",
    `Compensation=${global.exposureEv}`,
    `Brightness=${global.brightness}`,
    `Contrast=${global.contrast}`,
    `Saturation=${global.saturation}`,
    `Black=${global.black}`,
    `HighlightCompr=${global.highlightCompression}`,
    "HighlightComprThreshold=0",
    `ShadowCompr=${global.shadowCompression}`,
    "",
    "[White Balance]",
    "Enabled=true",
    `Setting=${WHITE_BALANCE_MODES[whiteBalance.mode]}`,
    `Temperature=${whiteBalance.temperature}`,
    `Green=${whiteBalance.green}`,
    "Equal=1",
    "TemperatureBias=0",
    "",
  ].join("\n");
}

export function resizeToPP3(maximumLongEdge) {
  if (!Number.isInteger(maximumLongEdge) || maximumLongEdge < 256 || maximumLongEdge > 8192) {
    throw new RangeError("maximumLongEdge must be an integer between 256 and 8192");
  }
  return [
    "[Resize]",
    "Enabled=true",
    "Scale=1",
    "AppliesTo=Cropped area",
    "Method=Lanczos",
    "DataSpecified=4",
    `LongEdge=${maximumLongEdge}`,
    "AllowUpscaling=false",
    "",
  ].join("\n");
}
