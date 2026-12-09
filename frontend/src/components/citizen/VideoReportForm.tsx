"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import dynamic from "next/dynamic";
import { useForm } from "react-hook-form";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Film,
  Info,
  Loader2,
  MapPin,
  RotateCcw,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, submitVideoReport } from "@/lib/api";
import { saveUserTickets } from "@/lib/user-tickets";
import { cn } from "@/lib/utils";
import type { RoadTier, VideoReportResultResponse } from "@/types/api";

const LocationPickerMap = dynamic(
  () => import("./LocationPickerMap").then((mod) => mod.LocationPickerMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full rounded-xl sm:h-72" />,
  },
);

const DEFAULT_COORDS = {
  latitude: 33.6007,
  longitude: 73.0679,
} as const;

interface VideoReportFormValues {
  road_name: string;
  road_tier: RoadTier;
  frame_stride: number;
  latitude: number;
  longitude: number;
}

export interface VideoReportFormProps {
  onTrackTicket: (ticketCode: string) => void;
}

const ROAD_TIER_LABELS: Record<RoadTier, string> = {
  highway: "Highway",
  main_road: "Main Road",
  residential: "Residential",
};

const FRAME_STRIDE_LABELS: Record<number, string> = {
  1: "1 — Every frame",
  2: "2 — Every 2nd frame (Default)",
  3: "3 — Every 3rd frame",
  5: "5 — Every 5th frame",
};

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function VideoReportForm({ onTrackTicket }: VideoReportFormProps) {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<VideoReportResultResponse | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VideoReportFormValues>({
    defaultValues: {
      road_name: "",
      road_tier: "main_road",
      frame_stride: 2,
      latitude: DEFAULT_COORDS.latitude,
      longitude: DEFAULT_COORDS.longitude,
    },
  });

  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const roadTier = watch("road_tier");
  const frameStride = watch("frame_stride");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileSelection(file: File | null) {
    setSubmitError(null);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    handleFileSelection(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      handleFileSelection(file);
    }
  }

  function handleClearFile() {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    handleFileSelection(null);
  }

  function handleMapChange(lat: number, lng: number) {
    setValue("latitude", lat, { shouldValidate: true });
    setValue("longitude", lng, { shouldValidate: true });
    setGpsError(null);
  }

  function handleUseCurrentGps() {
    setGpsError(null);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsError("Geolocation is not supported by your browser.");
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setValue("latitude", Number(position.coords.latitude.toFixed(6)), {
          shouldValidate: true,
        });
        setValue("longitude", Number(position.coords.longitude.toFixed(6)), {
          shouldValidate: true,
        });
        setGpsLoading(false);
      },
      (geoError) => {
        setGpsLoading(false);
        switch (geoError.code) {
          case geoError.PERMISSION_DENIED:
            setGpsError(
              "Location permission denied. Please allow GPS access or pin the location on the map.",
            );
            break;
          case geoError.POSITION_UNAVAILABLE:
            setGpsError(
              "Current GPS position is unavailable. Please pin the location manually on the map.",
            );
            break;
          case geoError.TIMEOUT:
            setGpsError(
              "Location request timed out. Please try again or pin the location on the map.",
            );
            break;
          default:
            setGpsError("Unable to retrieve your current location.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  }

  async function onSubmit(values: VideoReportFormValues) {
    if (!selectedFile) {
      setSubmitError("Please select a road video before submitting.");
      return;
    }

    setSubmitError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("latitude", String(values.latitude));
    formData.append("longitude", String(values.longitude));
    formData.append("road_tier", values.road_tier);
    formData.append("frame_stride", String(values.frame_stride));

    const trimmedRoadName = values.road_name.trim();
    if (trimmedRoadName) {
      formData.append("road_name", trimmedRoadName);
    }

    try {
      const response = await submitVideoReport(formData);
      if (
        session?.email &&
        Array.isArray(response.tickets) &&
        response.tickets.length > 0
      ) {
        saveUserTickets(
          session.email,
          response.tickets.map((t) => t.ticket_code),
        );
      }
      setResult(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.detail);
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError("An unexpected error occurred while processing video.");
      }
    }
  }

  function handleReset() {
    setResult(null);
    setSubmitError(null);
    setGpsError(null);
    handleClearFile();
    reset({
      road_name: "",
      road_tier: "main_road",
      frame_stride: 2,
      latitude: DEFAULT_COORDS.latitude,
      longitude: DEFAULT_COORDS.longitude,
    });
  }

  // Success State View
  if (result) {
    const classEntries = Object.entries(result.by_class ?? {});
    const severityEntries = Object.entries(result.by_severity ?? {});

    return (
      <div className="space-y-6">
        <Card className="border-sage-border bg-surface shadow-card">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 font-heading text-lg text-indigo">
                  <CheckCircle2 className="size-5 text-sage" />
                  <span>Video Inspection Complete</span>
                </CardTitle>
                <CardDescription>{result.message}</CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReset}
                className="w-fit gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                <span>Analyze Another Video</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-5">
            {/* 4 Compact Stat Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-md border border-border bg-surface-alt/70 p-3.5">
                <p className="text-xs text-text-muted">Frames Processed</p>
                <p className="mt-1 font-heading text-lg font-bold text-indigo">
                  {result.frames_processed} / {result.frames_total}
                </p>
              </div>

              <div className="rounded-md border border-border bg-surface-alt/70 p-3.5">
                <p className="text-xs text-text-muted">Unique Damages</p>
                <p className="mt-1 font-heading text-lg font-bold text-indigo">
                  {result.unique_damages}
                </p>
              </div>

              <div className="rounded-md border border-border bg-surface-alt/70 p-3.5">
                <p className="text-xs text-text-muted">Duration</p>
                <p className="mt-1 font-heading text-lg font-bold text-indigo">
                  {result.duration_s !== null && result.duration_s !== undefined
                    ? `${result.duration_s.toFixed(1)}s`
                    : "—"}
                </p>
              </div>

              <div className="rounded-md border border-border bg-surface-alt/70 p-3.5">
                <p className="text-xs text-text-muted">Duplication Ratio</p>
                <p className="mt-1 font-heading text-lg font-bold text-indigo">
                  {result.duplication_ratio !== null &&
                  result.duplication_ratio !== undefined
                    ? `${Math.round(result.duplication_ratio * 100)}%`
                    : "—"}
                </p>
              </div>
            </div>

            {/* Class & Severity Breakdowns (when non-empty) */}
            {(classEntries.length > 0 || severityEntries.length > 0) && (
              <div className="grid gap-4 sm:grid-cols-2">
                {classEntries.length > 0 && (
                  <div className="space-y-2 rounded-md border border-border bg-surface-alt/60 p-3.5">
                    <h3 className="font-sans text-xs font-semibold tracking-wider text-text-muted uppercase">
                      By Damage Class
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {classEntries.map(([code, count]) => (
                        <Badge
                          key={code}
                          variant="outline"
                          className="border-border bg-surface font-mono text-xs text-indigo"
                        >
                          {code}: {count}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {severityEntries.length > 0 && (
                  <div className="space-y-2 rounded-md border border-border bg-surface-alt/60 p-3.5">
                    <h3 className="font-sans text-xs font-semibold tracking-wider text-text-muted uppercase">
                      By Severity
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {severityEntries.map(([level, count]) => (
                        <div key={level} className="flex items-center gap-1">
                          <SeverityBadge severity={level} />
                          <span className="font-mono text-xs font-semibold text-charcoal">
                            ×{count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Resulting Tickets List */}
            <div className="space-y-2.5">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-text-muted uppercase">
                Generated / Matched Tickets ({result.tickets.length})
              </h3>

              {result.tickets.length === 0 ? (
                <Alert className="border-indigo-border bg-indigo-soft text-indigo">
                  <Info className="size-4 text-indigo" />
                  <AlertTitle>No Tickets Created</AlertTitle>
                  <AlertDescription className="text-indigo/90">
                    No actionable road damage tickets were generated from this
                    video clip.
                  </AlertDescription>
                </Alert>
              ) : (
                <ul className="space-y-2.5">
                  {result.tickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex flex-col gap-3 rounded-md border border-border bg-surface-alt/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-indigo">
                            {ticket.ticket_code}
                          </span>
                          <SeverityBadge severity={ticket.severity_level} />
                          <StatusBadge status={ticket.status} />
                        </div>
                        <p className="text-xs font-medium text-charcoal">
                          <span className="font-mono text-[11px] text-indigo">
                            {ticket.primary_class_code}
                          </span>{" "}
                          ({ticket.primary_class_name}) · Priority Score{" "}
                          <span className="font-mono font-semibold">
                            {ticket.priority_score.toFixed(1)}
                          </span>
                        </p>
                        {ticket.road_name && (
                          <p className="truncate text-xs text-text-muted">
                            {ticket.road_name}
                          </p>
                        )}
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onTrackTicket(ticket.ticket_code)}
                        className="w-fit shrink-0 gap-1.5"
                      >
                        <span>Track Ticket</span>
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className="grid items-stretch gap-6 lg:grid-cols-12">
        {/* Left Column: Unified Video Upload + Inspection Settings + Submit */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Card className="flex-1 gap-0 border-border bg-surface py-0 shadow-card">
            {/* Section 1: Video Upload */}
            <div className="space-y-3 p-5">
              <div className="space-y-0.5">
                <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-indigo">
                  <Video className="size-4 text-ochre" />
                  <span>Dashcam / Road Video</span>
                </h2>
                <p className="text-xs text-text-muted">
                  Upload a road inspection video clip for automated multi-frame
                  YOLO26n scanning.
                </p>
              </div>

              <input
                ref={fileInputRef}
                id="damage-video-input"
                type="file"
                accept="video/*"
                onChange={handleInputChange}
                className="sr-only"
              />

              {!selectedFile || !previewUrl ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={cn(
                    "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed px-4 py-7 text-center transition-[border-color,background-color,box-shadow] duration-200 ease-out focus-visible:outline-none",
                    isDragging
                      ? "border-ochre bg-ochre-soft ring-2 ring-ochre/35"
                      : "border-border-strong bg-surface-alt hover:border-ochre hover:bg-ochre-soft/65",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-10 items-center justify-center rounded-full border shadow-xs transition-colors duration-200",
                      isDragging
                        ? "border-ochre bg-ochre text-on-dark"
                        : "border-border bg-surface text-indigo group-hover:border-ochre group-hover:bg-ochre group-hover:text-on-dark",
                    )}
                  >
                    <Upload className="size-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-indigo">
                      Click to browse or drag &amp; drop video
                    </p>
                    <p className="text-xs text-text-muted">
                      MP4, MOV, WebM, or dashcam clip
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative overflow-hidden rounded-md border border-border bg-indigo-active">
                    <video
                      src={previewUrl}
                      controls
                      className="aspect-video w-full"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={handleClearFile}
                      aria-label="Remove selected video"
                      className="absolute top-2 right-2 bg-surface/95 text-indigo shadow-xs hover:bg-surface"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Film className="size-3.5 shrink-0 text-ochre" />
                      <span className="truncate font-medium text-charcoal">
                        {selectedFile.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-text-muted">
                        ({formatMegabytes(selectedFile.size)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="link-underline cursor-pointer rounded-sm font-medium text-indigo transition-colors hover:text-ochre-fg focus-visible:outline-none"
                    >
                      Change
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Inspection Settings */}
            <div className="space-y-3.5 border-t border-border p-5">
              <div className="space-y-0.5">
                <h2 className="font-heading text-base font-semibold text-indigo">
                  Inspection Settings
                </h2>
                <p className="text-xs text-text-muted">
                  Configure road tier, frame sampling stride, and optional road
                  label.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="video-road-tier">Road Tier</Label>
                <Select
                  value={roadTier}
                  onValueChange={(value) => {
                    if (
                      value === "highway" ||
                      value === "main_road" ||
                      value === "residential"
                    ) {
                      setValue("road_tier", value, { shouldValidate: true });
                    }
                  }}
                >
                  <SelectTrigger
                    id="video-road-tier"
                    className="h-10 w-full border-border bg-surface"
                  >
                    <SelectValue>{ROAD_TIER_LABELS[roadTier]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="highway">Highway</SelectItem>
                    <SelectItem value="main_road">Main Road</SelectItem>
                    <SelectItem value="residential">Residential</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="video-frame-stride">Frame Stride</Label>
                <Select
                  value={String(frameStride)}
                  onValueChange={(value) => {
                    const num = Number(value);
                    if (num === 1 || num === 2 || num === 3 || num === 5) {
                      setValue("frame_stride", num, { shouldValidate: true });
                    }
                  }}
                >
                  <SelectTrigger
                    id="video-frame-stride"
                    className="h-10 w-full border-border bg-surface"
                  >
                    <SelectValue>
                      {FRAME_STRIDE_LABELS[frameStride] ?? String(frameStride)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 — Every frame</SelectItem>
                    <SelectItem value="2">
                      2 — Every 2nd frame (Default)
                    </SelectItem>
                    <SelectItem value="3">3 — Every 3rd frame</SelectItem>
                    <SelectItem value="5">5 — Every 5th frame</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="video-road-name">
                  Road / Corridor Name{" "}
                  <span className="font-normal text-text-muted">(optional)</span>
                </Label>
                <Input
                  id="video-road-name"
                  type="text"
                  placeholder="e.g. Srinagar Highway Sector G-9"
                  className="h-10 bg-surface"
                  {...register("road_name")}
                />
              </div>
            </div>
          </Card>

          {/* Loading Progress Banner */}
          {isSubmitting && (
            <Alert className="border-indigo-border bg-indigo-soft text-indigo">
              <Loader2 className="size-4 animate-spin text-indigo" />
              <AlertTitle>Processing Video Inspection</AlertTitle>
              <AlertDescription className="text-indigo/90">
                Analyzing Video Frames with YOLO26n (this may take a moment)...
              </AlertDescription>
            </Alert>
          )}

          {/* Submission Error Banner */}
          {submitError && (
            <Alert
              variant="destructive"
              className="border-clay-border bg-clay-soft text-clay-fg"
            >
              <AlertCircle className="size-4" />
              <AlertTitle>Video inspection failed</AlertTitle>
              <AlertDescription className="text-clay-fg/90">
                {submitError}
              </AlertDescription>
            </Alert>
          )}

          {/* Submit Button Directly Below Form */}
          <div className="space-y-2">
            <Button
              type="submit"
              size="lg"
              disabled={!selectedFile || isSubmitting}
              className="h-11 w-full px-6 text-sm font-semibold shadow-card"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Processing Video...</span>
                </>
              ) : (
                <span>Upload &amp; Process Video</span>
              )}
            </Button>
            <p className="flex items-center gap-1.5 px-0.5 text-xs text-text-muted">
              <Info className="size-3.5 shrink-0 text-ochre" />
              <span className="truncate">
                {selectedFile
                  ? `Ready to process "${selectedFile.name}" (${formatMegabytes(selectedFile.size)}) at stride ${frameStride}`
                  : "Select a video file above to enable processing."}
              </span>
            </p>
          </div>
        </div>

        {/* Right Column: Larger Interactive Map + Coordinates */}
        <div className="flex flex-col lg:col-span-7">
          <Card className="flex h-full flex-col gap-0 border-border bg-surface py-0 shadow-card">
            <CardHeader className="border-b border-border px-5 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold text-indigo">
                    <MapPin className="size-4 text-ochre" />
                    <span>Pin Corridor Location</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Click on the map, use browser GPS, or enter coordinates
                    manually.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseCurrentGps}
                  disabled={gpsLoading}
                  className="h-9 shrink-0 gap-1.5"
                >
                  {gpsLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="size-3.5 text-ochre" />
                  )}
                  <span>Use My Current GPS</span>
                </Button>
              </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col gap-3 p-4">
              {gpsError && (
                <Alert
                  variant="destructive"
                  className="border-clay-border bg-clay-soft text-clay-fg"
                >
                  <AlertCircle className="size-4" />
                  <AlertTitle>Location Notice</AlertTitle>
                  <AlertDescription className="text-clay-fg/90">
                    {gpsError}
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex-1">
                <LocationPickerMap
                  latitude={Number(latitude)}
                  longitude={Number(longitude)}
                  onChange={handleMapChange}
                  mapHeightClassName="h-72 sm:h-80 lg:h-[430px]"
                />
              </div>
            </CardContent>

            {/* Coordinate Bar */}
            <div className="border-t border-border bg-surface-alt/65 px-5 py-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="video-latitude" className="text-xs">
                    Latitude (-90 to 90)
                  </Label>
                  <Input
                    id="video-latitude"
                    type="number"
                    step="any"
                    className="h-9 bg-surface font-mono text-xs sm:text-sm"
                    {...register("latitude", {
                      valueAsNumber: true,
                      required: "Latitude is required",
                      min: {
                        value: -90,
                        message: "Latitude must be between -90 and 90",
                      },
                      max: {
                        value: 90,
                        message: "Latitude must be between -90 and 90",
                      },
                    })}
                  />
                  {errors.latitude && (
                    <p className="text-xs text-clay-fg">
                      {errors.latitude.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="video-longitude" className="text-xs">
                    Longitude (-180 to 180)
                  </Label>
                  <Input
                    id="video-longitude"
                    type="number"
                    step="any"
                    className="h-9 bg-surface font-mono text-xs sm:text-sm"
                    {...register("longitude", {
                      valueAsNumber: true,
                      required: "Longitude is required",
                      min: {
                        value: -180,
                        message: "Longitude must be between -180 and 180",
                      },
                      max: {
                        value: 180,
                        message: "Longitude must be between -180 and 180",
                      },
                    })}
                  />
                  {errors.longitude && (
                    <p className="text-xs text-clay-fg">
                      {errors.longitude.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
