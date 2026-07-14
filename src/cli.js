#!/usr/bin/env node
import { access } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { gradeImage } from "./pipeline/grade.js";
import { resolveRawTherapeeCli } from "./engines/rawtherapee/cli.js";
import { availablePresets } from "./contracts/adjustment-plan.js";
import {
  generateVariantGallery,
  renderGallerySelection,
  variantCountLimits,
} from "./pipeline/variants.js";

function parseOptions(tokens) {
  const options = {};
  const positional = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }
    const name = token.slice(2);
    const value = tokens[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${name}`);
    options[name] = value;
    index += 1;
  }
  return { options, positional };
}

function commandExists(command) {
  return new Promise((resolve) => {
    const child = spawn(command, ["--version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

async function doctor() {
  const checks = [];
  try {
    checks.push(["RawTherapee", true, await resolveRawTherapeeCli()]);
  } catch (error) {
    checks.push(["RawTherapee", false, error.message]);
  }
  checks.push(["Codex CLI", await commandExists("codex"), "required for auto, hybrid, and variants modes"]);

  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? "OK" : "MISSING"}  ${name}: ${detail}`);
  }
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
}

async function processImage(tokens) {
  const { options, positional } = parseOptions(tokens);
  const inputPath = positional[0];
  if (!inputPath) throw new Error("Input image path is required");
  await access(inputPath);

  const mode = options.mode ?? "preset";
  const preset = options.preset ?? "natural";
  if (!availablePresets.includes(preset)) {
    throw new Error(`Unknown preset ${preset}. Choose: ${availablePresets.join(", ")}`);
  }
  if (!["preset", "auto", "hybrid"].includes(mode)) {
    throw new Error("mode must be preset, auto, or hybrid");
  }
  const outputPath = options.output ?? path.join(
    path.dirname(inputPath),
    `${path.basename(inputPath, path.extname(inputPath))}-${mode}.jpg`,
  );

  const result = await gradeImage({
    inputPath,
    outputPath,
    mode,
    preset,
    planOutputPath: options["plan-output"],
  });
  console.log(JSON.stringify(result, null, 2));
}

async function variants(tokens) {
  const { options, positional } = parseOptions(tokens);
  const inputPath = positional[0];
  if (!inputPath) throw new Error("Input image path is required");
  await access(inputPath);

  const count = options.count === undefined
    ? variantCountLimits.default
    : Number(options.count);
  if (!Number.isInteger(count)) throw new Error("--count must be an integer");
  const outputDirectory = options["output-dir"] ?? path.join(
    path.dirname(inputPath),
    `${path.basename(inputPath, path.extname(inputPath))}-variants`,
  );
  const previewMaxDimension = options["preview-max"] === undefined
    ? 1600
    : Number(options["preview-max"]);
  if (!Number.isInteger(previewMaxDimension)) throw new Error("--preview-max must be an integer");
  const result = await generateVariantGallery({
    inputPath,
    outputDirectory,
    count,
    previewMaxDimension,
  });
  console.log(JSON.stringify(result, null, 2));
}

async function selectVariant(tokens) {
  const { options, positional } = parseOptions(tokens);
  const manifestPath = positional[0];
  if (!manifestPath) throw new Error("Gallery manifest path is required");
  if (!options.id) throw new Error("--id is required");
  const outputPath = options.output ?? path.join(path.dirname(manifestPath), "selected-full.jpg");
  const result = await renderGallerySelection({
    manifestPath,
    variantId: options.id,
    outputPath,
  });
  console.log(JSON.stringify(result, null, 2));
}

async function main() {
  const [command = "doctor", ...tokens] = process.argv.slice(2);
  if (command === "doctor") return doctor();
  if (command === "process") return processImage(tokens);
  if (command === "variants") return variants(tokens);
  if (command === "select") return selectVariant(tokens);
  throw new Error("Usage: node src/cli.js <doctor|process|variants|select>");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
