"use client";

/* Dynamic local/API image URLs cannot use Next's build-time image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8787";

type Variant = {
  index: number;
  id: string;
  kind: "master-preset" | "codex" | "refinement";
  title: string;
  intent: string;
  preset: string;
  url: string;
  maskCount: number;
  creativeAxis?: string | null;
  sourceVariantId?: string;
};

type Manifest = {
  source: { name: string; url: string };
  count: number;
  groups: { masterPresetCount: number; codexCount: number; refinementCount?: number; masterLibraryCount: number };
  sceneAnalysis: {
    scene: string;
    lighting: string;
    palette: string;
    tonalRisks: string;
    localOpportunities: string[];
  } | null;
  variants: Variant[];
};

type Job = {
  id: string;
  status: "queued" | "processing" | "ready" | "error" | "cancelled";
  stage: string;
  progress: number;
  message: string;
  error: string | null;
  manifest?: Manifest;
  canRetry?: boolean;
  completed?: number;
  total?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
};

type VariantFilter = "all" | "master-preset" | "codex" | "refinement";
type CompareMode = "grade" | "split" | "candidates";

function absoluteUrl(relativeUrl: string) {
  return relativeUrl.startsWith("http") ? relativeUrl : `${API_BASE}${relativeUrl}`;
}

function UploadMark() {
  return (
    <span className="upload-mark" aria-hidden="true">
      <span />
      <span />
    </span>
  );
}

export function ColorStudio() {
  const fileInput = useRef<HTMLInputElement>(null);
  const filmstrip = useRef<HTMLDivElement>(null);
  const localPreviewRef = useRef<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [count, setCount] = useState(16);
  const [job, setJob] = useState<Job | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<VariantFilter>("all");
  const [compareMode, setCompareMode] = useState<CompareMode>("grade");
  const [splitPosition, setSplitPosition] = useState(50);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [uiError, setUiError] = useState<string | null>(null);
  const jobId = job?.id;
  const jobStatus = job?.status;

  useEffect(() => {
    let active = true;
    async function restoreRecentJob() {
      try {
        const response = await fetch(`${API_BASE}/api/jobs`);
        if (!response.ok) return;
        const result = await response.json() as { jobs?: Job[] };
        const recent = result.jobs?.[0];
        if (!active || !recent) return;
        if (window.sessionStorage.getItem("lumen-dismissed-job") === recent.id) return;
        setJob(recent);
        if (recent.manifest?.variants.length) setSelectedId(recent.manifest.variants[0].id);
      } catch {
        // The regular upload flow will surface connection errors when needed.
      }
    }
    void restoreRecentJob();
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
  }, []);

  useEffect(() => {
    if (!jobId || ["ready", "error", "cancelled"].includes(jobStatus ?? "")) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE}/api/jobs/${jobId}`);
        if (!response.ok) throw new Error("无法读取生成进度");
        const next = await response.json() as Job;
        setJob(next);
        if (next.manifest?.variants.length) {
          setSelectedId((current) => current ?? next.manifest?.variants[0].id ?? null);
        }
      } catch (error) {
        setUiError(error instanceof Error ? error.message : "本地服务连接失败");
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [jobId, jobStatus]);

  const manifest = job?.manifest;
  const selected = useMemo(
    () => manifest?.variants.find((variant) => variant.id === selectedId) ?? null,
    [manifest, selectedId],
  );
  const masterVariants = manifest?.variants.filter((variant) => variant.kind === "master-preset") ?? [];
  const codexVariants = manifest?.variants.filter((variant) => variant.kind === "codex") ?? [];
  const refinementVariants = manifest?.variants.filter((variant) => variant.kind === "refinement") ?? [];
  const visibleVariants = useMemo(
    () => filter === "all"
      ? manifest?.variants ?? []
      : manifest?.variants.filter((variant) => variant.kind === filter) ?? [],
    [filter, manifest],
  );
  const selectedIndex = manifest?.variants.findIndex((variant) => variant.id === selectedId) ?? -1;
  const comparisonVariants = shortlistedIds
    .map((id) => manifest?.variants.find((variant) => variant.id === id))
    .filter((variant): variant is Variant => Boolean(variant))
    .slice(-2);
  const effectiveCompareMode = compareMode === "candidates" && comparisonVariants.length < 2
    ? "grade"
    : compareMode;

  useEffect(() => {
    const strip = filmstrip.current;
    if (!strip || !selectedId) return;
    const card = strip.querySelector<HTMLElement>(`[data-variant-id="${selectedId}"]`);
    if (!card) return;
    strip.scrollTo({
      left: card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [selectedId, filter]);

  useEffect(() => {
    if (jobStatus !== "ready" || visibleVariants.length === 0) return;
    function move(delta: number) {
      const current = visibleVariants.findIndex((variant) => variant.id === selectedId);
      const next = current < 0
        ? 0
        : (current + delta + visibleVariants.length) % visibleVariants.length;
      setSelectedId(visibleVariants[next].id);
    }
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea") || target.isContentEditable) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        move(-1);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        move(1);
      }
      if (event.code === "Space" && !target.closest("button, a")) {
        event.preventDefault();
        setShowOriginal(true);
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code === "Space") setShowOriginal(false);
    }
    function onBlur() {
      setShowOriginal(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [jobStatus, selectedId, visibleVariants]);

  function chooseFile(nextFile?: File) {
    if (!nextFile) return;
    if (!nextFile.type.startsWith("image/")) {
      setUiError("请选择 JPEG、PNG 或 TIFF 图片");
      return;
    }
    setUiError(null);
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
    const previewUrl = URL.createObjectURL(nextFile);
    localPreviewRef.current = previewUrl;
    setLocalPreview(previewUrl);
    setFile(nextFile);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    chooseFile(event.dataTransfer.files[0]);
  }

  async function generate() {
    if (!file) return;
    setIsUploading(true);
    setUiError(null);
    try {
      const response = await fetch(
        `${API_BASE}/api/jobs?count=${count}&filename=${encodeURIComponent(file.name)}`,
        { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "无法开始调色任务");
      window.sessionStorage.removeItem("lumen-dismissed-job");
      setJob(result as Job);
    } catch (error) {
      setUiError(error instanceof Error ? error.message : "本地服务连接失败");
    } finally {
      setIsUploading(false);
    }
  }

  async function exportSelected() {
    if (!job || !selected) return;
    setIsExporting(true);
    setUiError(null);
    try {
      const response = await fetch(`${API_BASE}/api/jobs/${job.id}/select`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: selected.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "导出失败");
      const link = document.createElement("a");
      link.href = absoluteUrl(result.url);
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      setUiError(error instanceof Error ? error.message : "导出失败");
    } finally {
      setIsExporting(false);
    }
  }

  async function refineSelected() {
    if (!job || !selected || job.status !== "ready") return;
    setIsRefining(true);
    setUiError(null);
    try {
      const response = await fetch(`${API_BASE}/api/jobs/${job.id}/refine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: selected.id }),
      });
      const result = await response.json() as Job & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "无法细化当前方案");
      setJob(result);
    } catch (error) {
      setUiError(error instanceof Error ? error.message : "无法细化当前方案");
    } finally {
      setIsRefining(false);
    }
  }

  async function cancelJob() {
    if (!job || !["queued", "processing"].includes(job.status)) return;
    try {
      const response = await fetch(`${API_BASE}/api/jobs/${job.id}/cancel`, { method: "POST" });
      const result = await response.json() as Job & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "无法取消任务");
      setJob(result);
    } catch (error) {
      setUiError(error instanceof Error ? error.message : "无法取消任务");
    }
  }

  async function retryJob() {
    if (!job) return;
    setUiError(null);
    try {
      const response = await fetch(`${API_BASE}/api/jobs/${job.id}/retry`, { method: "POST" });
      const result = await response.json() as Job & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "无法重试任务");
      setSelectedId(null);
      setShortlistedIds([]);
      setJob(result);
    } catch (error) {
      setUiError(error instanceof Error ? error.message : "无法重试任务");
    }
  }

  function toggleShortlist() {
    if (!selected) return;
    setShortlistedIds((current) => current.includes(selected.id)
      ? current.filter((id) => id !== selected.id)
      : [...current, selected.id]);
  }

  function reset() {
    if (job?.id) window.sessionStorage.setItem("lumen-dismissed-job", job.id);
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
    localPreviewRef.current = null;
    setLocalPreview(null);
    setFile(null);
    setJob(null);
    setSelectedId(null);
    setFilter("all");
    setCompareMode("grade");
    setShowOriginal(false);
    setShortlistedIds([]);
    setUiError(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  const isProcessing = job && ["queued", "processing"].includes(job.status);
  const hasResults = Boolean(manifest?.variants.length);

  function applyFilter(nextFilter: VariantFilter) {
    setFilter(nextFilter);
    const nextVariants = nextFilter === "all"
      ? manifest?.variants
      : manifest?.variants.filter((variant) => variant.kind === nextFilter);
    if (nextVariants?.length && !nextVariants.some((variant) => variant.id === selectedId)) {
      setSelectedId(nextVariants[0].id);
    }
  }

  function moveSelection(delta: number) {
    if (visibleVariants.length === 0) return;
    const current = visibleVariants.findIndex((variant) => variant.id === selectedId);
    const next = current < 0
      ? 0
      : (current + delta + visibleVariants.length) % visibleVariants.length;
    setSelectedId(visibleVariants[next].id);
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Lumen 首页">
          <span className="brand-dot" />
          LUMEN
        </a>
        <div className="privacy-note"><span />本地渲染 · 无自建上传服务</div>
      </header>

      <div id="top" className={`page-shell ${hasResults ? "has-results" : ""}`}>
        {!job && (
          <section className="intro-section">
            <div className="eyebrow">AUTO COLOR STUDIO</div>
            <h1>一张照片，<br />多种可能。</h1>
            <p className="intro-copy">上传照片，同时获得大师风格预设与 Codex 为画面定制的调色方向。你只需要挑选最喜欢的一张。</p>

            <div
              className={`upload-zone ${isDragging ? "is-dragging" : ""} ${file ? "has-file" : ""}`}
              onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => setIsDragging(false)}
              onDrop={onDrop}
            >
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/tiff"
                onChange={(event) => chooseFile(event.target.files?.[0])}
                aria-label="选择照片"
              />
              {localPreview ? (
                <div className="upload-preview">
                  <img src={localPreview} alt="待处理照片预览" />
                  <div className="upload-file-copy">
                    <strong>{file?.name}</strong>
                    <span>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : ""}</span>
                  </div>
                  <button className="text-button" type="button" onClick={() => fileInput.current?.click()}>更换</button>
                </div>
              ) : (
                <button className="upload-trigger" type="button" onClick={() => fileInput.current?.click()}>
                  <UploadMark />
                  <strong>拖入照片，或点击选择</strong>
                  <span>JPEG · PNG · TIFF，最大 100 MB</span>
                </button>
              )}
            </div>

            <div className="generation-controls">
              <div className="count-control" aria-label="候选数量">
                <span>生成数量</span>
                {[10, 16, 20].map((value) => (
                  <button
                    key={value}
                    className={count === value ? "is-active" : ""}
                    type="button"
                    onClick={() => setCount(value)}
                  >{value}</button>
                ))}
              </div>
              <button className="primary-button" type="button" disabled={!file || isUploading} onClick={generate}>
                {isUploading ? "正在上传…" : `生成 ${count} 个方案`}
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </section>
        )}

        {isProcessing && !hasResults && (
          <section className="processing-section" aria-live="polite">
            <div className="processing-topline">
              <div>
                <div className="eyebrow">GENERATING</div>
                <h2>{job.message}</h2>
              </div>
              <strong>{job.progress}%</strong>
            </div>
            <div className="progress-track"><span style={{ width: `${job.progress}%` }} /></div>
            <div className="processing-grid">
              <div className="source-card">
                {localPreview && <img src={localPreview} alt="正在处理的原图" />}
                <span>原图</span>
              </div>
              {Array.from({ length: 7 }, (_, index) => <div className="skeleton-card" key={index} />)}
            </div>
            <p className="processing-footnote">正在准备经典摄影风格与 Codex 定制方向，RawTherapee 随后会逐一渲染预览。</p>
            <button className="secondary-button cancel-button" type="button" onClick={cancelJob}>取消任务</button>
          </section>
        )}

        {manifest && manifest.variants.length > 0 && (
          <section className="studio-section">
            <div className="studio-topbar">
              <div className="studio-position">
                <span>{String(selectedIndex + 1).padStart(2, "0")} / {String(manifest.count).padStart(2, "0")}</span>
                <strong>选择你的色彩</strong>
              </div>
              <div className="studio-actions">
                <span>{isProcessing ? `${job.message} · ${job.completed ?? manifest.variants.length}/${job.total ?? manifest.count}` : `已收藏 ${shortlistedIds.length} · ← → 切换 · 空格看原图`}</span>
                {isProcessing
                  ? <button className="secondary-button" type="button" onClick={cancelJob}>取消</button>
                  : <button className="secondary-button" type="button" onClick={reset}>换一张照片</button>}
              </div>
            </div>

            <div className="studio-workspace">
              <div className="viewer-column">
                <div className={`viewer-stage ${showOriginal ? "is-showing-original" : ""}`}>
                  {effectiveCompareMode === "candidates" && comparisonVariants.length === 2 ? (
                    <div className="candidate-compare">
                      {comparisonVariants.map((variant) => (
                        <figure key={variant.id}>
                          <img src={absoluteUrl(variant.url)} alt={`${variant.title} 候选对比`} />
                          <figcaption>{variant.title}</figcaption>
                        </figure>
                      ))}
                    </div>
                  ) : (
                    <>
                      {selected && (
                        <img className="viewer-image viewer-grade" src={absoluteUrl(selected.url)} alt={`${selected.title} 调色预览`} />
                      )}
                      {(showOriginal || effectiveCompareMode === "split") && (
                        <img
                          className="viewer-image viewer-original"
                          style={effectiveCompareMode === "split" && !showOriginal ? { clipPath: `inset(0 ${100 - splitPosition}% 0 0)` } : undefined}
                          src={absoluteUrl(manifest.source.url)}
                          alt="原图"
                        />
                      )}
                      {effectiveCompareMode === "split" && !showOriginal && (
                        <>
                          <span className="split-label original-label">原图</span>
                          <span className="split-label grade-label">调色</span>
                          <span className="split-divider" style={{ left: `${splitPosition}%` }}><i /></span>
                          <input className="split-range" type="range" min="5" max="95" value={splitPosition} onChange={(event) => setSplitPosition(Number(event.target.value))} aria-label="调整原图和调色图的分割位置" />
                        </>
                      )}
                      <span className={`source-badge ${selected?.kind === "master-preset" ? "is-master" : "is-codex"}`}>
                        {showOriginal
                          ? "原图"
                          : selected?.kind === "master-preset"
                            ? "经典风格 · 即时预览"
                            : selected?.kind === "refinement"
                              ? `所选方向 · 本地细化${selected.maskCount ? ` · ${selected.maskCount} 个蒙版` : ""}`
                              : `Codex · 照片定制${selected?.maskCount ? ` · ${selected.maskCount} 个蒙版` : ""}`}
                      </span>
                    </>
                  )}
                </div>
                <div className="viewer-toolbar">
                  <div className="compare-toggle" aria-label="对比方式">
                    <button className={effectiveCompareMode === "grade" ? "is-active" : ""} type="button" onClick={() => setCompareMode("grade")}>调色图</button>
                    <button className={effectiveCompareMode === "split" ? "is-active" : ""} type="button" onClick={() => setCompareMode("split")}>分屏对比</button>
                    {comparisonVariants.length === 2 && <button className={effectiveCompareMode === "candidates" ? "is-active" : ""} type="button" onClick={() => setCompareMode("candidates")}>候选 A/B</button>}
                  </div>
                  <button
                    className={`hold-original ${showOriginal ? "is-active" : ""}`}
                    type="button"
                    onPointerDown={() => setShowOriginal(true)}
                    onPointerUp={() => setShowOriginal(false)}
                    onPointerLeave={() => setShowOriginal(false)}
                    onPointerCancel={() => setShowOriginal(false)}
                    onContextMenu={(event) => event.preventDefault()}
                  >按住看原图</button>
                  <div className="step-controls">
                    <button type="button" onClick={() => moveSelection(-1)} aria-label="上一个方案">←</button>
                    <button type="button" onClick={() => moveSelection(1)} aria-label="下一个方案">→</button>
                  </div>
                </div>
              </div>

              <aside className="selection-panel">
                <div>
                  <span className={`selection-source ${selected?.kind === "master-preset" ? "is-master" : "is-codex"}`}>
                    {selected?.kind === "master-preset" ? "大师启发风格" : selected?.kind === "refinement" ? "所选方向细化" : "Codex 定制方案"}
                  </span>
                  <h2>{selected?.title}</h2>
                  <p>{selected?.intent}</p>
                </div>
                <div className="selection-meta">
                  <span>方案来源</span>
                  <strong>{selected?.kind === "master-preset"
                    ? `来自 ${manifest.groups.masterLibraryCount} 种经典风格库，参数固定可复现`
                    : selected?.kind === "refinement"
                      ? "根据所选方向在本地快速生成，不需要再次等待 Codex"
                    : selected?.maskCount
                      ? `根据当前照片生成，并使用 ${selected.maskCount} 个局部蒙版`
                      : "根据当前照片生成；此方案判断全局调整更合适"}</strong>
                </div>
                <div className="selection-buttons">
                  <button className={`shortlist-button ${selected && shortlistedIds.includes(selected.id) ? "is-active" : ""}`} type="button" onClick={toggleShortlist}>
                    {selected && shortlistedIds.includes(selected.id) ? "已加入候选" : "加入候选"}
                  </button>
                  <button className="refine-button" type="button" onClick={refineSelected} disabled={isRefining || job.status !== "ready"}>
                    {isRefining ? "正在开始…" : "基于此方向细化 4 张"}
                  </button>
                  <button className="studio-export" type="button" onClick={exportSelected} disabled={isExporting || job.status !== "ready"}>
                    {isExporting ? "正在渲染全尺寸…" : job.status !== "ready" ? "全部完成后可导出" : "导出全分辨率"}
                    <span aria-hidden="true">↓</span>
                  </button>
                </div>
              </aside>
            </div>

            <div className="filmstrip-panel">
              <div className="filter-tabs" aria-label="筛选调色方案">
                <button className={filter === "all" ? "is-active" : ""} type="button" onClick={() => applyFilter("all")}>全部 <span>{isProcessing ? `${manifest.variants.length}/${manifest.count}` : manifest.count}</span></button>
                <button className={filter === "master-preset" ? "is-active" : ""} type="button" onClick={() => applyFilter("master-preset")}>经典风格 <span>{masterVariants.length}</span></button>
                <button className={filter === "codex" ? "is-active" : ""} type="button" onClick={() => applyFilter("codex")}>Codex 定制 <span>{codexVariants.length}</span></button>
                {refinementVariants.length > 0 && <button className={filter === "refinement" ? "is-active" : ""} type="button" onClick={() => applyFilter("refinement")}>细化方案 <span>{refinementVariants.length}</span></button>}
              </div>
              <div className="filmstrip" ref={filmstrip}>
                {visibleVariants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    data-variant-id={variant.id}
                    className={`film-card ${selectedId === variant.id ? "is-selected" : ""}`}
                    onClick={() => setSelectedId(variant.id)}
                    aria-pressed={selectedId === variant.id}
                  >
                    <span className="film-image-wrap">
                      <img src={absoluteUrl(variant.url)} alt={`${variant.title} 调色方案`} loading="lazy" />
                      <i>{String(variant.index).padStart(2, "0")}</i>
                      {shortlistedIds.includes(variant.id) && <b aria-label="已加入候选">★</b>}
                    </span>
                    <span className="film-card-copy">
                      <strong>{variant.title}</strong>
                      <small>{variant.kind === "master-preset"
                        ? "经典预设"
                        : variant.kind === "refinement"
                          ? "所选方向细化"
                          : variant.maskCount ? `Codex · ${variant.maskCount} 蒙版` : "Codex · 全局"}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {(uiError || job?.status === "error" || job?.status === "cancelled") && (
          <div className="error-banner" role="alert">
            <strong>{job?.status === "cancelled" ? "任务已取消" : "没有完成这次处理"}</strong>
            <span>{uiError ?? job?.error ?? job?.message ?? "请稍后重试"}</span>
            {job?.canRetry && <button type="button" onClick={retryJob}>使用当前照片重试</button>}
            <button type="button" onClick={reset}>换一张照片</button>
          </div>
        )}
      </div>

    </main>
  );
}
