import test from "node:test";
import assert from "node:assert/strict";
import { buildRawTherapeeArguments } from "../src/engines/rawtherapee/cli.js";

test("builds JPEG arguments and keeps -c last", () => {
  const args = buildRawTherapeeArguments({
    inputPath: "/tmp/input.jpg",
    outputPath: "/tmp/output.jpg",
    profiles: ["/tmp/base.pp3", "/tmp/override.pp3"],
  });
  assert.deepEqual(args.slice(-2), ["-c", "/tmp/input.jpg"]);
  assert.ok(args.includes("-j95"));
  assert.equal(args.filter((item) => item === "-p").length, 2);
});

test("selects 16-bit PNG output", () => {
  const args = buildRawTherapeeArguments({
    inputPath: "input.raw",
    outputPath: "output.png",
    profiles: ["base.pp3"],
  });
  assert.ok(args.includes("-n"));
  assert.ok(args.includes("-b16"));
});

test("rejects unsupported output extensions", () => {
  assert.throws(
    () => buildRawTherapeeArguments({
      inputPath: "input.jpg",
      outputPath: "output.webp",
      profiles: ["base.pp3"],
    }),
    /Unsupported output format/,
  );
});
