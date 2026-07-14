import { readFile, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAdjustmentPlan } from "../contracts/adjustment-plan.js";
import { validateVariantBatch } from "../contracts/variant-batch.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROMPT_PATH = path.join(HERE, "prompt.md");
const SCHEMA_PATH = path.resolve(HERE, "../contracts/adjustment-plan.schema.json");
const VARIANTS_PROMPT_PATH = path.join(HERE, "variants-prompt.md");
const VARIANTS_SCHEMA_PATH = path.resolve(HERE, "../contracts/variant-batch.schema.json");

function runCodex(args, timeoutMs = 180_000) {
  return new Promise((resolve, reject) => {
    const child = spawn("codex", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(`codex exec failed (${signal ?? code}): ${stderr || stdout}`));
    });
  });
}

export async function createAdjustmentPlanWithCodex(imagePath, { lockedPreset } = {}) {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "auto-grade-codex-"));
  const outputPath = path.join(temporaryDirectory, "adjustment-plan.json");
  try {
    const basePrompt = await readFile(PROMPT_PATH, "utf8");
    const prompt = lockedPreset
      ? `${basePrompt}\nThe user has locked the base style to \`${lockedPreset}\`. Return that exact value in \`preset\`. Analyze the image only to provide restrained corrective overrides. Preserve the preset's authored RGB curves and color separation; do not try to neutralize its creative look.\n`
      : basePrompt;
    await runCodex([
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
    ]);

    const plan = validateAdjustmentPlan(JSON.parse(await readFile(outputPath, "utf8")));
    if (lockedPreset && plan.preset !== lockedPreset) {
      throw new Error(`Codex returned preset ${plan.preset}; expected locked preset ${lockedPreset}`);
    }
    return plan;
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

export async function createVariantPlansWithCodex(imagePath, count) {
  if (!Number.isInteger(count) || count < 2 || count > 12) {
    throw new RangeError("Codex variant count must be between 2 and 12");
  }
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "auto-grade-variants-"));
  const outputPath = path.join(temporaryDirectory, "variant-batch.json");
  try {
    const promptTemplate = await readFile(VARIANTS_PROMPT_PATH, "utf8");
    const prompt = promptTemplate.replace("{{COUNT}}", String(count));
    await runCodex([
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
      VARIANTS_SCHEMA_PATH,
      "--output-last-message",
      outputPath,
      prompt,
    ]);

    const batch = JSON.parse(await readFile(outputPath, "utf8"));
    return validateVariantBatch(batch, count);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
