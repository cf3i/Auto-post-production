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
    ["version", "preset", "confidence", "summary", "global", "whiteBalance"],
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

  return plan;
}

export const availablePresets = Object.freeze([...PRESETS]);
