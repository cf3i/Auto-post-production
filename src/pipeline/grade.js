import { mkdtemp, writeFile, rm, access, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAdjustmentPlanWithCodex } from "../codex/client.js";
import { resolvePresetPath } from "../presets/catalog.js";
import { adjustmentPlanToPP3, resizeToPP3 } from "../engines/rawtherapee/pp3-writer.js";
import { renderWithRawTherapee } from "../engines/rawtherapee/cli.js";

export async function gradeImage({
  inputPath,
  outputPath,
  mode,
  preset = "natural",
  planOutputPath,
  planner = createAdjustmentPlanWithCodex,
  maxDimension,
  signal,
}) {
  const input = path.resolve(inputPath);
  const output = path.resolve(outputPath);
  await access(input);
  await mkdir(path.dirname(output), { recursive: true });

  let plan = null;
  let savedPlanPath = null;
  let selectedPreset = preset;
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "auto-grade-render-"));
  try {
    const profiles = [];
    if (mode === "auto" || mode === "hybrid") {
      const plannerOptions = mode === "hybrid" ? { lockedPreset: preset } : {};
      if (signal !== undefined) plannerOptions.signal = signal;
      plan = await planner(input, plannerOptions);
      selectedPreset = mode === "hybrid" ? preset : plan.preset;
      savedPlanPath = path.resolve(planOutputPath ?? `${output}.plan.json`);
      await mkdir(path.dirname(savedPlanPath), { recursive: true });
      await writeFile(savedPlanPath, `${JSON.stringify(plan, null, 2)}\n`, "utf8");
    } else if (mode !== "preset") {
      throw new Error("mode must be preset, auto, or hybrid");
    }

    profiles.push(resolvePresetPath(selectedPreset));
    if (plan) {
      const overridePath = path.join(temporaryDirectory, "codex-overrides.pp3");
      await writeFile(overridePath, adjustmentPlanToPP3(plan), "utf8");
      profiles.push(overridePath);
    }
    if (maxDimension !== undefined) {
      const resizePath = path.join(temporaryDirectory, "preview-resize.pp3");
      await writeFile(resizePath, resizeToPP3(maxDimension), "utf8");
      profiles.push(resizePath);
    }

    const render = await renderWithRawTherapee({
      inputPath: input,
      outputPath: output,
      profiles,
      signal,
    });
    return { ...render, mode, preset: selectedPreset, planPath: savedPlanPath, plan };
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
