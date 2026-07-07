import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import {
  Upload,
  Zap,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  ImageIcon,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PixelForge Studio — Local Image Workbench" },
      {
        name: "description",
        content:
          "High-fidelity local image processing workbench and infinite vector matrix zoom. Sharpen photos in-browser and inspect every pixel up to 16×.",
      },
      { property: "og:title", content: "PixelForge Studio — Local Image Workbench" },
      {
        property: "og:description",
        content:
          "High-fidelity local image processing workbench and infinite vector matrix zoom.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 16;

function Index() {
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [enhancedImage, setEnhancedImage] = useState<string | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    if (!file.type.match(/image\/(jpeg|jpg|png)/i)) {
      toast.error("Unsupported file type — please upload a JPEG or PNG image");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("File too large — max 25 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (!result) {
        toast.error("Could not read image file");
        return;
      }
      setOriginalImage(result);
      setEnhancedImage(null);
      setZoomScale(1);
      setOffset({ x: 0, y: 0 });
      toast.success("Image loaded");
    };
    reader.onerror = () => toast.error("Failed to read file");
    reader.readAsDataURL(file);
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) {
      toast.error("No file detected in drop");
      return;
    }
    handleFile(file);
  };


  const enhanceImage = async () => {
    if (!originalImage) {
      toast.error("Upload an image first");
      return;
    }
    setIsEnhancing(true);
    await new Promise((r) => setTimeout(r, 300));
    try {
      const result = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("Canvas 2D context unavailable");
            canvas.width = img.width * 2;
            canvas.height = img.height * 2;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;
            const width = imgData.width;
            const height = imgData.height;
            const output = ctx.createImageData(width, height);
            const dst = output.data;

            const weights = [0, -2, 0, -2, 9, -2, 0, -2, 0];
            const side = Math.round(Math.sqrt(weights.length));
            const halfSide = Math.floor(side / 2);

            for (let y = 0; y < height; y++) {
              for (let x = 0; x < width; x++) {
                const dstOff = (y * width + x) * 4;
                let r = 0, g = 0, b = 0;
                for (let cy = 0; cy < side; cy++) {
                  for (let cx = 0; cx < side; cx++) {
                    const scy = y + cy - halfSide;
                    const scx = x + cx - halfSide;
                    if (scy >= 0 && scy < height && scx >= 0 && scx < width) {
                      const srcOff = (scy * width + scx) * 4;
                      const wt = weights[cy * side + cx];
                      r += data[srcOff] * wt;
                      g += data[srcOff + 1] * wt;
                      b += data[srcOff + 2] * wt;
                    }
                  }
                }
                dst[dstOff] = Math.min(255, Math.max(0, r * 1.15));
                dst[dstOff + 1] = Math.min(255, Math.max(0, g * 1.15));
                dst[dstOff + 2] = Math.min(255, Math.max(0, b * 1.15));
                dst[dstOff + 3] = data[dstOff + 3];
              }
            }

            ctx.putImageData(output, 0, 0);
            resolve(canvas.toDataURL("image/png", 1.0));
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = originalImage;
      });

      setEnhancedImage(result);
      setZoomScale(1);
      setOffset({ x: 0, y: 0 });
      toast.success("Success! Quality boosted locally.");
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error ? err.message : "Enhancement failed. Try again."
      );
    } finally {
      setIsEnhancing(false);
    }
  };

  const clampZoom = (v: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v));
  const zoomIn = () => setZoomScale((z) => clampZoom(z * 1.5));
  const zoomOut = () => setZoomScale((z) => clampZoom(z / 1.5));
  const reset = () => {
    setZoomScale(1);
    setOffset({ x: 0, y: 0 });
  };


  const downloadImage = () => {
    const src = enhancedImage ?? originalImage;
    if (!src) {
      toast.error("Nothing to download");
      return;
    }
    try {
      const a = document.createElement("a");
      a.href = src;
      a.download = enhancedImage
        ? `pixelforge-enhanced-${Date.now()}.png`
        : `pixelforge-original-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success(
        enhancedImage
          ? "Downloaded enhanced PNG (lossless, 2× resolution)"
          : "Downloaded original image"
      );
    } catch {
      toast.error("Download failed");
    }
  };

  const onMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setOffset({
      x: dragStart.current.ox + (e.clientX - dragStart.current.x),
      y: dragStart.current.oy + (e.clientY - dragStart.current.y),
    });
  };
  const stopDrag = () => setIsDragging(false);

  const onWheelZoom = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoomScale((z) => clampZoom(z * factor));
  };


  const transformStyle = {
    transform: `scale(${zoomScale}) translate(${offset.x}px, ${offset.y}px)`,
    transformOrigin: "center center",
    transition: isDragging ? "none" : "transform 0.1s ease-out",
    userSelect: "none" as const,
    maxWidth: "100%",
    maxHeight: "100%",
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 shadow-lg shadow-indigo-500/30">
              <Sparkles className="h-5 w-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">PixelForge Studio</h1>
              <p className="text-sm font-bold text-slate-500">By Ishaan Sharma</p>
              <p className="text-xs text-slate-400">
                High-fidelity local image processing workbench and infinite vector matrix zoom.
              </p>
            </div>
          </div>
          <div className="hidden text-xs text-slate-500 sm:block" />
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 py-8 lg:grid-cols-[380px_1fr]">
        <section className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isDragOver) setIsDragOver(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragOver(false);
            }}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
              isDragOver
                ? "border-cyan-400 bg-cyan-500/10 scale-[1.02] shadow-lg shadow-cyan-500/20"
                : "border-slate-700 bg-slate-900/40 hover:border-indigo-400/60 hover:bg-slate-900/70"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            <div
              className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full transition ${
                isDragOver
                  ? "bg-cyan-500/20 text-cyan-200"
                  : "bg-slate-800 text-indigo-300 group-hover:bg-indigo-500/10"
              }`}
            >
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              {isDragOver ? "Release to upload" : "Drop a JPEG or PNG here"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {isDragOver ? "We'll process it locally" : "or click to browse"}
            </p>
          </div>


          {originalImage && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
              <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
                <ImageIcon className="h-3.5 w-3.5" /> Thumbnail
              </div>
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-black/30">
                <img
                  src={originalImage}
                  alt="Uploaded preview"
                  className="mx-auto max-h-52 object-contain"
                />
              </div>
            </div>
          )}

          <button
            onClick={enhanceImage}
            disabled={!originalImage || isEnhancing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-indigo-500/20 transition hover:shadow-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {isEnhancing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sharpening pixels locally...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                ⚡ Instant Quality Boost
              </>
            )}
          </button>
        </section>

        {originalImage ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Deep Zoom Image Workbench</h2>
                <p className="text-xs text-slate-500">
                  Drag inside the canvas to pan both panes. Use controls to zoom.
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs font-mono text-cyan-300">
                Zoom: {Math.round(zoomScale * 100)}%
              </div>
            </div>

            <div
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={stopDrag}
              onMouseLeave={stopDrag}
              onWheel={onWheelZoom}
              style={{
                height: "600px",
                cursor: isDragging ? "grabbing" : "grab",
              }}
              className="relative grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-800 bg-slate-800 shadow-inner"
            >

              {isEnhancing && (
                <div className="absolute inset-0 z-20 col-span-2 flex flex-col items-center justify-center gap-3 bg-slate-950/80 backdrop-blur-sm">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
                  <p className="text-sm text-slate-200">Sharpening pixels locally...</p>
                </div>
              )}

              <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#020617]">
                <span className="absolute left-3 top-3 z-10 rounded-md bg-slate-950/70 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-300 backdrop-blur">
                  Original
                </span>
                <img
                  src={originalImage}
                  alt="Original"
                  draggable={false}
                  style={transformStyle}
                />
              </div>

              <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#020617]">
                <span className="absolute left-3 top-3 z-10 rounded-md bg-gradient-to-r from-indigo-500/80 to-cyan-400/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-950 backdrop-blur">
                  PixelForge Enhanced
                </span>
                {enhancedImage ? (
                  <img
                    src={enhancedImage}
                    alt="Enhanced"
                    draggable={false}
                    style={transformStyle}
                  />
                ) : (
                  <div className="px-6 text-center text-xs text-slate-500">
                    Run <span className="text-cyan-300">Instant Quality Boost</span> to
                    populate this pane.
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={zoomIn}
                disabled={zoomScale >= MAX_ZOOM}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" /> Zoom In (+)
              </button>
              <button
                onClick={zoomOut}
                disabled={zoomScale <= MIN_ZOOM}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" /> Zoom Out (-)
              </button>
              <button
                onClick={reset}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset (100%)
              </button>
              <button
                onClick={downloadImage}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-900"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              <div className="ml-auto font-mono text-xs text-slate-400">
                Range: {MIN_ZOOM}× – {MAX_ZOOM}×
              </div>
            </div>
          </section>
        ) : (
          <section className="flex min-h-[400px] items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/20 text-sm text-slate-600">
            Upload an image
          </section>
        )}
      </main>
    </div>
  );
}
