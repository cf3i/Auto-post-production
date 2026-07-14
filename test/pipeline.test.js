import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gradeImage } from "../src/pipeline/grade.js";

test("preset pipeline delegates rendering to the configured engine executable", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "auto-grade-pipeline-test-"));
  const fakeEngine = path.join(directory, "rawtherapee-cli");
  const inputPath = path.join(directory, "input.jpg");
  const outputPath = path.join(directory, "output.jpg");
  const previousEngine = process.env.RAWTHERAPEE_CLI;

  try {
    await writeFile(
      fakeEngine,
      [
        "#!/usr/bin/env node",
        'const fs = require("node:fs");',
        "const args = process.argv.slice(2);",
        'if (args.includes("-v")) { console.log("RawTherapee, version test"); process.exit(255); }',
        'const output = args[args.indexOf("-o") + 1];',
        'fs.writeFileSync(output, JSON.stringify(args));',
      ].join("\n"),
      "utf8",
    );
    await chmod(fakeEngine, 0o755);
    await writeFile(inputPath, "fixture", "utf8");
    process.env.RAWTHERAPEE_CLI = fakeEngine;

    const result = await gradeImage({
      inputPath,
      outputPath,
      mode: "preset",
      preset: "portrait",
    });

    const argumentsUsed = JSON.parse(await readFile(outputPath, "utf8"));
    assert.equal(result.preset, "portrait");
    assert.equal(result.plan, null);
    assert.ok(argumentsUsed.some((value) => value.endsWith("portrait.pp3")));
    assert.deepEqual(argumentsUsed.slice(-2), ["-c", inputPath]);
  } finally {
    if (previousEngine === undefined) delete process.env.RAWTHERAPEE_CLI;
    else process.env.RAWTHERAPEE_CLI = previousEngine;
    await rm(directory, { recursive: true, force: true });
  }
});

test("hybrid mode locks the authored preset and layers Codex corrections after it", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "auto-grade-hybrid-test-"));
  const fakeEngine = path.join(directory, "rawtherapee-cli");
  const inputPath = path.join(directory, "input.jpg");
  const outputPath = path.join(directory, "output.jpg");
  const previousEngine = process.env.RAWTHERAPEE_CLI;
  const plan = {
    version: "1.0",
    preset: "doyle-neon",
    confidence: 0.9,
    summary: "Protect neon highlights without neutralizing the authored cyan and orange separation.",
    global: {
      exposureEv: -0.1,
      brightness: 0,
      contrast: 4,
      saturation: -2,
      highlightCompression: 30,
      shadowCompression: 8,
      black: 2,
    },
    whiteBalance: { mode: "camera", temperature: 6500, green: 1 },
    localAdjustments: [],
  };

  try {
    await writeFile(
      fakeEngine,
      [
        "#!/usr/bin/env node",
        'const fs = require("node:fs");',
        "const args = process.argv.slice(2);",
        'if (args.includes("-v")) { console.log("RawTherapee, version test"); process.exit(255); }',
        'const output = args[args.indexOf("-o") + 1];',
        'fs.writeFileSync(output, JSON.stringify(args));',
      ].join("\n"),
      "utf8",
    );
    await chmod(fakeEngine, 0o755);
    await writeFile(inputPath, "fixture", "utf8");
    process.env.RAWTHERAPEE_CLI = fakeEngine;

    let plannerOptions;
    const result = await gradeImage({
      inputPath,
      outputPath,
      mode: "hybrid",
      preset: "doyle-neon",
      planner: async (_imagePath, options) => {
        plannerOptions = options;
        return plan;
      },
    });

    const argumentsUsed = JSON.parse(await readFile(outputPath, "utf8"));
    const profileIndexes = argumentsUsed
      .map((value, index) => (value === "-p" ? index : -1))
      .filter((index) => index >= 0);
    assert.deepEqual(plannerOptions, { lockedPreset: "doyle-neon" });
    assert.equal(result.preset, "doyle-neon");
    assert.equal(result.plan, plan);
    assert.equal(profileIndexes.length, 2);
    assert.ok(argumentsUsed[profileIndexes[0] + 1].endsWith("doyle-neon.pp3"));
    assert.ok(argumentsUsed[profileIndexes[1] + 1].endsWith("codex-overrides.pp3"));
  } finally {
    if (previousEngine === undefined) delete process.env.RAWTHERAPEE_CLI;
    else process.env.RAWTHERAPEE_CLI = previousEngine;
    await rm(directory, { recursive: true, force: true });
  }
});
