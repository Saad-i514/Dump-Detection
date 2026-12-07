"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Maximize2, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { DetectionItem } from "@/types/api";

export interface AnnotatedImageViewerProps {
  imageUrl: string;
  fallbackUrl?: string | null;
  detections?: DetectionItem[];
  alt?: string;
  className?: string;
  maxHeightClassName?: string;
}

function inferCanvasDimensions(detections: DetectionItem[]): {
  width: number;
  height: number;
} {
  let maxX = 800;
  let maxY = 600;
  for (const det of detections) {
    if (Array.isArray(det.bbox) && det.bbox.length >= 4) {
      const [, , x2, y2] = det.bbox;
      if (Number.isFinite(x2) && x2 + 40 > maxX) {
        maxX = Math.ceil(x2 + 40);
      }
      if (Number.isFinite(y2) && y2 + 40 > maxY) {
        maxY = Math.ceil(y2 + 40);
      }
    }
  }
  return { width: maxX, height: maxY };
}

function DetectionSvgOverlay({
  detections,
  width,
  height,
}: {
  detections: DetectionItem[];
  width: number;
  height: number;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-label="AI damage detection bounding boxes"
    >
      {detections.map((detection, index) => {
        const [x1, y1, x2, y2] = detection.bbox;
        const boxWidth = Math.max(0, x2 - x1);
        const boxHeight = Math.max(0, y2 - y1);
        const color = detection.severity_hex || "#EF4444";
        const strokeWidth = Math.max(2, width * 0.004);

        const label = `${detection.code} ${detection.class_name} (${Math.round(
          detection.confidence * 100,
        )}%)`;
        const fontSize = Math.max(12, Math.round(width * 0.018));
        const padX = fontSize * 0.45;
        const pillHeight = fontSize * 1.55;
        const pillWidth = Math.min(
          width,
          label.length * fontSize * 0.58 + padX * 2,
        );

        const placeInside = y1 < Math.max(28, pillHeight + 4);
        const pillY = placeInside ? y1 + 4 : y1 - pillHeight - 2;
        const pillX = Math.max(0, Math.min(x1, width - pillWidth));

        return (
          <g key={`${detection.code}-${index}`}>
            <rect
              x={x1}
              y={y1}
              width={boxWidth}
              height={boxHeight}
              fill={color}
              fillOpacity={0.14}
              stroke={color}
              strokeWidth={strokeWidth}
            />
            <rect
              x={pillX}
              y={pillY}
              width={pillWidth}
              height={pillHeight}
              rx={Math.max(3, fontSize * 0.25)}
              fill={color}
            />
            <text
              x={pillX + padX}
              y={pillY + pillHeight * 0.72}
              fill="#FFFFFF"
              fontSize={fontSize}
              fontWeight="600"
              fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function AnnotatedImageViewer({
  imageUrl,
  fallbackUrl,
  detections = [],
  alt = "Road damage inspection image",
  className,
  maxHeightClassName = "max-h-[52vh] sm:max-h-[460px]",
}: AnnotatedImageViewerProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [activeSrc, setActiveSrc] = useState<string>(
    imageUrl || fallbackUrl || "",
  );
  const [allImagesFailed, setAllImagesFailed] = useState<boolean>(
    !(imageUrl || fallbackUrl),
  );
  const [dimensions, setDimensions] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const initial = imageUrl || fallbackUrl || "";
    setActiveSrc(initial);
    setAllImagesFailed(!initial);
    setDimensions(null);
  }, [imageUrl, fallbackUrl]);

  useEffect(() => {
    const img = imgRef.current;
    if (
      !allImagesFailed &&
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      activeSrc
    ) {
      setDimensions({
        url: activeSrc,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    }
  }, [activeSrc, allImagesFailed]);

  const validDetections = detections.filter(
    (det) => Array.isArray(det.bbox) && det.bbox.length >= 4,
  );
  const activeDims =
    dimensions && dimensions.url === activeSrc ? dimensions : null;
  const fallbackCanvasDims = inferCanvasDimensions(validDetections);

  function handleImageError() {
    if (activeSrc === imageUrl && fallbackUrl && fallbackUrl !== imageUrl) {
      setActiveSrc(fallbackUrl);
      setAllImagesFailed(false);
    } else {
      setAllImagesFailed(true);
    }
  }

  const canExpand = !allImagesFailed && Boolean(activeSrc);

  return (
    <div className={cn("space-y-2.5", className)}>
      {(validDetections.length > 0 || canExpand) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            {validDetections.length > 0
              ? `${validDetections.length} ${
                  validDetections.length === 1 ? "defect" : "defects"
                } highlighted`
              : "Inspection image"}
          </span>
          <div className="flex items-center gap-2">
            {validDetections.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowBoxes((prev) => !prev)}
                className="h-8 gap-1.5 bg-white text-xs"
              >
                {showBoxes ? (
                  <>
                    <EyeOff className="size-3.5" />
                    <span>Hide AI Boxes</span>
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5" />
                    <span>Show AI Boxes</span>
                  </>
                )}
              </Button>
            )}
            {canExpand && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setExpanded(true)}
                className="h-8 gap-1.5 bg-white text-xs"
              >
                <Maximize2 className="size-3.5" />
                <span>Expand</span>
              </Button>
            )}
          </div>
        </div>
      )}

      <div
        className={cn(
          "relative overflow-hidden rounded-xl border border-slate-200",
          allImagesFailed || !activeSrc
            ? "w-full bg-slate-900"
            : "mx-auto w-fit max-w-full bg-transparent",
        )}
      >
        {allImagesFailed || !activeSrc ? (
          <div className="flex min-h-[240px] w-full flex-col overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
            <div className="relative aspect-video w-full overflow-hidden">
              {/* Subtle asphalt inspection grid */}
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(148,163,184,0.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.3) 1px, transparent 1px)",
                  backgroundSize: "32px 32px",
                }}
              />

              {/* Top badge */}
              <div className="relative z-10 flex items-center justify-between px-3 py-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950/75 px-2 py-1 text-[11px] font-medium text-slate-200 ring-1 ring-white/10">
                  <ScanSearch className="size-3 text-emerald-400" />
                  <span>YOLO AI Detection Canvas</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {fallbackCanvasDims.width}×{fallbackCanvasDims.height}
                </span>
              </div>

              {/* Render exact YOLO bounding boxes on dark asphalt canvas */}
              {showBoxes && validDetections.length > 0 && (
                <DetectionSvgOverlay
                  detections={validDetections}
                  width={fallbackCanvasDims.width}
                  height={fallbackCanvasDims.height}
                />
              )}
            </div>

            {/* Detection summary pills below canvas in normal flow */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 bg-slate-950/90 px-3 py-2">
              {validDetections.length > 0 ? (
                validDetections.map((det, idx) => (
                  <span
                    key={`${det.code}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-100 ring-1 ring-white/10"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: det.severity_hex || "#EF4444",
                      }}
                    />
                    <span className="font-mono text-[10px] text-slate-300">
                      {det.code}
                    </span>
                    <span>{det.class_name}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {Math.round(det.confidence * 100)}% · {det.severity_level}
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400">
                  AI Inspection Frame — No bounding boxes recorded
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="relative mx-auto w-fit max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={activeSrc}
              alt={alt}
              onLoad={(event) => {
                const target = event.currentTarget;
                if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                  setDimensions({
                    url: activeSrc,
                    width: target.naturalWidth,
                    height: target.naturalHeight,
                  });
                }
              }}
              onError={handleImageError}
              className={cn("block h-auto w-auto max-w-full", maxHeightClassName)}
            />

            {activeDims && showBoxes && validDetections.length > 0 && (
              <DetectionSvgOverlay
                detections={validDetections}
                width={activeDims.width}
                height={activeDims.height}
              />
            )}
          </div>
        )}
      </div>

      {canExpand && (
        <Dialog open={expanded} onOpenChange={setExpanded}>
          <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-5xl">
            <DialogHeader className="pr-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <DialogTitle className="text-base font-semibold text-foreground">
                    {alt}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    {validDetections.length > 0
                      ? `${validDetections.length} ${
                          validDetections.length === 1 ? "defect" : "defects"
                        } highlighted — full inspection view`
                      : "Full inspection view"}
                  </DialogDescription>
                </div>
                {validDetections.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowBoxes((prev) => !prev)}
                    className="h-8 gap-1.5 bg-white text-xs"
                  >
                    {showBoxes ? (
                      <>
                        <EyeOff className="size-3.5" />
                        <span>Hide AI Boxes</span>
                      </>
                    ) : (
                      <>
                        <Eye className="size-3.5" />
                        <span>Show AI Boxes</span>
                      </>
                    )}
                  </Button>
                )}
              </div>
            </DialogHeader>

            <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95">
              <div className="relative mx-auto w-fit max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeSrc}
                  alt={alt}
                  className="block h-auto max-h-[78vh] w-auto max-w-full"
                />
                {activeDims && showBoxes && validDetections.length > 0 && (
                  <DetectionSvgOverlay
                    detections={validDetections}
                    width={activeDims.width}
                    height={activeDims.height}
                  />
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
