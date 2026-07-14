#!/usr/bin/env node
import http from "node:http";
import { createReadStream } from "node:fs";
import { access, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createVariantPlansWithCodex } from "./codex/client.js";
import {
  generateVariantGallery,
  refineGallerySelection,
  renderGallerySelection,
} from "./pipeline/variants.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const JOBS_DIRECTORY = path.join(ROOT, "outputs", "ui-jobs");
const PORT = Number(process.env.UI_API_PORT ?? 8787);
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);
const jobs = new Map();
const controllers = new Map();
const persistenceQueues = new Map();

function jobStatePath(job) {
  return path.join(path.dirname(job.galleryDirectory), "job.json");
}

async function persistJob(job) {
  job.updatedAt = new Date().toISOString();
  const statePath = jobStatePath(job);
  const temporaryPath = `${statePath}.tmp`;
  const snapshot = `${JSON.stringify(job, null, 2)}\n`;
  const previous = persistenceQueues.get(job.id) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    await writeFile(temporaryPath, snapshot, "utf8");
    await rename(temporaryPath, statePath);
  });
  persistenceQueues.set(job.id, next);
  try {
    await next;
  } finally {
    if (persistenceQueues.get(job.id) === next) persistenceQueues.delete(job.id);
  }
}

function isAbortError(error) {
  return error?.name === "AbortError" || /cancel/i.test(error?.message ?? "");
}

function respondJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(`${JSON.stringify(payload)}\n`);
}

function setCors(request, response) {
  const origin = request.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin)) return false;
  if (origin) response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Vary", "Origin");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  return true;
}

async function readBody(request, maximumBytes = MAX_UPLOAD_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maximumBytes) throw new Error("Uploaded image is too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function safeImageExtension(filename, contentType) {
  const extension = path.extname(filename).toLowerCase();
  const allowed = new Set([".jpg", ".jpeg", ".png", ".tif", ".tiff"]);
  if (allowed.has(extension)) return extension;
  if (contentType === "image/png") return ".png";
  if (contentType === "image/tiff") return ".tiff";
  return ".jpg";
}

function publicJob(job) {
  const payload = {
    id: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    message: job.message,
    error: job.error ?? null,
    canRetry: ["error", "cancelled"].includes(job.status),
    completed: job.completed ?? 0,
    total: job.total ?? job.count ?? 0,
    createdAt: job.createdAt ?? null,
    updatedAt: job.updatedAt ?? null,
  };
  if (job.manifest) {
    payload.manifest = {
      ...job.manifest,
      source: {
        ...job.manifest.source,
        url: `/api/jobs/${job.id}/files/${job.manifest.source.image}`,
      },
      variants: job.manifest.variants.map((variant) => ({
        ...variant,
        url: `/api/jobs/${job.id}/files/${variant.image}`,
      })),
    };
  }
  return payload;
}

async function runGallery(job, count) {
  const controller = new AbortController();
  controllers.set(job.id, controller);
  try {
    job.status = "processing";
    job.stage = "analysis";
    job.progress = 16;
    job.completed = 0;
    job.total = count;
    job.operation = { type: "gallery" };
    job.message = "正在理解画面与光线";
    job.error = null;
    await persistJob(job);
    const result = await generateVariantGallery({
      inputPath: job.inputPath,
      outputDirectory: job.galleryDirectory,
      count,
      previewMaxDimension: 1600,
      batchPlanner: async (imagePath, counts) => {
        const batch = await createVariantPlansWithCodex(imagePath, counts);
        return batch;
      },
      signal: controller.signal,
      onProgress: async ({ stage, completed, total, manifest }) => {
        job.manifest = manifest;
        job.stage = stage;
        job.completed = completed;
        job.total = total;
        job.progress = Math.min(94, 8 + Math.round((completed / total) * 86));
        job.message = stage === "planning"
          ? `已有 ${completed} 个经典方向，Codex 正在理解画面`
          : `已完成 ${completed} / ${total} 个调色方向`;
        await persistJob(job);
      },
    });
    job.manifestPath = result.manifestPath;
    job.manifest = result.manifest;
    job.status = "ready";
    job.stage = "complete";
    job.progress = 100;
    job.completed = result.manifest.variants.length;
    job.total = result.manifest.variants.length;
    job.operation = null;
    job.retryOperation = null;
    job.message = "候选方案已准备好";
    await persistJob(job);
  } catch (error) {
    if (isAbortError(error)) {
      job.status = "cancelled";
      job.stage = "cancelled";
      job.error = null;
      job.message = "任务已取消，已完成的预览仍然保留";
    } else {
      job.status = "error";
      job.stage = "error";
      job.error = error instanceof Error ? error.message : String(error);
      job.message = "生成候选时遇到问题";
    }
    job.retryOperation = { type: "gallery" };
    job.operation = null;
    await persistJob(job);
  } finally {
    controllers.delete(job.id);
  }
}

async function runRefinement(job, variantId) {
  const controller = new AbortController();
  controllers.set(job.id, controller);
  try {
    job.status = "processing";
    job.stage = "refining";
    job.progress = 10;
    job.completed = 0;
    job.total = 4;
    job.error = null;
    job.operation = { type: "refinement", variantId };
    job.message = "正在围绕所选方向生成 4 个细微变化";
    await persistJob(job);
    const result = await refineGallerySelection({
      manifestPath: job.manifestPath,
      variantId,
      signal: controller.signal,
      onProgress: async ({ completed, total, variant }) => {
        const variants = (job.manifest?.variants ?? []).filter((item) => item.id !== variant.id);
        variants.push(variant);
        job.manifest = { ...job.manifest, count: variants.length, variants };
        job.completed = completed;
        job.total = total;
        job.progress = 10 + Math.round((completed / total) * 84);
        job.message = `已完成 ${completed} / ${total} 个细化版本`;
        await persistJob(job);
      },
    });
    job.manifest = result.manifest;
    job.status = "ready";
    job.stage = "complete";
    job.progress = 100;
    job.completed = 4;
    job.total = 4;
    job.operation = null;
    job.retryOperation = null;
    job.message = "4 个细化版本已加入胶片条";
    await persistJob(job);
  } catch (error) {
    if (isAbortError(error)) {
      job.status = "cancelled";
      job.stage = "cancelled";
      job.error = null;
      job.message = "细化任务已取消";
    } else {
      job.status = "error";
      job.stage = "error";
      job.error = error instanceof Error ? error.message : String(error);
      job.message = "细化方案时遇到问题";
    }
    job.retryOperation = { type: "refinement", variantId };
    job.operation = null;
    await persistJob(job);
  } finally {
    controllers.delete(job.id);
  }
}

async function restoreJobs() {
  const entries = await readdir(JOBS_DIRECTORY, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const state = JSON.parse(await readFile(path.join(JOBS_DIRECTORY, entry.name, "job.json"), "utf8"));
      jobs.set(state.id, state);
      if (["queued", "processing"].includes(state.status)) {
        state.message = "正在恢复上次未完成的任务";
        if (state.operation?.type === "refinement") void runRefinement(state, state.operation.variantId);
        else void runGallery(state, state.count);
      }
    } catch {
      // Older jobs predate persistent state and remain as files only.
    }
  }
}

function contentTypeFor(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  if ([".jpg", ".jpeg"].includes(extension)) return "image/jpeg";
  if (extension === ".png") return "image/png";
  if ([".tif", ".tiff"].includes(extension)) return "image/tiff";
  if (extension === ".json") return "application/json; charset=utf-8";
  return "application/octet-stream";
}

async function handleRequest(request, response) {
  if (!setCors(request, response)) return respondJson(response, 403, { error: "Origin not allowed" });
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    return response.end();
  }

  const url = new URL(request.url, `http://${request.headers.host}`);
  if (request.method === "GET" && url.pathname === "/api/health") {
    return respondJson(response, 200, { ok: true });
  }

  if (request.method === "GET" && url.pathname === "/api/jobs") {
    const recent = [...jobs.values()]
      .sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
      .slice(0, 20)
      .map(publicJob);
    return respondJson(response, 200, { jobs: recent });
  }

  if (request.method === "POST" && url.pathname === "/api/jobs") {
    const count = Number(url.searchParams.get("count") ?? 16);
    if (!Number.isInteger(count) || count < 10 || count > 20) {
      return respondJson(response, 400, { error: "count must be between 10 and 20" });
    }
    const filename = url.searchParams.get("filename") ?? "upload.jpg";
    const body = await readBody(request);
    if (body.length === 0) return respondJson(response, 400, { error: "Image body is empty" });

    const id = randomUUID();
    const jobDirectory = path.join(JOBS_DIRECTORY, id);
    const galleryDirectory = path.join(jobDirectory, "gallery");
    await mkdir(galleryDirectory, { recursive: true });
    const extension = safeImageExtension(filename, request.headers["content-type"]);
    const inputPath = path.join(jobDirectory, `input${extension}`);
    await writeFile(inputPath, body);
    const job = {
      id,
      createdAt: new Date().toISOString(),
      status: "queued",
      stage: "queued",
      progress: 4,
      message: "图片已接收，准备开始",
      count,
      completed: 0,
      total: count,
      inputPath,
      galleryDirectory,
    };
    jobs.set(id, job);
    await persistJob(job);
    void runGallery(job, count);
    return respondJson(response, 202, publicJob(job));
  }

  const jobMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)$/);
  if (request.method === "GET" && jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) return respondJson(response, 404, { error: "Job not found" });
    return respondJson(response, 200, publicJob(job));
  }

  const retryMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)\/retry$/);
  if (request.method === "POST" && retryMatch) {
    const job = jobs.get(retryMatch[1]);
    if (!job) return respondJson(response, 404, { error: "Job not found" });
    if (!["error", "cancelled"].includes(job.status)) {
      return respondJson(response, 409, { error: "Only failed or cancelled jobs can be retried" });
    }
    job.status = "queued";
    job.stage = "queued";
    job.progress = 4;
    job.error = null;
    job.message = "准备重新生成";
    await persistJob(job);
    if (job.retryOperation?.type === "refinement" && job.manifestPath) {
      void runRefinement(job, job.retryOperation.variantId);
    } else {
      job.manifest = null;
      job.manifestPath = null;
      void runGallery(job, job.count);
    }
    return respondJson(response, 202, publicJob(job));
  }

  const cancelMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)\/cancel$/);
  if (request.method === "POST" && cancelMatch) {
    const job = jobs.get(cancelMatch[1]);
    if (!job) return respondJson(response, 404, { error: "Job not found" });
    if (job.status !== "processing" && job.status !== "queued") {
      return respondJson(response, 409, { error: "Job is not running" });
    }
    controllers.get(job.id)?.abort(new DOMException("Cancelled by user", "AbortError"));
    job.status = "cancelled";
    job.stage = "cancelled";
    job.message = "正在停止任务";
    job.error = null;
    await persistJob(job);
    return respondJson(response, 202, publicJob(job));
  }

  const refineMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)\/refine$/);
  if (request.method === "POST" && refineMatch) {
    const job = jobs.get(refineMatch[1]);
    if (!job?.manifestPath || job.status !== "ready") {
      return respondJson(response, 409, { error: "Gallery is not ready" });
    }
    const body = JSON.parse((await readBody(request, 1024 * 1024)).toString("utf8"));
    const safeId = typeof body.variantId === "string"
      ? body.variantId.replace(/[^a-z0-9-]/g, "")
      : "";
    if (!safeId || safeId !== body.variantId || !job.manifest.variants.some((item) => item.id === safeId)) {
      return respondJson(response, 400, { error: "A valid variantId is required" });
    }
    void runRefinement(job, safeId);
    return respondJson(response, 202, publicJob(job));
  }

  const selectionMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)\/select$/);
  if (request.method === "POST" && selectionMatch) {
    const job = jobs.get(selectionMatch[1]);
    if (!job?.manifestPath) return respondJson(response, 409, { error: "Gallery is not ready" });
    const body = JSON.parse((await readBody(request, 1024 * 1024)).toString("utf8"));
    if (typeof body.variantId !== "string") {
      return respondJson(response, 400, { error: "variantId is required" });
    }
    const safeId = body.variantId.replace(/[^a-z0-9-]/g, "");
    if (safeId !== body.variantId) return respondJson(response, 400, { error: "Invalid variantId" });
    const outputName = `final-${safeId}.jpg`;
    const outputPath = path.join(job.galleryDirectory, outputName);
    await renderGallerySelection({
      manifestPath: job.manifestPath,
      variantId: safeId,
      outputPath,
    });
    return respondJson(response, 200, {
      variantId: safeId,
      filename: outputName,
      url: `/api/jobs/${job.id}/files/${outputName}?download=1`,
    });
  }

  const fileMatch = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)\/files\/([^/]+)$/);
  if (request.method === "GET" && fileMatch) {
    const job = jobs.get(fileMatch[1]);
    if (!job) return respondJson(response, 404, { error: "Job not found" });
    const filename = decodeURIComponent(fileMatch[2]);
    if (path.basename(filename) !== filename) return respondJson(response, 400, { error: "Unsafe path" });
    const filePath = path.join(job.galleryDirectory, filename);
    try {
      await access(filePath);
    } catch {
      return respondJson(response, 404, { error: "File not found" });
    }
    response.setHeader("Content-Type", contentTypeFor(filePath));
    response.setHeader("Cache-Control", "private, max-age=3600");
    if (url.searchParams.get("download") === "1") {
      response.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    }
    response.writeHead(200);
    return createReadStream(filePath).pipe(response);
  }

  return respondJson(response, 404, { error: "Not found" });
}

await mkdir(JOBS_DIRECTORY, { recursive: true });
await restoreJobs();
const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (!response.headersSent) {
      respondJson(response, 500, { error: error instanceof Error ? error.message : String(error) });
    } else {
      response.destroy(error);
    }
  });
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Auto Grade UI API: http://127.0.0.1:${PORT}`);
});
