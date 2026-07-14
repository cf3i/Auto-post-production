import { validateAdjustmentPlan } from "./adjustment-plan.js";

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateVariantBatch(batch, expectedCount) {
  if (!batch || typeof batch !== "object" || Array.isArray(batch)) {
    throw new TypeError("Variant batch must be an object");
  }
  const unknown = Object.keys(batch).filter((key) => !["version", "variants"].includes(key));
  if (unknown.length > 0) throw new Error(`Variant batch contains unknown fields: ${unknown.join(", ")}`);
  if (batch.version !== "1.0") throw new Error("Unsupported variant batch version");
  if (!Array.isArray(batch.variants)) throw new TypeError("variants must be an array");
  if (batch.variants.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} Codex variants, received ${batch.variants.length}`);
  }

  const ids = new Set();
  const titles = new Set();
  const signatures = new Set();
  for (const variant of batch.variants) {
    if (!variant || typeof variant !== "object" || Array.isArray(variant)) {
      throw new TypeError("Each variant must be an object");
    }
    const variantUnknown = Object.keys(variant)
      .filter((key) => !["id", "title", "intent", "plan"].includes(key));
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
    if (ids.has(variant.id)) throw new Error(`Duplicate variant id: ${variant.id}`);
    if (titles.has(variant.title)) throw new Error(`Duplicate variant title: ${variant.title}`);
    ids.add(variant.id);
    titles.add(variant.title);

    validateAdjustmentPlan(variant.plan);
    const signature = JSON.stringify({
      preset: variant.plan.preset,
      global: variant.plan.global,
      whiteBalance: variant.plan.whiteBalance,
    });
    if (signatures.has(signature)) throw new Error(`Duplicate adjustment plan: ${variant.id}`);
    signatures.add(signature);
  }
  return batch;
}
