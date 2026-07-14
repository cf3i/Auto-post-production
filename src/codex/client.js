import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAdjustmentPlan } from "../contracts/adjustment-plan.js";
import { validateVariantBatch } from "../contracts/variant-batch.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const PROMPT_PATH = path.join(HERE, "prompt.md");
const SCHEMA_PATH = path.resolve(HERE, "../contracts/adjustment-plan.schema.json");
const VARIANTS_PROMPT_PATH = path.join(HERE, "variants-prompt.md");
const VARIANTS_SCHEMA_PATH = path.resolve(HERE, "../contracts/variant-batch.schema.json");

function runCodex(args, timeoutMs = 180_000, { signal: optionsSignal } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let aborted = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);
    const onAbort = () => {
      aborted = true;
      child.kill("SIGTERM");
    };
    if (optionsSignal?.aborted) onAbort();
    else optionsSignal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      optionsSignal?.removeEventListener("abort", onAbort);
      if (aborted) {
        return reject(optionsSignal.reason ?? new DOMException("Cancelled", "AbortError"));
      }
      if (timedOut) {
        return reject(new Error(`Codex planning timed out after ${Math.round(timeoutMs / 1000)} seconds`));
      }
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(`codex exec failed (${signal ?? code}): ${stderr || stdout}`));
    });
  });
}

async function readCodexJson(outputPath, result, label) {
  try {
    return JSON.parse(await readFile(outputPath, "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    const fallback = result.stdout.trim();
    if (fallback) {
      try {
        return JSON.parse(fallback);
      } catch {
        // Continue to the diagnostic error below.
      }
    }
    const diagnostic = result.stderr.trim().split("\n").slice(-8).join("\n");
    throw new Error(
      `Codex finished without writing ${label}${diagnostic ? `:\n${diagnostic}` : ""}`,
    );
  }
}

export async function createAdjustmentPlanWithCodex(imagePath, { lockedPreset, signal } = {}) {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "auto-grade-codex-"));
  const outputPath = path.join(temporaryDirectory, "adjustment-plan.json");
  try {
    const basePrompt = await readFile(PROMPT_PATH, "utf8");
    const prompt = lockedPreset
      ? `${basePrompt}\nThe user has locked the base style to \`${lockedPreset}\`. Return that exact value in \`preset\`. Analyze the image only to provide restrained corrective overrides. Preserve the preset's authored RGB curves and color separation; do not try to neutralize its creative look.\n`
      : basePrompt;
    const result = await runCodex([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--sandbox",
      "read-only",
      "--skip-git-repo-check",
      "--image",
      path.resolve(imagePath),
      "--output-schema",
      SCHEMA_PATH,
      "--output-last-message",
      outputPath,
      prompt,
    ], 180_000, { signal });

    const plan = validateAdjustmentPlan(await readCodexJson(outputPath, result, "an adjustment plan"));
    if (lockedPreset && plan.preset !== lockedPreset) {
      throw new Error(`Codex returned preset ${plan.preset}; expected locked preset ${lockedPreset}`);
    }
    return plan;
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

async function createVariantBatchChunk(imagePath, { variantCount, masterCount, batchBrief, signal }) {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "auto-grade-variants-"));
  const outputPath = path.join(temporaryDirectory, "variant-batch.json");
  const schemaPath = path.join(temporaryDirectory, "variant-batch.schema.json");
  try {
    const promptTemplate = await readFile(VARIANTS_PROMPT_PATH, "utf8");
    const prompt = promptTemplate
      .replaceAll("{{CODEX_COUNT}}", String(variantCount))
      .replaceAll("{{MASTER_COUNT}}", String(masterCount))
      .replaceAll("{{BATCH_BRIEF}}", batchBrief);
    const schema = JSON.parse(await readFile(VARIANTS_SCHEMA_PATH, "utf8"));
    schema.properties.variants.minItems = variantCount;
    schema.properties.variants.maxItems = variantCount;
    schema.properties.masterPresetIds.minItems = masterCount;
    schema.properties.masterPresetIds.maxItems = masterCount;
    await writeFile(schemaPath, `${JSON.stringify(schema, null, 2)}\n`, "utf8");
    const result = await runCodex([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--sandbox",
      "read-only",
      "--skip-git-repo-check",
      "--image",
      path.resolve(imagePath),
      "--output-schema",
      schemaPath,
      "--output-last-message",
      outputPath,
      prompt,
    ], 360_000, { signal });

    const batch = await readCodexJson(outputPath, result, "a variant batch");
    return validateVariantBatch(batch, { variantCount, masterCount });
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

export async function createVariantPlansWithCodex(imagePath, { variantCount, masterCount, signal }) {
  if (!Number.isInteger(variantCount) || variantCount < 2 || variantCount > 12) {
    throw new RangeError("Codex variant count must be between 2 and 12");
  }
  if (!Number.isInteger(masterCount) || masterCount < 5 || masterCount > 10) {
    throw new RangeError("Master preset count must be between 5 and 10");
  }

  const chunkSpecs = variantCount <= 5
    ? [{
      variantCount,
      masterCount,
      batchBrief: [
        "Cover the full relevant range for this image.",
        `Use these creativeAxis values exactly once each: ${["faithful", "luminous", "warm", "cool", "monochrome"].slice(0, variantCount).join(", ")}.`,
        "Prefix every variant id with `full-`.",
      ].join(" "),
    }]
    : [
      {
        variantCount: Math.ceil(variantCount / 2),
        masterCount,
        batchBrief: [
          "This is the core half of a larger contact sheet.",
          "Prioritize faithful correction, luminous/editorial, warm, and natural narrative directions.",
          `Use these creativeAxis values exactly once each: ${["faithful", "luminous", "warm", "nostalgic", "cinematic"].slice(0, Math.ceil(variantCount / 2)).join(", ")}.`,
          "Prefix every variant id with `core-`.",
        ].join(" "),
      },
      {
        variantCount: Math.floor(variantCount / 2),
        masterCount,
        batchBrief: [
          "This is the alternative half of a larger contact sheet.",
          "Prioritize cool restrained, muted painterly, bold color-separation, and monochrome directions.",
          `Use these creativeAxis values exactly once each: ${["cool", "muted", "bold", "monochrome", "experimental"].slice(0, Math.floor(variantCount / 2)).join(", ")}.`,
          "Prefix every variant id with `alt-`.",
        ].join(" "),
      },
    ];

  const chunks = await Promise.all(chunkSpecs.map((spec) => (
    createVariantBatchChunk(imagePath, { ...spec, signal })
  )));
  if (chunks.length === 1) return chunks[0];

  const merged = {
    version: "1.0",
    sceneAnalysis: chunks[0].sceneAnalysis,
    masterPresetIds: chunks[0].masterPresetIds,
    variants: chunks.flatMap((chunk) => chunk.variants),
  };
  return validateVariantBatch(merged, { variantCount, masterCount });
}
