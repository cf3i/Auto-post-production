"use client";

/* Dynamic local/API image URLs cannot use Next's build-time image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8787";

type Variant = {
  index: number;
  id: string;
  kind: "master-preset" | "codex";
  title: string;
  intent: string;
  preset: string;
  url: string;
  maskCount: number;
};

type Manifest = {
  source: { name: string; url: string };
  count: number;
  groups: { masterPresetCount: number; codexCount: number; masterLibraryCount: number };
  sceneAnalysis: {
    scene: string;
    lighting: string;
    palette: string;
    tonalRisks: string;
    localOpportunities: string[];
  };
  variants: Variant[];
};

type Job = {
  id: string;
  status: "queued" | "processing" | "ready" | "error";
  stage: string;
  progress: number;
  message: string;
  error: string | null;
  manifest?: Manifest;
};

type VariantFilter = "all" | "master-preset" | "codex";
type CompareMode = "grade" | "split";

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
  const [uiError, setUiError] = useState<string | null>(null);
  const jobId = job?.id;
  const jobStatus = job?.status;

  useEffect(() => () => {
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
  }, []);

  useEffect(() => {
    if (!jobId || jobStatus === "ready" || jobStatus === "error") return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE}/api/jobs/${jobId}`);
        if (!response.ok) throw new Error("无法读取生成进度");
        const next = await response.json() as Job;
        setJob(next);
        if (next.status === "ready" && next.manifest?.variants.length) {
          setSelectedId(next.manifest.variants[0].id);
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
  const visibleVariants = useMemo(
    () => filter === "all"
      ? manifest?.variants ?? []
      : manifest?.variants.filter((variant) => variant.kind === filter) ?? [],
    [filter, manifest],
  );
  const selectedIndex = manifest?.variants.findIndex((variant) => variant.id === selectedId) ?? -1;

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

  function reset() {
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
    localPreviewRef.current = null;
    setLocalPreview(null);
    setFile(null);
    setJob(null);
    setSelectedId(null);
    setFilter("all");
    setCompareMode("grade");
    setShowOriginal(false);
    setUiError(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  const isProcessing = job && job.status !== "ready" && job.status !== "error";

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

      <div id="top" className={`page-shell ${job?.status === "ready" ? "has-results" : ""}`}>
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

        {isProcessing && (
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
          </section>
        )}

        {job?.status === "ready" && manifest && (
          <section className="studio-section">
            <div className="studio-topbar">
              <div className="studio-position">
                <span>{String(selectedIndex + 1).padStart(2, "0")} / {String(manifest.count).padStart(2, "0")}</span>
                <strong>选择你的色彩</strong>
              </div>
              <div className="studio-actions">
                <span>← → 切换 · 空格看原图</span>
                <button className="secondary-button" type="button" onClick={reset}>换一张照片</button>
              </div>
            </div>

            <div className="studio-workspace">
              <div className="viewer-column">
                <div className={`viewer-stage ${showOriginal ? "is-showing-original" : ""}`}>
                  {selected && (
                    <img
                      className="viewer-image viewer-grade"
                      src={absoluteUrl(selected.url)}
                      alt={`${selected.title} 调色预览`}
                    />
                  )}
                  {(showOriginal || compareMode === "split") && (
                    <img
                      className="viewer-image viewer-original"
                      style={compareMode === "split" && !showOriginal
                        ? { clipPath: `inset(0 ${100 - splitPosition}% 0 0)` }
                        : undefined}
                      src={absoluteUrl(manifest.source.url)}
                      alt="原图"
                    />
                  )}
                  {compareMode === "split" && !showOriginal && (
                    <>
                      <span className="split-label original-label">原图</span>
                      <span className="split-label grade-label">调色</span>
                      <span className="split-divider" style={{ left: `${splitPosition}%` }}><i /></span>
                      <input
                        className="split-range"
                        type="range"
                        min="5"
                        max="95"
                        value={splitPosition}
                        onChange={(event) => setSplitPosition(Number(event.target.value))}
                        aria-label="调整原图和调色图的分割位置"
                      />
                    </>
                  )}
                  <span className={`source-badge ${selected?.kind === "master-preset" ? "is-master" : "is-codex"}`}>
                    {showOriginal ? "原图" : selected?.kind === "master-preset" ? "经典风格 · 画面匹配" : `Codex · 照片定制${selected?.maskCount ? ` · ${selected.maskCount} 个蒙版` : ""}`}
                  </span>
                </div>
                <div className="viewer-toolbar">
                  <div className="compare-toggle" aria-label="对比方式">
                    <button className={compareMode === "grade" ? "is-active" : ""} type="button" onClick={() => setCompareMode("grade")}>调色图</button>
                    <button className={compareMode === "split" ? "is-active" : ""} type="button" onClick={() => setCompareMode("split")}>分屏对比</button>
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
                    {selected?.kind === "master-preset" ? "大师启发风格" : "Codex 定制方案"}
                  </span>
                  <h2>{selected?.title}</h2>
                  <p>{selected?.intent}</p>
                </div>
                <div className="selection-meta">
                  <span>方案来源</span>
                  <strong>{selected?.kind === "master-preset"
                    ? `从 ${manifest.groups.masterLibraryCount} 种风格中按当前画面匹配，参数固定可复现`
                    : selected?.maskCount
                      ? `根据当前照片生成，并使用 ${selected.maskCount} 个局部蒙版`
                      : "根据当前照片生成；此方案判断全局调整更合适"}</strong>
                </div>
                <button className="studio-export" type="button" onClick={exportSelected} disabled={isExporting}>
                  {isExporting ? "正在渲染全尺寸…" : "导出全分辨率"}
                  <span aria-hidden="true">↓</span>
                </button>
              </aside>
            </div>

            <div className="filmstrip-panel">
              <div className="filter-tabs" aria-label="筛选调色方案">
                <button className={filter === "all" ? "is-active" : ""} type="button" onClick={() => applyFilter("all")}>全部 <span>{manifest.count}</span></button>
                <button className={filter === "master-preset" ? "is-active" : ""} type="button" onClick={() => applyFilter("master-preset")}>经典风格 <span>{masterVariants.length}</span></button>
                <button className={filter === "codex" ? "is-active" : ""} type="button" onClick={() => applyFilter("codex")}>Codex 定制 <span>{codexVariants.length}</span></button>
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
                    </span>
                    <span className="film-card-copy">
                      <strong>{variant.title}</strong>
                      <small>{variant.kind === "master-preset" ? "画面匹配预设" : variant.maskCount ? `Codex · ${variant.maskCount} 蒙版` : "Codex · 全局"}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {(uiError || job?.status === "error") && (
          <div className="error-banner" role="alert">
            <strong>没有完成这次处理</strong>
            <span>{uiError ?? job?.error ?? "请稍后重试"}</span>
            {job?.status === "error" && <button type="button" onClick={reset}>重新开始</button>}
          </div>
        )}
      </div>

    </main>
  );
}
