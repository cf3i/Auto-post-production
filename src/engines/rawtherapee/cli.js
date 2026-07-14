import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";

const MACOS_CANDIDATES = [
  "/opt/homebrew/bin/rawtherapee-cli",
  "/usr/local/bin/rawtherapee-cli",
  "/Applications/RawTherapee.app/Contents/MacOS/rawtherapee-cli",
];

function run(command, args, { timeoutMs = 120_000, signal: optionsSignal } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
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
    child.on("close", (code, closeSignal) => {
      clearTimeout(timer);
      optionsSignal?.removeEventListener("abort", onAbort);
      if (aborted) return reject(optionsSignal.reason ?? new DOMException("Cancelled", "AbortError"));
      if (timedOut) return reject(new Error(`${command} timed out after ${Math.round(timeoutMs / 1000)} seconds`));
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(`${command} failed (${closeSignal ?? code}): ${stderr || stdout}`));
    });
  });
}

async function isExecutable(candidate) {
  if (!candidate || !candidate.includes(path.sep)) return false;
  try {
    await access(candidate, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function probeRawTherapee(command) {
  return new Promise((resolve) => {
    const child = spawn(command, ["-v"], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("error", () => resolve(false));
    child.on("close", (_code, signal) => {
      // RawTherapee 5.12 prints valid version output but exits 255 for -v.
      resolve(signal === null && output.includes("RawTherapee, version"));
    });
  });
}

export async function resolveRawTherapeeCli() {
  if (process.env.RAWTHERAPEE_CLI) {
    if (
      !(await isExecutable(process.env.RAWTHERAPEE_CLI)) ||
      !(await probeRawTherapee(process.env.RAWTHERAPEE_CLI))
    ) {
      throw new Error(`RAWTHERAPEE_CLI is not a working CLI: ${process.env.RAWTHERAPEE_CLI}`);
    }
    return process.env.RAWTHERAPEE_CLI;
  }

  if (await probeRawTherapee("rawtherapee-cli")) return "rawtherapee-cli";

  for (const candidate of MACOS_CANDIDATES) {
    if (await isExecutable(candidate) && await probeRawTherapee(candidate)) return candidate;
  }

  throw new Error(
    "rawtherapee-cli was not found. Install RawTherapee or set RAWTHERAPEE_CLI.",
  );
}

export function buildRawTherapeeArguments({ inputPath, outputPath, profiles, quality = 95 }) {
  if (!inputPath || !outputPath) throw new Error("inputPath and outputPath are required");
  if (!Array.isArray(profiles) || profiles.length === 0) {
    throw new Error("At least one PP3 profile is required");
  }

  const extension = path.extname(outputPath).toLowerCase();
  const args = ["-Y", "-o", outputPath];
  for (const profile of profiles) args.push("-p", profile);

  if ([".jpg", ".jpeg"].includes(extension)) {
    args.push(`-j${quality}`, "-js3");
  } else if ([".tif", ".tiff"].includes(extension)) {
    args.push("-tz", "-b16");
  } else if (extension === ".png") {
    args.push("-n", "-b16");
  } else {
    throw new Error(`Unsupported output format: ${extension || "none"}`);
  }

  // RawTherapee requires -c to be the final option.
  args.push("-c", inputPath);
  return args;
}

export async function renderWithRawTherapee(options) {
  const command = await resolveRawTherapeeCli();
  const args = buildRawTherapeeArguments(options);
  await run(command, args, { signal: options.signal });
  return { engine: "rawtherapee", command, outputPath: options.outputPath };
}
