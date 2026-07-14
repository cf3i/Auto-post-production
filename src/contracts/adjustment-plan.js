const PRESETS = new Set([
  "natural",
  "portrait",
  "landscape",
  "cinematic",
  "warm",
  "black-and-white",
  "doyle-neon",
  "eggleston-dye",
  "leiter-rain",
  "crewdson-twilight",
  "fanho-noir",
  "moriyama-grit",
  "webb-sun",
  "ghirri-pastel",
  "gruyaert-chroma",
  "meyerowitz-cape",
  "goldin-intimacy",
  "kawauchi-illuminance",
]);

const LIMITS = Object.freeze({
  exposureEv: [-1.5, 1.5],
  brightness: [-20, 20],
  contrast: [-30, 30],
  saturation: [-25, 25],
  highlightCompression: [0, 100],
  shadowCompression: [0, 100],
  black: [-20, 20],
});

const LOCAL_LIMITS = Object.freeze({
  exposureEv: [-1, 1],
  lightness: [-30, 30],
  contrast: [-25, 25],
  chroma: [-25, 25],
});

function assertOnlyKeys(object, allowed, name) {
  const unknown = Object.keys(object).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) throw new Error(`${name} contains unknown fields: ${unknown.join(", ")}`);
}

function assertNumberInRange(value, name, [minimum, maximum], integer = false) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
  if (integer && !Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer`);
  }
  if (value < minimum || value > maximum) {
    throw new RangeError(`${name} must be between ${minimum} and ${maximum}`);
  }
}

export function validateAdjustmentPlan(plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new TypeError("Adjustment plan must be an object");
  }
  assertOnlyKeys(
    plan,
    ["version", "preset", "confidence", "summary", "global", "whiteBalance", "localAdjustments"],
    "Adjustment plan",
  );
  if (plan.version !== "1.0") throw new Error("Unsupported adjustment plan version");
  if (!PRESETS.has(plan.preset)) throw new Error(`Unknown preset: ${plan.preset}`);
  assertNumberInRange(plan.confidence, "confidence", [0, 1]);
  if (typeof plan.summary !== "string" || plan.summary.length < 1 || plan.summary.length > 240) {
    throw new Error("summary must contain between 1 and 240 characters");
  }

  if (!plan.global || typeof plan.global !== "object") {
    throw new TypeError("global adjustments are required");
  }
  assertOnlyKeys(plan.global, Object.keys(LIMITS), "global adjustments");
  for (const [key, limits] of Object.entries(LIMITS)) {
    assertNumberInRange(plan.global[key], `global.${key}`, limits, key !== "exposureEv");
  }

  const whiteBalance = plan.whiteBalance;
  if (!whiteBalance || !["camera", "auto", "custom"].includes(whiteBalance.mode)) {
    throw new Error("whiteBalance.mode must be camera, auto, or custom");
  }
  assertOnlyKeys(whiteBalance, ["mode", "temperature", "green"], "whiteBalance");
  assertNumberInRange(whiteBalance.temperature, "whiteBalance.temperature", [2000, 12000], true);
  assertNumberInRange(whiteBalance.green, "whiteBalance.green", [0.5, 2]);

  if (!Array.isArray(plan.localAdjustments) || plan.localAdjustments.length > 3) {
    throw new Error("localAdjustments must be an array with at most 3 items");
  }
  for (const [index, local] of plan.localAdjustments.entries()) {
    const prefix = `localAdjustments[${index}]`;
    if (!local || typeof local !== "object" || Array.isArray(local)) {
      throw new TypeError(`${prefix} must be an object`);
    }
    assertOnlyKeys(local, ["name", "reason", "mask", "adjustments"], prefix);
    for (const key of ["name", "reason"]) {
      if (typeof local[key] !== "string" || local[key].length < 1 || local[key].length > 160) {
        throw new Error(`${prefix}.${key} must contain between 1 and 160 characters`);
      }
    }

    const mask = local.mask;
    if (!mask || typeof mask !== "object" || Array.isArray(mask)) {
      throw new TypeError(`${prefix}.mask must be an object`);
    }
    assertOnlyKeys(mask, ["shape", "centerX", "centerY", "width", "height", "feather", "scope"], `${prefix}.mask`);
    if (!["ellipse", "rectangle"].includes(mask.shape)) {
      throw new Error(`${prefix}.mask.shape must be ellipse or rectangle`);
    }
    assertNumberInRange(mask.centerX, `${prefix}.mask.centerX`, [0, 1]);
    assertNumberInRange(mask.centerY, `${prefix}.mask.centerY`, [0, 1]);
    assertNumberInRange(mask.width, `${prefix}.mask.width`, [0.05, 1]);
    assertNumberInRange(mask.height, `${prefix}.mask.height`, [0.05, 1]);
    assertNumberInRange(mask.feather, `${prefix}.mask.feather`, [0.1, 1]);
    assertNumberInRange(mask.scope, `${prefix}.mask.scope`, [5, 100], true);

    if (!local.adjustments || typeof local.adjustments !== "object" || Array.isArray(local.adjustments)) {
      throw new TypeError(`${prefix}.adjustments must be an object`);
    }
    assertOnlyKeys(local.adjustments, Object.keys(LOCAL_LIMITS), `${prefix}.adjustments`);
    for (const [key, limits] of Object.entries(LOCAL_LIMITS)) {
      assertNumberInRange(
        local.adjustments[key],
        `${prefix}.adjustments.${key}`,
        limits,
        key !== "exposureEv",
      );
    }
  }

  return plan;
}

export const availablePresets = Object.freeze([...PRESETS]);
