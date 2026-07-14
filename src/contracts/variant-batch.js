import { validateAdjustmentPlan } from "./adjustment-plan.js";

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MASTER_PRESET_IDS = new Set([
  "doyle-neon", "eggleston-dye", "leiter-rain", "crewdson-twilight",
  "fanho-noir", "moriyama-grit", "webb-sun", "ghirri-pastel",
  "gruyaert-chroma", "meyerowitz-cape", "goldin-intimacy", "kawauchi-illuminance",
]);
const CREATIVE_AXES = new Set([
  "faithful", "luminous", "warm", "cool", "muted",
  "bold", "monochrome", "cinematic", "nostalgic", "experimental",
]);

function validateText(value, name, maximum = 240) {
  if (typeof value !== "string" || value.length < 1 || value.length > maximum) {
    throw new Error(`${name} must contain between 1 and ${maximum} characters`);
  }
}

export function validateVariantBatch(batch, { variantCount, masterCount }) {
  if (!batch || typeof batch !== "object" || Array.isArray(batch)) {
    throw new TypeError("Variant batch must be an object");
  }
  const unknown = Object.keys(batch)
    .filter((key) => !["version", "sceneAnalysis", "masterPresetIds", "variants"].includes(key));
  if (unknown.length > 0) throw new Error(`Variant batch contains unknown fields: ${unknown.join(", ")}`);
  if (batch.version !== "1.0") throw new Error("Unsupported variant batch version");
  if (!Array.isArray(batch.variants)) throw new TypeError("variants must be an array");
  if (batch.variants.length !== variantCount) {
    throw new Error(`Expected ${variantCount} Codex variants, received ${batch.variants.length}`);
  }

  const analysis = batch.sceneAnalysis;
  if (!analysis || typeof analysis !== "object" || Array.isArray(analysis)) {
    throw new TypeError("sceneAnalysis must be an object");
  }
  const analysisKeys = ["scene", "lighting", "palette", "tonalRisks", "localOpportunities"];
  const analysisUnknown = Object.keys(analysis).filter((key) => !analysisKeys.includes(key));
  if (analysisUnknown.length > 0) {
    throw new Error(`sceneAnalysis contains unknown fields: ${analysisUnknown.join(", ")}`);
  }
  for (const key of analysisKeys.slice(0, 4)) validateText(analysis[key], `sceneAnalysis.${key}`);
  if (!Array.isArray(analysis.localOpportunities) || analysis.localOpportunities.length > 3) {
    throw new Error("sceneAnalysis.localOpportunities must be an array with at most 3 items");
  }
  analysis.localOpportunities.forEach((item, index) => (
    validateText(item, `sceneAnalysis.localOpportunities[${index}]`, 180)
  ));

  if (!Array.isArray(batch.masterPresetIds) || batch.masterPresetIds.length !== masterCount) {
    throw new Error(`Expected ${masterCount} master preset ids`);
  }
  const uniqueMasterIds = new Set(batch.masterPresetIds);
  if (uniqueMasterIds.size !== batch.masterPresetIds.length) {
    throw new Error("masterPresetIds must be unique");
  }
  for (const id of batch.masterPresetIds) {
    if (!MASTER_PRESET_IDS.has(id)) throw new Error(`Unknown master preset id: ${id}`);
  }

  const ids = new Set();
  const titles = new Set();
  const axes = new Set();
  const signatures = new Set();
  for (const variant of batch.variants) {
    if (!variant || typeof variant !== "object" || Array.isArray(variant)) {
      throw new TypeError("Each variant must be an object");
    }
    const variantUnknown = Object.keys(variant)
      .filter((key) => !["id", "title", "intent", "creativeAxis", "plan"].includes(key));
    if (variantUnknown.length > 0) {
      throw new Error(`Variant contains unknown fields: ${variantUnknown.join(", ")}`);
    }
    if (typeof variant.id !== "string" || !ID_PATTERN.test(variant.id) || variant.id.length > 48) {
      throw new Error("Variant id must be a lowercase kebab-case string up to 48 characters");
    }
    if (typeof variant.title !== "string" || variant.title.length < 1 || variant.title.length > 80) {
      throw new Error("Variant title must contain between 1 and 80 characters");
    }
    if (typeof variant.intent !== "string" || variant.intent.length < 1 || variant.intent.length > 180) {
      throw new Error("Variant intent must contain between 1 and 180 characters");
    }
    if (!CREATIVE_AXES.has(variant.creativeAxis)) {
      throw new Error(`Unknown creative axis: ${variant.creativeAxis}`);
    }
    if (ids.has(variant.id)) throw new Error(`Duplicate variant id: ${variant.id}`);
    if (titles.has(variant.title)) throw new Error(`Duplicate variant title: ${variant.title}`);
    if (axes.has(variant.creativeAxis)) throw new Error(`Duplicate creative axis: ${variant.creativeAxis}`);
    ids.add(variant.id);
    titles.add(variant.title);
    axes.add(variant.creativeAxis);

    validateAdjustmentPlan(variant.plan);
    const signature = JSON.stringify({
      preset: variant.plan.preset,
      global: variant.plan.global,
      whiteBalance: variant.plan.whiteBalance,
      localAdjustments: variant.plan.localAdjustments,
    });
    if (signatures.has(signature)) throw new Error(`Duplicate adjustment plan: ${variant.id}`);
    signatures.add(signature);
  }
  return batch;
}
