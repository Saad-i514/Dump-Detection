"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DetectionItem } from "@/types/api";

export interface AnnotatedImageViewerProps {
  imageUrl: string;
  fallbackUrl?: string | null;
  detections?: DetectionItem[];
  alt?: string;
  className?: string;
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

  return (
    <div className={cn("space-y-2.5", className)}>
      {validDetections.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            {validDetections.length}{" "}
            {validDetections.length === 1 ? "defect" : "defects"} highlighted
          </span>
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
        </div>
      )}

      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
        {allImagesFailed || !activeSrc ? (
          <div className="relative flex aspect-video w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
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

            {/* Detection summary pills at bottom */}
            <div className="relative z-10 flex flex-wrap items-center gap-1.5 bg-slate-950/80 px-3 py-2 backdrop-blur-[1px]">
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
          <div className="relative w-full">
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
              className="block h-auto w-full"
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
    </div>
  );
}
