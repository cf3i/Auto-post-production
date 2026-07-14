import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createVariantPlansWithCodex } from "../codex/client.js";
import { masterPresets } from "../presets/catalog.js";
import { gradeImage } from "./grade.js";
import { validateAdjustmentPlan } from "../contracts/adjustment-plan.js";

const MINIMUM_TOTAL = 10;
const MAXIMUM_TOTAL = 20;
const DEFAULT_TOTAL = 16;

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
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

  const sourceExtension = path.extname(input).toLowerCase() || ".jpg";
  const sourceCopyName = `original${sourceExtension}`;
  await copyFile(input, path.join(outputDir, sourceCopyName));

  const masterCount = Math.floor(totalCount / 2);
  const codexCount = totalCount - masterCount;
  const batch = await batchPlanner(input, { variantCount: codexCount, masterCount });
  const selectedMasterPresets = batch.masterPresetIds.map((id) => {
    const preset = masterPresets.find((item) => item.id === id);
    if (!preset) throw new Error(`Planner selected unknown master preset: ${id}`);
    return preset;
  });
  const tasks = [
    ...selectedMasterPresets.map((preset) => ({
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
      preset: variant.plan.preset,
      plan: variant.plan,
    })),
  ];

  const rendered = await mapWithConcurrency(tasks, concurrency, async (task, index) => {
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
      })
      : await gradeImage({
        inputPath: input,
        outputPath: imagePath,
        mode: "preset",
        preset: task.preset,
        maxDimension: previewMaxDimension,
      });

    return {
      index: index + 1,
      id: task.id,
      kind: task.kind,
      title: task.title,
      intent: task.intent,
      preset: task.preset,
      image: imageName,
      plan: render.planPath ? path.basename(render.planPath) : null,
      maskCount: task.plan?.localAdjustments.length ?? 0,
    };
  });

  const manifest = {
    version: "1.0",
    createdAt: new Date().toISOString(),
    source: {
      name: path.basename(input),
      image: sourceCopyName,
    },
    count: rendered.length,
    groups: {
      masterPresetCount: selectedMasterPresets.length,
      codexCount,
      masterLibraryCount: masterPresets.length,
    },
    sceneAnalysis: batch.sceneAnalysis,
    previewMaxDimension,
    variants: rendered,
  };
  const manifestPath = path.join(outputDir, "manifest.json");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { outputDirectory: outputDir, manifestPath, manifest };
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
  if (variant.kind !== "codex" || path.basename(variant.plan ?? "") !== variant.plan) {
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
