import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createVariantPlansWithCodex } from "../codex/client.js";
import { masterPresets } from "../presets/catalog.js";
import { gradeImage } from "./grade.js";
import { validateAdjustmentPlan } from "../contracts/adjustment-plan.js";

const MINIMUM_TOTAL = 10;
const MAXIMUM_TOTAL = 20;
const DEFAULT_TOTAL = 16;
const INSTANT_MASTER_IDS = Object.freeze([
  "meyerowitz-cape",
  "leiter-rain",
  "ghirri-pastel",
  "fanho-noir",
]);

function throwIfAborted(signal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Cancelled", "AbortError");
}

async function mapWithConcurrency(items, concurrency, mapper, signal) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      throwIfAborted(signal);
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  ));
  return results;
}

function validateTotalCount(count) {
  if (!Number.isInteger(count) || count < MINIMUM_TOTAL || count > MAXIMUM_TOTAL) {
    throw new RangeError(`Variant count must be between ${MINIMUM_TOTAL} and ${MAXIMUM_TOTAL}`);
  }
  return count;
}

export async function generateVariantGallery({
  inputPath,
  outputDirectory,
  count = DEFAULT_TOTAL,
  concurrency = 3,
  previewMaxDimension = 1600,
  batchPlanner = createVariantPlansWithCodex,
  onProgress = async () => {},
  signal,
}) {
  const totalCount = validateTotalCount(count);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) {
    throw new RangeError("concurrency must be between 1 and 8");
  }
  if (!Number.isInteger(previewMaxDimension) || previewMaxDimension < 512 || previewMaxDimension > 4096) {
    throw new RangeError("previewMaxDimension must be between 512 and 4096");
  }

  const input = path.resolve(inputPath);
  const outputDir = path.resolve(outputDirectory);
  await access(input);
  await mkdir(outputDir, { recursive: true });
  throwIfAborted(signal);

  const sourceExtension = path.extname(input).toLowerCase() || ".jpg";
  const sourceCopyName = `original${sourceExtension}`;
  await copyFile(input, path.join(outputDir, sourceCopyName));

  const masterCount = Math.floor(totalCount / 2);
  const codexCount = totalCount - masterCount;
  const instantMasterPresets = INSTANT_MASTER_IDS
    .slice(0, Math.min(INSTANT_MASTER_IDS.length, masterCount))
    .map((id) => masterPresets.find((preset) => preset.id === id));
  const renderedById = new Map();
  let sceneAnalysis = null;
  const createdAt = new Date().toISOString();

  function currentManifest() {
    return {
      version: "1.0",
      createdAt,
      source: {
        name: path.basename(input),
        image: sourceCopyName,
      },
      count: totalCount,
      groups: {
        masterPresetCount: masterCount,
        codexCount,
        refinementCount: 0,
        masterLibraryCount: masterPresets.length,
      },
      sceneAnalysis,
      previewMaxDimension,
      variants: [...renderedById.values()].sort((left, right) => left.index - right.index),
    };
  }

  async function publish(stage) {
    await onProgress({
      stage,
      completed: renderedById.size,
      total: totalCount,
      manifest: currentManifest(),
    });
  }

  async function renderTask(task, index, stage) {
    throwIfAborted(signal);
    const sequence = String(index + 1).padStart(2, "0");
    const imageName = `${sequence}-${task.id}.jpg`;
    const imagePath = path.join(outputDir, imageName);
    const render = task.plan
      ? await gradeImage({
        inputPath: input,
        outputPath: imagePath,
        mode: "hybrid",
        preset: task.preset,
        planner: async () => task.plan,
        maxDimension: previewMaxDimension,
        signal,
      })
      : await gradeImage({
        inputPath: input,
        outputPath: imagePath,
        mode: "preset",
        preset: task.preset,
        maxDimension: previewMaxDimension,
        signal,
      });

    const variant = {
      index: index + 1,
      id: task.id,
      kind: task.kind,
      title: task.title,
      intent: task.intent,
      creativeAxis: task.creativeAxis ?? null,
      preset: task.preset,
      image: imageName,
      plan: render.planPath ? path.basename(render.planPath) : null,
      maskCount: task.plan?.localAdjustments.length ?? 0,
    };
    renderedById.set(task.id, variant);
    await publish(stage);
    return variant;
  }

  await publish("starting");
  const batchPromise = batchPlanner(input, {
    variantCount: codexCount,
    masterCount,
    signal,
  });
  await mapWithConcurrency(
    instantMasterPresets.map((preset) => ({
      id: `master-${preset.id}`,
      kind: "master-preset",
      title: preset.title,
      intent: preset.intent,
      preset: preset.id,
      plan: null,
    })),
    concurrency,
    (task, index) => renderTask(task, index, "instant-rendering"),
    signal,
  );

  await publish("planning");
  const batch = await batchPromise;
  sceneAnalysis = batch.sceneAnalysis;
  const selectedIds = [...new Set([
    ...instantMasterPresets.map((preset) => preset.id),
    ...batch.masterPresetIds,
    ...masterPresets.map((preset) => preset.id),
  ])].slice(0, masterCount);
  const selectedMasterPresets = selectedIds.map((id) => {
    const preset = masterPresets.find((item) => item.id === id);
    if (!preset) throw new Error(`Planner selected unknown master preset: ${id}`);
    return preset;
  });
  const remainingTasks = [
    ...selectedMasterPresets.slice(instantMasterPresets.length).map((preset) => ({
      id: `master-${preset.id}`,
      kind: "master-preset",
      title: preset.title,
      intent: preset.intent,
      preset: preset.id,
      plan: null,
    })),
    ...batch.variants.map((variant) => ({
      id: `codex-${variant.id}`,
      kind: "codex",
      title: variant.title,
      intent: variant.intent,
      creativeAxis: variant.creativeAxis,
      preset: variant.plan.preset,
      plan: variant.plan,
    })),
  ];

  const instantCount = instantMasterPresets.length;
  await mapWithConcurrency(
    remainingTasks,
    concurrency,
    (task, index) => renderTask(task, instantCount + index, "rendering"),
    signal,
  );

  const manifest = currentManifest();
  manifest.count = manifest.variants.length;
  const manifestPath = path.join(outputDir, "manifest.json");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { outputDirectory: outputDir, manifestPath, manifest };
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function rounded(value, integer = true) {
  return integer ? Math.round(value) : Math.round(value * 100) / 100;
}

function neutralPlan(preset, summary) {
  return {
    version: "1.0",
    preset,
    confidence: 1,
    summary,
    global: {
      exposureEv: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      highlightCompression: 0,
      shadowCompression: 0,
      black: 0,
    },
    whiteBalance: { mode: "camera", temperature: 6500, green: 1 },
    localAdjustments: [],
  };
}

function scalePlan(plan, factor, summary) {
  const next = structuredClone(plan);
  next.summary = summary;
  next.global.exposureEv = rounded(next.global.exposureEv * factor, false);
  for (const key of ["brightness", "contrast", "saturation", "highlightCompression", "shadowCompression", "black"]) {
    next.global[key] = rounded(next.global[key] * factor);
  }
  for (const local of next.localAdjustments) {
    local.reason = `${local.reason.slice(0, 136)}（细化强度 ${Math.round(factor * 100)}%）`;
    local.adjustments.exposureEv = rounded(local.adjustments.exposureEv * factor, false);
    for (const key of ["lightness", "contrast", "chroma"]) {
      local.adjustments[key] = rounded(local.adjustments[key] * factor);
    }
  }
  return validateAdjustmentPlan(next);
}

function adjustedPlan(plan, changes, summary) {
  const next = structuredClone(plan);
  next.summary = summary;
  for (const [key, delta] of Object.entries(changes)) {
    const limits = {
      exposureEv: [-1.5, 1.5], brightness: [-20, 20], contrast: [-30, 30],
      saturation: [-25, 25], highlightCompression: [0, 100],
      shadowCompression: [0, 100], black: [-20, 20],
    }[key];
    next.global[key] = rounded(clamp(next.global[key] + delta, ...limits), key !== "exposureEv");
  }
  return validateAdjustmentPlan(next);
}

export async function refineGallerySelection({
  manifestPath,
  variantId,
  onProgress = async () => {},
  concurrency = 3,
  signal,
}) {
  const manifestFile = path.resolve(manifestPath);
  const galleryDirectory = path.dirname(manifestFile);
  const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
  const source = manifest.variants?.find((item) => item.id === variantId);
  if (!source) throw new Error(`Unknown gallery variant: ${variantId}`);
  const sourcePath = path.join(galleryDirectory, manifest.source.image);
  const sourcePlan = source.plan
    ? validateAdjustmentPlan(JSON.parse(await readFile(path.join(galleryDirectory, source.plan), "utf8")))
    : neutralPlan(source.preset, `以“${source.title}”为基础进行细化。`);
  const token = Date.now().toString(36);
  const refinements = [
    { slug: "subtle", title: `${source.title} · 更自然`, intent: "降低整体处理强度，保留原方向但更接近现场观感。", plan: scalePlan(sourcePlan, 0.65, `降低“${source.title}”的整体处理强度。`) },
    { slug: "luminous", title: `${source.title} · 更明亮`, intent: "轻微提亮主体和暗部，同时继续保护高光层次。", plan: adjustedPlan(sourcePlan, { exposureEv: 0.18, brightness: 2, highlightCompression: 6, shadowCompression: 8 }, `让“${source.title}”更明亮通透。`) },
    { slug: "atmosphere", title: `${source.title} · 更有氛围`, intent: "增加色彩密度与中间调反差，让原有气氛更加明确。", plan: adjustedPlan(sourcePlan, { contrast: 5, saturation: 4, black: 2 }, `强化“${source.title}”的色彩氛围。`) },
    { slug: "calm", title: `${source.title} · 更克制`, intent: "收敛饱和度和反差，获得更安静、更耐看的版本。", plan: adjustedPlan(sourcePlan, { contrast: -4, saturation: -6, black: -1 }, `让“${source.title}”更克制柔和。`) },
  ];
  const startIndex = manifest.variants.length;
  const rendered = [];

  await mapWithConcurrency(refinements, concurrency, async (item, index) => {
    throwIfAborted(signal);
    const id = `refine-${token}-${item.slug}`;
    const imageName = `${String(startIndex + index + 1).padStart(2, "0")}-${id}.jpg`;
    const imagePath = path.join(galleryDirectory, imageName);
    const result = await gradeImage({
      inputPath: sourcePath,
      outputPath: imagePath,
      mode: "hybrid",
      preset: item.plan.preset,
      planner: async () => item.plan,
      maxDimension: manifest.previewMaxDimension,
      signal,
    });
    const variant = {
      index: startIndex + index + 1,
      id,
      kind: "refinement",
      title: item.title,
      intent: item.intent,
      preset: item.plan.preset,
      image: imageName,
      plan: path.basename(result.planPath),
      maskCount: item.plan.localAdjustments.length,
      sourceVariantId: source.id,
    };
    rendered.push(variant);
    await onProgress({ completed: rendered.length, total: refinements.length, variant });
  }, signal);

  manifest.variants.push(...rendered.sort((left, right) => left.index - right.index));
  manifest.count = manifest.variants.length;
  manifest.groups.refinementCount = (manifest.groups.refinementCount ?? 0) + rendered.length;
  await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return { manifestPath: manifestFile, manifest, variants: rendered };
}

export async function renderGallerySelection({ manifestPath, variantId, outputPath }) {
  const manifestFile = path.resolve(manifestPath);
  const galleryDirectory = path.dirname(manifestFile);
  const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
  if (manifest.version !== "1.0") throw new Error("Unsupported gallery manifest version");
  const variant = manifest.variants?.find((item) => item.id === variantId);
  if (!variant) throw new Error(`Unknown gallery variant: ${variantId}`);
  if (path.basename(manifest.source?.image ?? "") !== manifest.source?.image) {
    throw new Error("Manifest source image path is unsafe");
  }
  const sourcePath = path.join(galleryDirectory, manifest.source.image);

  if (variant.kind === "master-preset") {
    return gradeImage({
      inputPath: sourcePath,
      outputPath,
      mode: "preset",
      preset: variant.preset,
    });
  }
  if (!["codex", "refinement"].includes(variant.kind) || path.basename(variant.plan ?? "") !== variant.plan) {
    throw new Error("Manifest variant is invalid or has an unsafe plan path");
  }
  const plan = validateAdjustmentPlan(JSON.parse(
    await readFile(path.join(galleryDirectory, variant.plan), "utf8"),
  ));
  if (plan.preset !== variant.preset) throw new Error("Manifest preset does not match its saved plan");
  return gradeImage({
    inputPath: sourcePath,
    outputPath,
    mode: "hybrid",
    preset: variant.preset,
    planner: async () => plan,
  });
}

export const variantCountLimits = Object.freeze({
  minimum: MINIMUM_TOTAL,
  maximum: MAXIMUM_TOTAL,
  default: DEFAULT_TOTAL,
});

export const instantMasterPresetIds = INSTANT_MASTER_IDS;
