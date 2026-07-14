import test from "node:test";
import assert from "node:assert/strict";
import { access, chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  generateVariantGallery,
  refineGallerySelection,
  renderGallerySelection,
} from "../src/pipeline/variants.js";

function makePlan(index) {
  return {
    version: "1.0",
    preset: ["natural", "portrait", "landscape", "cinematic", "warm"][index],
    confidence: 0.8,
    summary: `Image-specific correction for candidate ${index + 1}.`,
    global: {
      exposureEv: index * 0.1,
      brightness: index,
      contrast: index * 2,
      saturation: index - 2,
      highlightCompression: 20 + index,
      shadowCompression: 10 + index,
      black: index - 2,
    },
    whiteBalance: { mode: "camera", temperature: 6500, green: 1 },
    localAdjustments: [],
  };
}

const creativeAxes = ["faithful", "luminous", "warm", "cool", "monochrome"];

test("generates a 10-image selection manifest from master and Codex variants", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "auto-grade-variants-test-"));
  const fakeEngine = path.join(directory, "rawtherapee-cli");
  const inputPath = path.join(directory, "input.jpg");
  const outputDirectory = path.join(directory, "gallery");
  const previousEngine = process.env.RAWTHERAPEE_CLI;
  const progressEvents = [];

  try {
    await writeFile(
      fakeEngine,
      [
        "#!/usr/bin/env node",
        'const fs = require("node:fs");',
        "const args = process.argv.slice(2);",
        'if (args.includes("-v")) { console.log("RawTherapee, version test"); process.exit(255); }',
        'const output = args[args.indexOf("-o") + 1];',
        'fs.writeFileSync(output, "rendered");',
      ].join("\n"),
      "utf8",
    );
    await chmod(fakeEngine, 0o755);
    await writeFile(inputPath, "source", "utf8");
    process.env.RAWTHERAPEE_CLI = fakeEngine;

    const result = await generateVariantGallery({
      inputPath,
      outputDirectory,
      count: 10,
      onProgress: async (event) => progressEvents.push(event),
      batchPlanner: async (_image, { variantCount, masterCount }) => ({
        version: "1.0",
        sceneAnalysis: {
          scene: "测试画面",
          lighting: "柔和测试光",
          palette: "中性色",
          tonalRisks: "无明显风险",
          localOpportunities: [],
        },
        masterPresetIds: [
          "doyle-neon", "eggleston-dye", "leiter-rain", "crewdson-twilight",
          "fanho-noir",
        ].slice(0, masterCount),
        variants: Array.from({ length: variantCount }, (_, index) => ({
          id: `choice-${index + 1}`,
          title: `Choice ${index + 1}`,
          intent: `Distinct grading direction ${index + 1}.`,
          creativeAxis: creativeAxes[index],
          plan: makePlan(index),
        })),
      }),
    });

    const manifest = JSON.parse(await readFile(result.manifestPath, "utf8"));
    assert.equal(manifest.count, 10);
    assert.deepEqual(manifest.groups, { masterPresetCount: 5, codexCount: 5, refinementCount: 0, masterLibraryCount: 12 });
    assert.equal(manifest.variants.filter((item) => item.kind === "master-preset").length, 5);
    assert.equal(manifest.variants.filter((item) => item.kind === "codex").length, 5);
    assert.equal(manifest.source.image, "original.jpg");
    assert.equal(manifest.previewMaxDimension, 1600);
    assert.ok(progressEvents.some((event) => event.stage === "instant-rendering" && event.completed > 0));
    assert.equal(progressEvents.at(-1).completed, 10);
    await access(path.join(outputDirectory, "original.jpg"));
    await Promise.all(manifest.variants.map((item) => access(path.join(outputDirectory, item.image))));

    const selectedOutput = path.join(directory, "selected-full.jpg");
    const codexVariant = manifest.variants.find((item) => item.kind === "codex");
    const selected = await renderGallerySelection({
      manifestPath: result.manifestPath,
      variantId: codexVariant.id,
      outputPath: selectedOutput,
    });
    assert.equal(selected.preset, codexVariant.preset);
    await access(selectedOutput);

    const refined = await refineGallerySelection({
      manifestPath: result.manifestPath,
      variantId: codexVariant.id,
    });
    assert.equal(refined.variants.length, 4);
    assert.equal(refined.manifest.count, 14);
    assert.equal(refined.manifest.groups.refinementCount, 4);
    assert.ok(refined.variants.every((item) => item.kind === "refinement"));
    await Promise.all(refined.variants.map((item) => access(path.join(outputDirectory, item.image))));
  } finally {
    if (previousEngine === undefined) delete process.env.RAWTHERAPEE_CLI;
    else process.env.RAWTHERAPEE_CLI = previousEngine;
    await rm(directory, { recursive: true, force: true });
  }
});
