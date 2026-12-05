"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ImageOff,
  Loader2,
  MapPin,
  Search,
  Users,
  Wrench,
} from "lucide-react";
import { AnnotatedImageViewer } from "@/components/shared/AnnotatedImageViewer";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getTicket, resolveMediaUrl } from "@/lib/api";
import { getCachedTicketMedia } from "@/lib/media-cache";
import { cn } from "@/lib/utils";
import type { DamageTicketResponse, TicketStatus } from "@/types/api";

interface TicketTrackerProps {
  initialQuery?: string;
}

const LIFECYCLE_STEPS: {
  status: TicketStatus;
  label: string;
  Icon: typeof Clock;
  activeClasses: string;
  dotClasses: string;
}[] = [
  {
    status: "PENDING",
    label: "Pending",
    Icon: Clock,
    activeClasses: "border-amber-300 bg-amber-50 text-amber-900 ring-2 ring-amber-200",
    dotClasses: "bg-amber-500 text-white",
  },
  {
    status: "IN_PROGRESS",
    label: "In Progress",
    Icon: Wrench,
    activeClasses: "border-blue-300 bg-blue-50 text-blue-900 ring-2 ring-blue-200",
    dotClasses: "bg-blue-600 text-white",
  },
  {
    status: "NEEDS_REVIEW",
    label: "Needs Review",
    Icon: AlertCircle,
    activeClasses:
      "border-purple-300 bg-purple-50 text-purple-900 ring-2 ring-purple-200",
    dotClasses: "bg-purple-600 text-white",
  },
  {
    status: "RESOLVED",
    label: "Resolved",
    Icon: CheckCircle2,
    activeClasses:
      "border-emerald-300 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200",
    dotClasses: "bg-emerald-600 text-white",
  },
];

function formatRoadTier(roadTier: string): string {
  switch (roadTier) {
    case "highway":
      return "Highway";
    case "main_road":
      return "Main Road";
    case "residential":
      return "Residential";
    default:
      return roadTier;
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MediaPreviewCard({
  title,
  url,
  fallbackUrl,
  alt,
}: {
  title: string;
  url: string | null;
  fallbackUrl?: string | null;
  alt: string;
}) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const activeSrc =
    url && !primaryFailed
      ? url
      : fallbackUrl && !fallbackFailed
        ? fallbackUrl
        : null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700">
        {title}
      </div>
      <div className="relative flex aspect-video w-full items-center justify-center bg-slate-100">
        {activeSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeSrc}
            alt={alt}
            onError={() => {
              if (!primaryFailed && url) {
                setPrimaryFailed(true);
              } else if (fallbackUrl) {
                setFallbackFailed(true);
              }
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 px-4 text-center text-slate-500">
            <ImageOff className="size-6 text-slate-400" />
            <span className="text-xs font-medium">Image unavailable</span>
            <span className="text-[11px] text-slate-400">
              Media file could not be loaded from storage.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function TicketTracker({ initialQuery }: TicketTrackerProps) {
  const [query, setQuery] = useState(initialQuery ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<DamageTicketResponse | null>(null);

  const lookupTicket = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setError("Please enter a Ticket Code (e.g. RD-2026-0002) or numeric ID.");
      setTicket(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await getTicket(trimmed);
      setTicket(result);
    } catch (err) {
      setTicket(null);
      if (err instanceof ApiError) {
        setError(err.detail);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to look up ticket status.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const trimmedInitial = initialQuery?.trim();
    if (trimmedInitial) {
      setQuery(trimmedInitial);
      void lookupTicket(trimmedInitial);
    }
  }, [initialQuery, lookupTicket]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookupTicket(query);
  }

  const normalizedStatus = ticket?.status?.toUpperCase() as
    | TicketStatus
    | undefined;
  const currentStepIndex = normalizedStatus
    ? LIFECYCLE_STEPS.findIndex((step) => step.status === normalizedStatus)
    : -1;

  const beforeUrl = ticket ? resolveMediaUrl(ticket.before_image_url) : null;
  const afterUrl = ticket?.after_image_url
    ? resolveMediaUrl(ticket.after_image_url)
    : null;
  const cachedBeforeUrl = ticket
    ? getCachedTicketMedia(ticket.ticket_code, "before")
    : null;
  const cachedAfterUrl = ticket
    ? getCachedTicketMedia(ticket.ticket_code, "after")
    : null;

  return (
    <div className="space-y-6">
      {/* Search Bar Card */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base text-slate-900">
            Track Ticket Status
          </CardTitle>
          <CardDescription>
            Look up live repair progress using your RoadWatch Ticket Code or
            numeric ticket ID.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2.5 sm:flex-row"
          >
            <div className="group relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400 transition-[color,transform] duration-200 ease-out group-hover:text-teal group-focus-within:scale-110 group-focus-within:text-teal motion-reduce:group-focus-within:scale-100" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. RD-2026-0002 or 2"
                aria-label="Ticket code or numeric ID"
                className="h-10 bg-white pl-9 text-sm"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={loading}
              className="h-10 px-5"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <span>Check Status</span>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Loading State */}
      {loading && (
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Skeleton className="h-6 w-44" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
            <Skeleton className="aspect-video w-full max-w-md rounded-xl" />
          </CardContent>
        </Card>
      )}

      {/* Error State */}
      {!loading && error && (
        <Alert
          variant="destructive"
          className="border-red-200 bg-red-50 text-red-900"
        >
          <AlertCircle className="size-4" />
          <AlertTitle>Unable to retrieve ticket</AlertTitle>
          <AlertDescription className="text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      {/* Empty / Initial State */}
      {!loading && !error && !ticket && (
        <Card className="border-dashed border-border-strong bg-card/80 shadow-xs">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="flex size-11 items-center justify-center rounded-full border border-teal-border bg-teal-soft text-teal shadow-xs">
              <Search className="size-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Enter a Ticket Code or ID to Check Status
            </h3>
            <p className="max-w-md text-xs leading-relaxed text-slate-600">
              Enter your Ticket Code (for example,{" "}
              <span className="font-mono font-medium text-slate-800">
                RD-2026-0002
              </span>
              ) or numeric ticket ID above to view its live repair lifecycle,
              priority score, and inspection imagery.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Success State */}
      {!loading && !error && ticket && (
        <div className="space-y-6">
          <Card className="border-slate-200 bg-white shadow-xs">
            {/* Header */}
            <CardHeader className="space-y-3 border-b border-slate-100 pb-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="font-mono text-xl font-bold text-slate-900">
                      {ticket.ticket_code}
                    </CardTitle>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                      ID #{ticket.id}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 text-sm text-slate-600">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />
                    <span>
                      {ticket.road_name ||
                        `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={ticket.status} />
                  <SeverityBadge severity={ticket.severity_level} />
                  <PriorityBadge priority={ticket.priority} />
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-6 pt-6">
              {/* Visual Lifecycle Indicator */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Repair Lifecycle
                </h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {LIFECYCLE_STEPS.map(
                    ({ status, label, Icon, activeClasses, dotClasses }, index) => {
                      const isCurrent = normalizedStatus === status;
                      const isPast =
                        currentStepIndex > -1 && index < currentStepIndex;

                      return (
                        <div
                          key={status}
                          className={cn(
                            "flex items-center gap-2.5 rounded-xl border p-3 transition-[color,background-color,border-color,box-shadow] duration-150 ease-standard",
                            isCurrent
                              ? cn(activeClasses, "shadow-xs")
                              : isPast
                                ? "border-slate-200 bg-slate-50 text-slate-700"
                                : "border-slate-200/80 bg-white text-slate-400",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-full",
                              isCurrent
                                ? dotClasses
                                : isPast
                                  ? "bg-slate-200 text-slate-700"
                                  : "bg-slate-100 text-slate-400",
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              {label}
                            </p>
                            <p className="text-[10px] opacity-80">
                              {isCurrent
                                ? "Current"
                                : isPast
                                  ? "Completed"
                                  : "Upcoming"}
                            </p>
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Conditional Cluster Info (only when report_count > 1) */}
              {ticket.report_count > 1 && (
                <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
                  <Users className="size-4 shrink-0 text-blue-700" />
                  <p>
                    <span className="font-semibold">
                      {ticket.report_count} community reports
                    </span>{" "}
                    are linked to this ticket.
                  </p>
                </div>
              )}

              {/* Metadata Grid */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Ticket Details
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-xs text-slate-500">Primary Damage</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      <span className="font-mono text-xs text-slate-600">
                        {ticket.primary_class_code}
                      </span>{" "}
                      — {ticket.primary_class_name}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-xs text-slate-500">Priority Score</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                      {ticket.priority_score}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-xs text-slate-500">Road Tier</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {formatRoadTier(ticket.road_tier)}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="flex items-center gap-1 text-xs text-slate-500">
                      <CalendarClock className="size-3.5" />
                      <span>Created</span>
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      {formatTimestamp(ticket.created_at)}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="flex items-center gap-1 text-xs text-slate-500">
                      <CalendarClock className="size-3.5" />
                      <span>Last Updated</span>
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      {formatTimestamp(ticket.updated_at)}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-xs text-slate-500">Assigned Crew</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      {ticket.assigned_to || "Unassigned"}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Before / After Visuals */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Inspection Imagery
                </h3>
                <div
                  className={cn(
                    "grid gap-4",
                    afterUrl || cachedAfterUrl
                      ? "sm:grid-cols-2"
                      : "sm:grid-cols-1 max-w-xl",
                  )}
                >
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-medium text-slate-700">
                      Before Repair (Reported Image)
                    </div>
                    <AnnotatedImageViewer
                      key={`before-${ticket.id}-${beforeUrl ?? ""}`}
                      imageUrl={beforeUrl || ""}
                      fallbackUrl={cachedBeforeUrl}
                      detections={ticket.detections_json}
                      alt={`Reported road damage for ${ticket.ticket_code}`}
                    />
                  </div>
                  {(afterUrl || cachedAfterUrl) && (
                    <MediaPreviewCard
                      key={`after-${ticket.id}-${afterUrl ?? ""}`}
                      title="After Repair / Verification Image"
                      url={afterUrl}
                      fallbackUrl={cachedAfterUrl}
                      alt={`Post-repair image for ${ticket.ticket_code}`}
                    />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
