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
  Camera,
  Crosshair,
  Info,
  Loader2,
  MapPin,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { DetectionResultCard } from "@/components/citizen/DetectionResultCard";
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
import { ApiError, submitImageReport } from "@/lib/api";
import { cacheTicketMedia } from "@/lib/media-cache";
import { saveUserTicket } from "@/lib/user-tickets";
import { cn } from "@/lib/utils";
import type { ImageReportResultResponse, RoadTier } from "@/types/api";

const DEFAULT_COORDS = {
  latitude: 33.6007,
  longitude: 73.0679,
} as const;

const LocationPickerMap = dynamic(
  () => import("./LocationPickerMap").then((mod) => mod.LocationPickerMap),
  {
    ssr: false,
    loading: () => (
      <Skeleton className="h-64 w-full rounded-xl sm:h-72" />
    ),
  },
);

interface ImageReportFormValues {
  road_name: string;
  road_tier: RoadTier;
  reporter_name: string;
  latitude: number;
  longitude: number;
}

export interface ImageReportFormProps {
  onSuccess?: (
    result: ImageReportResultResponse,
    previewUrl: string | null,
  ) => void;
  onTrackTicket?: (ticketCode: string) => void;
}

const ROAD_TIER_LABELS: Record<RoadTier, string> = {
  highway: "Highway",
  main_road: "Main Road",
  residential: "Residential",
};

/**
 * Lightweight, zero-dependency JPEG EXIF GPS parser.
 * Wrapped in try/catch so non-JPEG or EXIF-stripped photos never fail.
 */
async function extractExifGps(
  file: File,
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const slice = file.slice(0, 131072);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);

    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }

    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;

      if (marker === 0xffe1) {
        if (offset + 8 > view.byteLength) return null;
        const exifHeader = view.getUint32(offset + 2, false);
        if (exifHeader !== 0x45786966) return null; // "Exif"

        const tiffStart = offset + 8;
        if (tiffStart + 8 > view.byteLength) return null;

        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0Start = tiffStart + firstIfdOffset;
        if (ifd0Start + 2 > view.byteLength) return null;

        const entries = view.getUint16(ifd0Start, littleEndian);
        let gpsIfdOffset: number | null = null;

        for (let i = 0; i < entries; i++) {
          const entryOffset = ifd0Start + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          const tag = view.getUint16(entryOffset, littleEndian);
          if (tag === 0x8825) {
            gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
            break;
          }
        }

        if (gpsIfdOffset === null) return null;
        const gpsStart = tiffStart + gpsIfdOffset;
        if (gpsStart + 2 > view.byteLength) return null;

        const gpsEntries = view.getUint16(gpsStart, littleEndian);
        let latRef: string | null = null;
        let lngRef: string | null = null;
        let latValues: [number, number, number] | null = null;
        let lngValues: [number, number, number] | null = null;

        const readRationals = (
          valueOffset: number,
        ): [number, number, number] | null => {
          const abs = tiffStart + valueOffset;
          if (abs + 24 > view.byteLength) return null;
          const nums: number[] = [];
          for (let j = 0; j < 3; j++) {
            const num = view.getUint32(abs + j * 8, littleEndian);
            const den = view.getUint32(abs + j * 8 + 4, littleEndian);
            if (den === 0) return null;
            nums.push(num / den);
          }
          return [nums[0], nums[1], nums[2]];
        };

        for (let i = 0; i < gpsEntries; i++) {
          const entryOffset = gpsStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          const tag = view.getUint16(entryOffset, littleEndian);

          if (tag === 0x0001) {
            latRef = String.fromCharCode(view.getUint8(entryOffset + 8));
          } else if (tag === 0x0002) {
            latValues = readRationals(
              view.getUint32(entryOffset + 8, littleEndian),
            );
          } else if (tag === 0x0003) {
            lngRef = String.fromCharCode(view.getUint8(entryOffset + 8));
          } else if (tag === 0x0004) {
            lngValues = readRationals(
              view.getUint32(entryOffset + 8, littleEndian),
            );
          }
        }

        if (!latValues || !lngValues) return null;

        let lat = latValues[0] + latValues[1] / 60 + latValues[2] / 3600;
        let lng = lngValues[0] + lngValues[1] / 60 + lngValues[2] / 3600;

        if (latRef === "S") lat = -lat;
        if (lngRef === "W") lng = -lng;

        if (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          lat >= -90 &&
          lat <= 90 &&
          lng >= -180 &&
          lng <= 180 &&
          !(lat === 0 && lng === 0)
        ) {
          return {
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lng.toFixed(6)),
          };
        }

        return null;
      }

      if ((marker & 0xff00) !== 0xff00) break;
      if (offset + 2 > view.byteLength) break;
      const segmentLength = view.getUint16(offset, false);
      if (segmentLength < 2) break;
      offset += segmentLength;
    }

    return null;
  } catch {
    return null;
  }
}

export function ImageReportForm({
  onSuccess,
  onTrackTicket,
}: ImageReportFormProps) {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [exifExtracted, setExifExtracted] = useState(false);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] =
    useState<ImageReportResultResponse | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ImageReportFormValues>({
    defaultValues: {
      road_name: "",
      road_tier: "main_road",
      reporter_name: "",
      latitude: DEFAULT_COORDS.latitude,
      longitude: DEFAULT_COORDS.longitude,
    },
  });

  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const roadTier = watch("road_tier");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleFileSelection(file: File | null) {
    setSubmitError(null);
    setExifExtracted(false);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    const nextPreview = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextPreview);

    const gps = await extractExifGps(file);
    if (gps) {
      setValue("latitude", gps.latitude, { shouldValidate: true });
      setValue("longitude", gps.longitude, { shouldValidate: true });
      setExifExtracted(true);
      setGpsError(null);
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    void handleFileSelection(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      void handleFileSelection(file);
    }
  }

  function handleClearFile() {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    void handleFileSelection(null);
  }

  function handleMapChange(lat: number, lng: number) {
    setValue("latitude", lat, { shouldValidate: true });
    setValue("longitude", lng, { shouldValidate: true });
    setExifExtracted(false);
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
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        setValue("latitude", nextLat, { shouldValidate: true });
        setValue("longitude", nextLng, { shouldValidate: true });
        setExifExtracted(false);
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

  async function onSubmit(values: ImageReportFormValues) {
    if (!selectedFile) {
      setSubmitError("Please select a road damage photo before submitting.");
      return;
    }

    setSubmitError(null);
    setSubmitResult(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("latitude", String(values.latitude));
    formData.append("longitude", String(values.longitude));
    formData.append("road_tier", values.road_tier);
    formData.append("source_type", "CITIZEN");

    const trimmedRoadName = values.road_name.trim();
    if (trimmedRoadName) {
      formData.append("road_name", trimmedRoadName);
    }

    const trimmedReporterName = values.reporter_name.trim();
    if (trimmedReporterName) {
      formData.append("reporter_name", trimmedReporterName);
    }

    try {
      const result = await submitImageReport(formData);
      if (result.ticket?.ticket_code) {
        void cacheTicketMedia(result.ticket.ticket_code, "before", selectedFile);
        if (session?.email) {
          saveUserTicket(session.email, result.ticket.ticket_code);
        }
      }
      setSubmitResult(result);
      onSuccess?.(result, previewUrl);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.detail);
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError("An unexpected error occurred while submitting report.");
      }
    }
  }

  function handleResetForm() {
    setSubmitResult(null);
    setSubmitError(null);
    setGpsError(null);
    setExifExtracted(false);
    handleClearFile();
    reset({
      road_name: "",
      road_tier: "main_road",
      reporter_name: "",
      latitude: DEFAULT_COORDS.latitude,
      longitude: DEFAULT_COORDS.longitude,
    });
  }

  if (submitResult) {
    return (
      <DetectionResultCard
        result={submitResult}
        localPreviewUrl={previewUrl}
        onReset={handleResetForm}
        onTrackTicket={(ticketCode) => {
          onTrackTicket?.(ticketCode);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid items-stretch gap-6 lg:grid-cols-12">
          {/* Left Column: Unified Photo Upload + Report Details + Submit */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <Card className="flex-1 gap-0 border-border bg-surface py-0 shadow-card">
              {/* Section 1: Photo Upload */}
              <div className="space-y-3 p-5">
                <div className="space-y-0.5">
                  <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-indigo">
                    <Camera className="size-4 text-ochre" />
                    <span>Road Damage Photo</span>
                  </h2>
                  <p className="text-xs text-text-muted">
                    Upload a clear photo of the pothole, crack, or surface defect.
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  id="damage-image-input"
                  type="file"
                  accept="image/*"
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
                        Click to browse or drag &amp; drop
                      </p>
                      <p className="text-xs text-text-muted">
                        Any road photo image (JPEG, PNG, WebP)
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative overflow-hidden rounded-md border border-border bg-surface-alt">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Selected road damage preview"
                        className="aspect-video w-full object-cover"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        onClick={handleClearFile}
                        aria-label="Remove selected image"
                        className="absolute top-2 right-2 bg-surface/95 text-indigo shadow-xs hover:bg-surface"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                      <span className="truncate font-medium text-charcoal">
                        {selectedFile.name}
                      </span>
                      <div className="flex items-center gap-2">
                        {exifExtracted && (
                          <Badge
                            variant="outline"
                            className="border-sage-border bg-sage-soft text-[11px] text-sage-fg"
                          >
                            GPS extracted from photo
                          </Badge>
                        )}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="link-underline cursor-pointer rounded-sm font-medium text-indigo transition-colors hover:text-ochre-fg focus-visible:outline-none"
                        >
                          Change
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2: Report Details */}
              <div className="space-y-3.5 border-t border-border p-5">
                <div className="space-y-0.5">
                  <h2 className="font-heading text-base font-semibold text-indigo">
                    Report Details
                  </h2>
                  <p className="text-xs text-text-muted">
                    Select the road tier and optionally provide the street name
                    and your name.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="road-tier">Road Tier</Label>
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
                      id="road-tier"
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
                  <Label htmlFor="road-name">
                    Road / Location Name{" "}
                    <span className="font-normal text-text-muted">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="road-name"
                    type="text"
                    placeholder="e.g. Murree Road near Faizabad"
                    className="h-10 bg-surface"
                    {...register("road_name")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reporter-name">
                    Your Name{" "}
                    <span className="font-normal text-text-muted">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="reporter-name"
                    type="text"
                    placeholder="e.g. Ayesha Khan"
                    className="h-10 bg-surface"
                    {...register("reporter_name")}
                  />
                </div>
              </div>
            </Card>

            {/* Submission Error Banner */}
            {submitError && (
              <Alert
                variant="destructive"
                className="border-clay-border bg-clay-soft text-clay-fg"
              >
                <AlertCircle className="size-4" />
                <AlertTitle>Report submission failed</AlertTitle>
                <AlertDescription className="text-clay-fg/90">
                  {submitError}
                </AlertDescription>
              </Alert>
            )}

            {/* Submit Button Directly Below Report Form */}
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
                    <span>Uploading &amp; Running YOLO26n Detection...</span>
                  </>
                ) : (
                  <span>Submit &amp; Analyze Damage</span>
                )}
              </Button>
              <p className="flex items-center gap-1.5 px-0.5 text-xs text-text-muted">
                <Info className="size-3.5 shrink-0 text-ochre" />
                <span className="truncate">
                  {selectedFile
                    ? `Ready to analyze "${selectedFile.name}" at ${Number.isFinite(latitude) ? latitude : "—"}, ${Number.isFinite(longitude) ? longitude : "—"}`
                    : "Select a road photo above to enable submission."}
                </span>
              </p>
            </div>
          </div>

          {/* Right Column: Larger Interactive Location Map + Coordinates */}
          <div className="flex flex-col lg:col-span-7">
            <Card className="flex h-full flex-col gap-0 border-border bg-surface py-0 shadow-card">
              <CardHeader className="border-b border-border px-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold text-indigo">
                      <MapPin className="size-4 text-ochre" />
                      <span>Pin Damage Location</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Click anywhere on the map, use GPS, or enter coordinates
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
                    <Label htmlFor="latitude" className="text-xs">
                      Latitude (-90 to 90)
                    </Label>
                    <Input
                      id="latitude"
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
                        onChange: () => setExifExtracted(false),
                      })}
                    />
                    {errors.latitude && (
                      <p className="text-xs text-clay-fg">
                        {errors.latitude.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="longitude" className="text-xs">
                      Longitude (-180 to 180)
                    </Label>
                    <Input
                      id="longitude"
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
                        onChange: () => setExifExtracted(false),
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
    </div>
  );
}
