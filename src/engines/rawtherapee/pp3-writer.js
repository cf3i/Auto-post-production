import { validateAdjustmentPlan } from "../../contracts/adjustment-plan.js";

const WHITE_BALANCE_MODES = Object.freeze({
  camera: "Camera",
  auto: "Auto",
  custom: "Custom",
});

function normalizedCenter(value) {
  return Math.round((value - 0.5) * 2000);
}

function normalizedHalfExtent(value) {
  return Math.max(2, Math.round(value * 1000));
}

function localAdjustmentsToPP3(localAdjustments) {
  if (localAdjustments.length === 0) return [];
  const lines = ["[Locallab]", "Enabled=true", "Selspot=0"];
  localAdjustments.forEach((local, index) => {
    const mask = local.mask;
    const adjustments = local.adjustments;
    const halfWidth = normalizedHalfExtent(mask.width);
    const halfHeight = normalizedHalfExtent(mask.height);
    const feather = Math.round(mask.feather * 100);
    lines.push(
      `Name_${index}=Lumen mask ${index + 1}`,
      `Isvisible_${index}=true`,
      `Shape_${index}=${mask.shape === "ellipse" ? "ELI" : "RECT"}`,
      `SpotMethod_${index}=norm`,
      `ShapeMethod_${index}=SYM`,
      `Loc_${index}=${halfWidth};${halfWidth};${halfHeight};${halfHeight};`,
      `CenterX_${index}=${normalizedCenter(mask.centerX)}`,
      `CenterY_${index}=${normalizedCenter(mask.centerY)}`,
      `Circrad_${index}=18`,
      `QualityMethod_${index}=enh`,
      `ComplexMethod_${index}=mod`,
      `Transit_${index}=${feather}`,
      `Feather_${index}=${feather}`,
      `Colorscope_${index}=${mask.scope}`,
      `Activ_${index}=true`,
      `Expcolor_${index}=true`,
      `Lightness_${index}=${adjustments.lightness}`,
      `Contrast_${index}=${adjustments.contrast}`,
      `Chroma_${index}=${adjustments.chroma}`,
      `Sensi_${index}=${mask.scope}`,
      `Feathercol_${index}=${feather}`,
      `Expexpose_${index}=true`,
      `Expcomp_${index}=${adjustments.exposureEv}`,
      `Sensiex_${index}=${mask.scope}`,
      `Featherexp_${index}=${feather}`,
    );
  });
  lines.push("");
  return lines;
}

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
    ...localAdjustmentsToPP3(plan.localAdjustments),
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
