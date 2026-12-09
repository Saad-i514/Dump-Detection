"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  History,
  Image as ImageIcon,
  ImageOff,
  LayoutDashboard,
  Loader2,
  MapPin,
  Radar,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  Users,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { AnnotatedImageViewer } from "@/components/shared/AnnotatedImageViewer";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  ApiError,
  deleteTicket,
  getNearbyBundle,
  getTicket,
  resolveMediaUrl,
  resolveTicketWithProof,
  updateTicket,
  updateTicketPriority,
  updateTicketStatus,
} from "@/lib/api";
import {
  cacheTicketMedia,
  getCachedTicketMedia,
} from "@/lib/media-cache";
import { cn } from "@/lib/utils";
import type {
  DamageTicketResponse,
  NearbyBundleResponse,
  ProofOfRepairVerificationResponse,
  RepairPriority,
  TicketStatus,
  TicketUpdate,
} from "@/types/api";

export interface TicketDetailDrawerProps {
  ticket: DamageTicketResponse | null;
  onClose: () => void;
  onTicketUpdated: (updated: DamageTicketResponse) => void;
  onTicketDeleted: (deletedId: number) => void;
  onSelectTicket?: (ticket: DamageTicketResponse) => void;
  onViewOnMap?: (ticket: DamageTicketResponse) => void;
}

type DrawerTab = "overview" | "media" | "reports" | "updates" | "actions";
type MediaCompareMode = "both" | "before" | "after";

const STATUS_LABELS: Record<TicketStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  NEEDS_REVIEW: "Needs Review",
  RESOLVED: "Resolved",
};

const PRIORITY_LABELS: Record<RepairPriority, string> = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
};

const RADIUS_OPTIONS = [
  { value: "500", label: "500m" },
  { value: "1000", label: "1000m" },
  { value: "2500", label: "2500m" },
  { value: "5000", label: "5000m" },
] as const;

const LIFECYCLE_STAGES: {
  status: TicketStatus;
  label: string;
  Icon: typeof Clock;
  activeTone: string;
  dotTone: string;
}[] = [
  {
    status: "PENDING",
    label: "Pending",
    Icon: Clock,
    activeTone: "border-ochre-border bg-ochre-soft text-ochre-fg",
    dotTone: "bg-ochre text-on-dark",
  },
  {
    status: "IN_PROGRESS",
    label: "In Progress",
    Icon: Wrench,
    activeTone: "border-indigo-border bg-indigo-soft text-indigo",
    dotTone: "bg-indigo text-on-dark",
  },
  {
    status: "NEEDS_REVIEW",
    label: "Needs Review",
    Icon: AlertCircle,
    activeTone: "border-clay-border bg-clay-soft text-clay-fg",
    dotTone: "bg-clay text-on-dark",
  },
  {
    status: "RESOLVED",
    label: "Resolved",
    Icon: CheckCircle2,
    activeTone: "border-sage-border bg-sage-soft text-sage-fg",
    dotTone: "bg-sage text-on-dark",
  },
];

function normalizeStatus(value: string): TicketStatus {
  const upper = value.toUpperCase();
  if (
    upper === "PENDING" ||
    upper === "IN_PROGRESS" ||
    upper === "NEEDS_REVIEW" ||
    upper === "RESOLVED"
  ) {
    return upper;
  }
  return "PENDING";
}

function normalizePriority(value: string): RepairPriority {
  const upper = value.toUpperCase();
  if (
    upper === "LOW" ||
    upper === "MEDIUM" ||
    upper === "HIGH" ||
    upper === "CRITICAL"
  ) {
    return upper;
  }
  return "MEDIUM";
}

function formatRoadTier(roadTier?: string | null): string {
  switch (roadTier) {
    case "highway":
      return "Highway";
    case "main_road":
      return "Main Road";
    case "residential":
      return "Residential";
    default:
      return roadTier || "Standard Road";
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

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return fallback;
}

function AfterRepairImagePreview({
  url,
  fallbackUrl,
  alt,
}: {
  url: string | null;
  fallbackUrl?: string | null;
  alt: string;
}) {
  const [failedPrimaryUrl, setFailedPrimaryUrl] = useState<string | null>(null);
  const [failedFallbackUrl, setFailedFallbackUrl] = useState<string | null>(
    null,
  );

  const primaryFailed = !url || failedPrimaryUrl === url;
  const canUseFallback =
    primaryFailed &&
    Boolean(fallbackUrl) &&
    failedFallbackUrl !== fallbackUrl;
  const activeSrc = !primaryFailed
    ? url
    : canUseFallback
      ? fallbackUrl!
      : null;

  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface-alt/60 shadow-xs">
      <div className="flex items-center justify-between border-b border-border bg-surface px-3.5 py-2 text-xs font-medium text-indigo">
        <span>After-Repair Verification Image</span>
        <Badge
          variant="outline"
          className="border-sage-border bg-sage-soft text-[10px] text-sage-fg"
        >
          Post-Repair
        </Badge>
      </div>
      <div className="relative flex aspect-video w-full items-center justify-center bg-surface-alt">
        {activeSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeSrc}
            alt={alt}
            onError={() => {
              if (!primaryFailed && url) {
                setFailedPrimaryUrl(url);
              } else if (fallbackUrl) {
                setFailedFallbackUrl(fallbackUrl);
              }
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 px-4 text-center text-text-muted">
            <ImageOff className="size-5 text-text-muted/75" />
            <span className="text-xs font-medium">
              After-repair image unavailable
            </span>
            <span className="text-[11px] text-text-muted">
              Media file could not be loaded from storage.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function TicketDetailDrawer({
  ticket,
  onClose,
  onTicketUpdated,
  onTicketDeleted,
  onSelectTicket,
  onViewOnMap,
}: TicketDetailDrawerProps) {
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const timelineSectionRef = useRef<HTMLElement | null>(null);

  const [activeTab, setActiveTab] = useState<DrawerTab>("overview");
  const [mediaCompareMode, setMediaCompareMode] =
    useState<MediaCompareMode>("both");
  const [highlightTimeline, setHighlightTimeline] = useState(false);

  const [detailTicket, setDetailTicket] =
    useState<DamageTicketResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Operational update form state
  const [status, setStatus] = useState<TicketStatus>("PENDING");
  const [priority, setPriority] = useState<RepairPriority>("MEDIUM");
  const [assignedTo, setAssignedTo] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [repairNotes, setRepairNotes] = useState("");

  // Save / Priority override / Delete state
  const [saving, setSaving] = useState(false);
  const [applyingPriority, setApplyingPriority] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Section A: AI Proof-of-Repair Verification state
  const [proofExpanded, setProofExpanded] = useState(true);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [localAfterPreviewUrl, setLocalAfterPreviewUrl] = useState<
    string | null
  >(null);
  const [verifyingProof, setVerifyingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofResult, setProofResult] =
    useState<ProofOfRepairVerificationResponse | null>(null);

  // Section B: Corridor Work-Order Bundling state
  const [bundleExpanded, setBundleExpanded] = useState(true);
  const [bundleRadius, setBundleRadius] = useState<string>("1000");
  const [scanningBundle, setScanningBundle] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [bundleResult, setBundleResult] =
    useState<NearbyBundleResponse | null>(null);

  const activeTicket =
    detailTicket && ticket && detailTicket.id === ticket.id
      ? detailTicket
      : ticket;

  // Revoke local preview URL on cleanup/change
  useEffect(() => {
    return () => {
      if (localAfterPreviewUrl) {
        URL.revokeObjectURL(localAfterPreviewUrl);
      }
    };
  }, [localAfterPreviewUrl]);

  const ticketId = ticket?.id ?? null;

  // Fetch full ticket details on open or when switching to a different ticket ID
  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;

      if (ticketId === null) {
        setDetailTicket(null);
        setActiveTab("overview");
        setMediaCompareMode("both");
        setHighlightTimeline(false);
        setSaveSuccess(null);
        setSaveError(null);
        setDeleteError(null);
        setDeleteDialogOpen(false);
        setAfterFile(null);
        setLocalAfterPreviewUrl(null);
        setProofError(null);
        setProofResult(null);
        setBundleError(null);
        setBundleResult(null);
        return;
      }

      setActiveTab("overview");
      setMediaCompareMode("both");
      setHighlightTimeline(false);
      setLoadingDetail(true);
      setSaveSuccess(null);
      setSaveError(null);
      setDeleteError(null);
      setAfterFile(null);
      setLocalAfterPreviewUrl(null);
      setProofError(null);
      setProofResult(null);
      setBundleError(null);
      setBundleResult(null);
      if (proofInputRef.current) {
        proofInputRef.current.value = "";
      }
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }

      void (async () => {
        try {
          const full = await getTicket(ticketId);
          if (!cancelled) {
            setDetailTicket(full);
          }
        } catch {
          // Keep the passed summary ticket visible if background refresh fails
        } finally {
          if (!cancelled) {
            setLoadingDetail(false);
          }
        }
      })();
    });

    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  // Sync operational form fields whenever activeTicket changes
  useEffect(() => {
    if (!activeTicket) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStatus(normalizeStatus(activeTicket.status));
      setPriority(normalizePriority(activeTicket.priority));
      setAssignedTo(activeTicket.assigned_to ?? "");
      setEstimatedCost(
        activeTicket.estimated_cost !== null &&
          activeTicket.estimated_cost !== undefined
          ? String(activeTicket.estimated_cost)
          : "",
      );
      setRepairNotes(activeTicket.repair_notes ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [activeTicket]);

  // Reset scroll to top when switching tabs (unless jumping to timeline)
  function handleTabChange(nextTab: DrawerTab) {
    setActiveTab(nextTab);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }

  function handleViewTimeline() {
    setActiveTab("overview");
    setHighlightTimeline(true);
    setTimeout(() => {
      timelineSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
    setTimeout(() => {
      setHighlightTimeline(false);
    }, 1800);
  }

  function handleJumpToUpdateStatus() {
    setActiveTab("updates");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setTimeout(() => {
      const trigger = document.getElementById("drawer-status");
      trigger?.focus();
    }, 80);
  }

  async function handleSaveUpdates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTicket) return;

    setSaving(true);
    setSaveSuccess(null);
    setSaveError(null);

    const trimmedCost = estimatedCost.trim();
    let parsedCost: number | null = null;
    if (trimmedCost.length > 0) {
      const num = Number(trimmedCost);
      if (Number.isNaN(num) || num < 0) {
        setSaving(false);
        setSaveError("Estimated cost must be a valid non-negative number.");
        return;
      }
      parsedCost = num;
    }

    const initialStatus = normalizeStatus(activeTicket.status);
    const statusChanged = status !== initialStatus;

    const payload: TicketUpdate = {
      priority,
      assigned_to: assignedTo.trim() || null,
      estimated_cost: parsedCost,
      repair_notes: repairNotes.trim() || null,
    };

    try {
      let updated = await updateTicket(activeTicket.id, payload);
      if (statusChanged) {
        updated = await updateTicketStatus(activeTicket.id, status);
      }
      setDetailTicket(updated);
      setSaveSuccess("Ticket updated successfully");
      onTicketUpdated(updated);
    } catch (err) {
      setSaveError(getErrorMessage(err, "Failed to save operational updates."));
    } finally {
      setSaving(false);
    }
  }

  async function handlePriorityOverride() {
    if (!activeTicket) return;

    setApplyingPriority(true);
    setSaveSuccess(null);
    setSaveError(null);

    try {
      const updated = await updateTicketPriority(activeTicket.id, {
        priority,
        repair_notes: repairNotes.trim() || null,
      });
      setDetailTicket(updated);
      setSaveSuccess("Priority override applied successfully");
      onTicketUpdated(updated);
    } catch (err) {
      setSaveError(getErrorMessage(err, "Failed to apply priority override."));
    } finally {
      setApplyingPriority(false);
    }
  }

  function handleProofFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setProofError(null);
    setProofResult(null);

    if (localAfterPreviewUrl) {
      URL.revokeObjectURL(localAfterPreviewUrl);
    }

    if (!file) {
      setAfterFile(null);
      setLocalAfterPreviewUrl(null);
      return;
    }

    setAfterFile(file);
    setLocalAfterPreviewUrl(URL.createObjectURL(file));
  }

  function handleClearProofFile() {
    if (proofInputRef.current) {
      proofInputRef.current.value = "";
    }
    if (localAfterPreviewUrl) {
      URL.revokeObjectURL(localAfterPreviewUrl);
    }
    setAfterFile(null);
    setLocalAfterPreviewUrl(null);
    setProofError(null);
  }

  async function handleVerifyRepair() {
    if (!activeTicket || !afterFile) return;

    setVerifyingProof(true);
    setProofError(null);
    setProofResult(null);

    try {
      const result = await resolveTicketWithProof(activeTicket.id, afterFile);
      await cacheTicketMedia(activeTicket.ticket_code, "after", afterFile);
      setProofResult(result);

      // Re-fetch full ticket and notify parent dashboard so KPIs/map/table stay in sync
      const refreshed = await getTicket(activeTicket.id);
      setDetailTicket(refreshed);
      onTicketUpdated(refreshed);
    } catch (err) {
      setProofError(
        getErrorMessage(err, "Failed to verify repair proof image."),
      );
    } finally {
      setVerifyingProof(false);
    }
  }

  async function handleScanCorridor() {
    if (!activeTicket) return;

    setScanningBundle(true);
    setBundleError(null);

    try {
      const radiusMeters = Number(bundleRadius) || 1000;
      const result = await getNearbyBundle(activeTicket.id, radiusMeters);
      setBundleResult(result);
    } catch (err) {
      setBundleError(
        getErrorMessage(err, "Failed to scan corridor for nearby tickets."),
      );
    } finally {
      setScanningBundle(false);
    }
  }

  async function handleConfirmDelete() {
    if (!activeTicket) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const deletedId = activeTicket.id;
      await deleteTicket(deletedId);
      setDeleteDialogOpen(false);
      onClose();
      onTicketDeleted(deletedId);
    } catch (err) {
      setDeleteError(getErrorMessage(err, "Failed to delete ticket."));
    } finally {
      setDeleting(false);
    }
  }

  const beforeUrl = activeTicket
    ? resolveMediaUrl(activeTicket.before_image_url) || ""
    : "";
  const afterUrl = activeTicket?.after_image_url
    ? resolveMediaUrl(activeTicket.after_image_url)
    : null;
  const cachedBeforeUrl = activeTicket
    ? getCachedTicketMedia(activeTicket.ticket_code, "before")
    : null;
  const cachedAfterUrl = activeTicket
    ? getCachedTicketMedia(activeTicket.ticket_code, "after")
    : null;
  const hasAfterMedia = Boolean(afterUrl || cachedAfterUrl);

  const detections = activeTicket?.detections_json ?? [];
  const reports = activeTicket?.reports ?? [];
  const citizenReportCount = reports.filter(
    (r) => r.source_type.toUpperCase() !== "CCTV",
  ).length;
  const cctvReportCount = reports.filter(
    (r) => r.source_type.toUpperCase() === "CCTV",
  ).length;

  const normalizedCurrentStatus = activeTicket
    ? normalizeStatus(activeTicket.status)
    : "PENDING";
  const currentStageIndex = LIFECYCLE_STAGES.findIndex(
    (s) => s.status === normalizedCurrentStatus,
  );

  const tabs: {
    id: DrawerTab;
    label: string;
    Icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: "overview", label: "Overview", Icon: LayoutDashboard },
    {
      id: "media",
      label: "Inspection Media",
      Icon: ImageIcon,
      count: detections.length > 0 ? detections.length : undefined,
    },
    {
      id: "reports",
      label: "Linked Reports",
      Icon: Users,
      count: activeTicket?.report_count,
    },
    { id: "updates", label: "Operational Updates", Icon: SlidersHorizontal },
    { id: "actions", label: "Actions", Icon: ShieldCheck },
  ];

  return (
    <>
      <Sheet
        open={Boolean(ticket)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={false}
          overlayClassName="bg-charcoal/15 backdrop-blur-[1px]"
          className="h-dvh w-full max-w-none gap-0 overflow-hidden border-l-0 bg-paper p-0 shadow-overlay lg:w-[44vw] lg:min-w-[560px] lg:border-l lg:border-border xl:w-[43vw] xl:max-w-[740px]"
        >
          {activeTicket && (
            <div className="flex h-full min-h-0 min-w-0 flex-col">
              {/* 1. Fixed Top Header */}
              <SheetHeader className="shrink-0 border-b border-border bg-surface px-5 pt-4 pb-3.5 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SheetTitle className="font-mono text-xl leading-none font-bold tracking-tight text-indigo">
                        {activeTicket.ticket_code}
                      </SheetTitle>
                      <span className="rounded-sm border border-border bg-surface-alt px-2 py-0.5 font-mono text-xs text-text-muted">
                        #{activeTicket.id}
                      </span>
                      <span className="rounded-sm bg-indigo px-2.5 py-0.5 font-mono text-xs font-semibold text-on-dark">
                        Score {activeTicket.priority_score.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={activeTicket.status} />
                      <SeverityBadge severity={activeTicket.severity_level} />
                      <PriorityBadge priority={activeTicket.priority} />
                      <Badge
                        variant="outline"
                        className="border-border bg-surface-alt font-mono text-[11px] font-medium text-indigo"
                      >
                        {activeTicket.primary_class_code} ·{" "}
                        {activeTicket.primary_class_name}
                      </Badge>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={onClose}
                    aria-label="Close ticket inspection panel"
                    className="shrink-0 rounded-sm border border-border bg-surface-alt/60 text-indigo hover:bg-surface-alt"
                  >
                    <X className="size-4" />
                  </Button>
                </div>

                <SheetDescription className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                  <span className="inline-flex items-center gap-1.5 font-medium text-charcoal">
                    <MapPin className="size-3.5 shrink-0 text-ochre" />
                    <span>
                      {activeTicket.road_name ||
                        activeTicket.address ||
                        "Unnamed Road Segment"}
                    </span>
                  </span>
                  <span className="text-border-strong">•</span>
                  <span className="rounded-sm bg-surface-alt px-1.5 py-0.5 text-[11px] font-medium text-indigo">
                    {formatRoadTier(activeTicket.road_tier)}
                  </span>
                  <span className="text-border-strong">•</span>
                  <span className="font-mono text-[11px] text-text-muted">
                    {activeTicket.latitude.toFixed(5)},{" "}
                    {activeTicket.longitude.toFixed(5)}
                  </span>
                </SheetDescription>
              </SheetHeader>

              {/* 2. Fixed Navigation Tab Bar */}
              <div
                role="tablist"
                aria-label="Ticket inspection sections"
                className="shrink-0 overflow-x-auto border-b border-border bg-surface px-4 sm:px-6"
              >
                <div className="flex min-w-max items-center gap-1">
                  {tabs.map(({ id, label, Icon, count }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleTabChange(id)}
                        className={cn(
                          "relative inline-flex cursor-pointer items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-medium whitespace-nowrap transition-colors duration-180 focus-visible:outline-none",
                          isActive
                            ? "border-ochre font-semibold text-indigo"
                            : "border-transparent text-text-muted hover:border-border-strong hover:text-indigo",
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-3.5 shrink-0",
                            isActive ? "text-ochre" : "text-text-muted",
                          )}
                        />
                        <span>{label}</span>
                        {count !== undefined && (
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.25 font-mono text-[10px] leading-tight",
                              isActive
                                ? "bg-indigo text-on-dark"
                                : "bg-surface-alt text-text-muted",
                            )}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Independently Scrollable Tab Content Area */}
              <div
                ref={scrollContainerRef}
                className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6"
              >
                {/* TAB 1: OVERVIEW */}
                {activeTab === "overview" && (
                  <div className="space-y-5">
                    {/* Compact KPI Summary Row */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          Priority Score
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-indigo tabular-nums">
                          {activeTicket.priority_score.toFixed(1)}
                        </p>
                      </div>

                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          AI Detections
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-indigo tabular-nums">
                          {activeTicket.detection_count || detections.length}
                        </p>
                      </div>

                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          Linked Reports
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-indigo tabular-nums">
                          {activeTicket.report_count}
                        </p>
                      </div>

                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          Max Severity
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-clay-fg tabular-nums">
                          {activeTicket.max_severity_score.toFixed(1)}
                        </p>
                      </div>
                    </div>

                    {/* Defect & Operational Metadata Card */}
                    <section className="space-y-4 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                        <div>
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            Defect &amp; Assignment Summary
                          </h3>
                          <p className="text-xs text-text-muted">
                            AI classification, road context, and current crew
                            assignment.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleTabChange("media")}
                          className="h-8 gap-1 text-xs"
                        >
                          <span>Inspect Media</span>
                          <ArrowRight className="size-3.5" />
                        </Button>
                      </div>

                      <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2">
                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Primary Defect Class
                          </dt>
                          <dd className="mt-1 font-medium text-charcoal">
                            <span className="font-mono font-semibold text-indigo">
                              {activeTicket.primary_class_code}
                            </span>{" "}
                            — {activeTicket.primary_class_name}
                          </dd>
                        </div>

                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Road Classification
                          </dt>
                          <dd className="mt-1 font-medium text-charcoal">
                            {formatRoadTier(activeTicket.road_tier)}
                          </dd>
                        </div>

                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Assigned Crew
                          </dt>
                          <dd className="mt-1 font-medium text-charcoal">
                            {activeTicket.assigned_to || (
                              <span className="text-text-muted italic">
                                Unassigned
                              </span>
                            )}
                          </dd>
                        </div>

                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Estimated Repair Cost
                          </dt>
                          <dd className="mt-1 font-mono font-semibold text-indigo">
                            {activeTicket.estimated_cost !== null &&
                            activeTicket.estimated_cost !== undefined
                              ? activeTicket.estimated_cost.toLocaleString()
                              : "—"}
                          </dd>
                        </div>

                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Reported At
                          </dt>
                          <dd className="mt-1 font-medium text-charcoal">
                            {formatTimestamp(activeTicket.created_at)}
                          </dd>
                        </div>

                        <div className="rounded-sm border border-border bg-surface-alt/55 px-3.5 py-2.5">
                          <dt className="text-[11px] text-text-muted">
                            Last Updated
                          </dt>
                          <dd className="mt-1 font-medium text-charcoal">
                            {formatTimestamp(activeTicket.updated_at)}
                          </dd>
                        </div>
                      </dl>

                      {activeTicket.repair_notes && (
                        <div className="rounded-sm border border-border bg-paper px-3.5 py-3">
                          <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                            Field &amp; Repair Notes
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-charcoal">
                            {activeTicket.repair_notes}
                          </p>
                        </div>
                      )}
                    </section>

                    {/* Ticket Lifecycle & Timeline */}
                    <section
                      ref={timelineSectionRef}
                      className={cn(
                        "space-y-4 rounded-md border bg-surface p-5 shadow-card transition-all duration-300",
                        highlightTimeline
                          ? "border-ochre ring-2 ring-ochre/35"
                          : "border-border",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <History className="size-4 text-ochre" />
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            Ticket Lifecycle &amp; Timeline
                          </h3>
                        </div>
                        <StatusBadge status={activeTicket.status} />
                      </div>

                      {/* 4-Stage Progress Bar */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {LIFECYCLE_STAGES.map((stage, idx) => {
                          const StageIcon = stage.Icon;
                          const isCurrent = idx === currentStageIndex;
                          const isCompleted = idx < currentStageIndex;
                          return (
                            <div
                              key={stage.status}
                              className={cn(
                                "flex items-center gap-2 rounded-sm border px-2.5 py-2 text-xs transition-colors",
                                isCurrent
                                  ? stage.activeTone
                                  : isCompleted
                                    ? "border-sage-border bg-sage-soft/50 text-sage-fg"
                                    : "border-border bg-surface-alt/40 text-text-muted",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded-full",
                                  isCurrent
                                    ? stage.dotTone
                                    : isCompleted
                                      ? "bg-sage text-on-dark"
                                      : "bg-border text-text-muted",
                                )}
                              >
                                <StageIcon className="size-3" />
                              </span>
                              <span className="truncate font-medium">
                                {stage.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Real Chronological Events */}
                      <ol className="relative ml-2.5 space-y-3 border-l border-border pl-5 text-xs">
                        <li className="relative">
                          <span className="absolute -left-[25px] top-1 size-2.5 rounded-full border-2 border-surface bg-ochre" />
                          <p className="font-semibold text-indigo">
                            Ticket Created
                          </p>
                          <p className="text-text-muted">
                            {formatTimestamp(activeTicket.created_at)} ·{" "}
                            {activeTicket.primary_class_code} (
                            {activeTicket.primary_class_name}) detected
                          </p>
                        </li>

                        {reports.slice(0, 3).map((report) => (
                          <li key={report.id} className="relative">
                            <span className="absolute -left-[25px] top-1 size-2.5 rounded-full border-2 border-surface bg-indigo" />
                            <p className="font-semibold text-charcoal">
                              {report.source_type} Report Linked
                            </p>
                            <p className="text-text-muted">
                              {formatTimestamp(report.created_at)} ·{" "}
                              {report.reporter_name || "Anonymous"}
                            </p>
                          </li>
                        ))}

                        {activeTicket.updated_at !== activeTicket.created_at && (
                          <li className="relative">
                            <span className="absolute -left-[25px] top-1 size-2.5 rounded-full border-2 border-surface bg-indigo-muted" />
                            <p className="font-semibold text-charcoal">
                              Latest Record Update
                            </p>
                            <p className="text-text-muted">
                              {formatTimestamp(activeTicket.updated_at)} ·
                              Status: {STATUS_LABELS[normalizedCurrentStatus]}
                            </p>
                          </li>
                        )}

                        {activeTicket.repaired_at && (
                          <li className="relative">
                            <span className="absolute -left-[25px] top-1 size-2.5 rounded-full border-2 border-surface bg-sage" />
                            <p className="font-semibold text-sage-fg">
                              Repair Completed
                            </p>
                            <p className="text-text-muted">
                              {formatTimestamp(activeTicket.repaired_at)}
                            </p>
                          </li>
                        )}
                      </ol>
                    </section>

                    {/* Quick AI Detection Preview */}
                    {detections.length > 0 && (
                      <section className="space-y-3 rounded-md border border-border bg-surface p-5 shadow-card">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            AI Detection Snapshot ({detections.length})
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleTabChange("media")}
                            className="cursor-pointer text-xs font-medium text-indigo underline-offset-4 hover:text-ochre-fg hover:underline"
                          >
                            View Annotated Imagery
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {detections.map((det, idx) => (
                            <div
                              key={`${det.code}-${idx}`}
                              className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface-alt/70 px-3 py-1.5 text-xs"
                            >
                              <span
                                className="size-2 rounded-full"
                                style={{
                                  backgroundColor:
                                    det.severity_hex || "#A75B41",
                                }}
                              />
                              <span className="font-mono font-semibold text-indigo">
                                {det.code}
                              </span>
                              <span className="text-charcoal">
                                {det.class_name}
                              </span>
                              <span className="font-mono text-[11px] text-text-muted">
                                {Math.round(det.confidence * 100)}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}

                {/* TAB 2: INSPECTION MEDIA */}
                {activeTab === "media" && (
                  <div className="space-y-5">
                    <section className="space-y-4 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                        <div>
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            AI Detection Visuals &amp; Inspection Media
                          </h3>
                          <p className="mt-0.5 text-xs text-text-muted">
                            {activeTicket.primary_class_code} —{" "}
                            {activeTicket.primary_class_name} ·{" "}
                            {detections.length}{" "}
                            {detections.length === 1
                              ? "detection"
                              : "detections"}{" "}
                            logged
                          </p>
                        </div>

                        {hasAfterMedia && (
                          <div className="inline-flex rounded-sm border border-border bg-surface-alt p-0.5 text-xs">
                            {(
                              [
                                { value: "both", label: "Compare" },
                                { value: "before", label: "Before" },
                                { value: "after", label: "After" },
                              ] as const
                            ).map((mode) => (
                              <button
                                key={mode.value}
                                type="button"
                                onClick={() => setMediaCompareMode(mode.value)}
                                className={cn(
                                  "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                                  mediaCompareMode === mode.value
                                    ? "bg-indigo text-on-dark shadow-xs"
                                    : "text-text-muted hover:text-indigo",
                                )}
                              >
                                {mode.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div
                        className={cn(
                          "space-y-4",
                          hasAfterMedia &&
                            mediaCompareMode === "both" &&
                            "grid gap-4 space-y-0 xl:grid-cols-2",
                        )}
                      >
                        {(!hasAfterMedia || mediaCompareMode !== "after") && (
                          <div className="overflow-hidden rounded-md border border-border bg-surface-alt/55 p-3.5 shadow-xs">
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-indigo">
                                Before-Repair AI Inspection
                              </span>
                              <Badge
                                variant="outline"
                                className="border-ochre-border bg-ochre-soft font-mono text-[10px] text-ochre-fg"
                              >
                                YOLO Annotated
                              </Badge>
                            </div>
                            <AnnotatedImageViewer
                              imageUrl={beforeUrl}
                              fallbackUrl={cachedBeforeUrl}
                              detections={activeTicket.detections_json}
                              maxHeightClassName="max-h-[58vh] sm:max-h-[520px]"
                              alt={`AI annotated inspection image for ${activeTicket.ticket_code}`}
                            />
                          </div>
                        )}

                        {hasAfterMedia && mediaCompareMode !== "before" && (
                          <AfterRepairImagePreview
                            url={afterUrl}
                            fallbackUrl={cachedAfterUrl}
                            alt={`After-repair image for ${activeTicket.ticket_code}`}
                          />
                        )}
                      </div>
                    </section>

                    {/* Detailed AI Detection Breakdown Table */}
                    <section className="space-y-3 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            AI Bounding-Box Detections
                          </h3>
                          <p className="text-xs text-text-muted">
                            Confidence scores, relative frame coverage, and
                            severity weighting per detected defect.
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="border-border bg-surface-alt font-mono text-[11px] text-indigo"
                        >
                          {detections.length}{" "}
                          {detections.length === 1 ? "box" : "boxes"}
                        </Badge>
                      </div>

                      {detections.length === 0 ? (
                        <p className="rounded-sm border border-dashed border-border-strong bg-surface-alt/50 px-4 py-6 text-center text-xs text-text-muted">
                          No individual bounding-box detections were stored for
                          this ticket.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-md border border-border">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-border bg-surface-alt/80 text-[11px] font-semibold text-indigo">
                                <th className="px-3.5 py-2.5">Damage Class</th>
                                <th className="px-3.5 py-2.5">Confidence</th>
                                <th className="px-3.5 py-2.5">Area</th>
                                <th className="px-3.5 py-2.5">Severity</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {detections.map((det, idx) => (
                                <tr
                                  key={`${det.code}-${idx}`}
                                  className="bg-surface even:bg-surface-alt/45"
                                >
                                  <td className="px-3.5 py-2.5">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className="size-2.5 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor:
                                            det.severity_hex || "#A75B41",
                                        }}
                                      />
                                      <span className="font-mono font-semibold text-indigo">
                                        {det.code}
                                      </span>
                                      <span className="text-charcoal">
                                        {det.class_name}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3.5 py-2.5 font-mono text-charcoal">
                                    {Math.round(det.confidence * 100)}%
                                  </td>
                                  <td className="px-3.5 py-2.5 font-mono text-text-muted">
                                    {(det.relative_area * 100).toFixed(1)}%
                                  </td>
                                  <td className="px-3.5 py-2.5">
                                    <div className="flex items-center gap-2">
                                      <SeverityBadge
                                        severity={det.severity_level}
                                      />
                                      <span className="font-mono text-[11px] text-text-muted">
                                        {det.severity_score.toFixed(1)}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 3: LINKED REPORTS */}
                {activeTab === "reports" && (
                  <div className="space-y-5">
                    {/* Source Summary Strip */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          Total Reports
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-indigo tabular-nums">
                          {activeTicket.report_count}
                        </p>
                      </div>
                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          Citizen Submissions
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-ochre-fg tabular-nums">
                          {citizenReportCount}
                        </p>
                      </div>
                      <div className="rounded-md border border-border bg-surface p-3.5 shadow-xs">
                        <p className="text-[11px] font-medium text-text-muted">
                          CCTV Detections
                        </p>
                        <p className="mt-1 font-heading text-2xl font-bold text-indigo tabular-nums">
                          {cctvReportCount}
                        </p>
                      </div>
                    </div>

                    <section className="space-y-4 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                        <div className="flex items-center gap-2">
                          <Users className="size-4 text-ochre" />
                          <div>
                            <h3 className="font-heading text-sm font-semibold text-indigo">
                              Linked Community &amp; CCTV Reports
                            </h3>
                            <p className="text-xs text-text-muted">
                              Deduplicated submissions clustered within 20m of
                              this road defect.
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className="border-border bg-surface-alt font-mono text-[11px] text-indigo"
                        >
                          {activeTicket.report_count}{" "}
                          {activeTicket.report_count === 1
                            ? "report"
                            : "reports"}
                        </Badge>
                      </div>

                      {loadingDetail && !activeTicket.reports ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-xs text-text-muted">
                          <Loader2 className="size-4 animate-spin text-indigo" />
                          <span>Loading linked reports...</span>
                        </div>
                      ) : reports.length > 0 ? (
                        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
                          {reports.map((report) => {
                            const isCctv =
                              report.source_type.toUpperCase() === "CCTV";
                            return (
                              <li
                                key={report.id}
                                className="flex min-w-0 flex-col gap-2 bg-surface px-4 py-3.5 even:bg-surface-alt/55 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <Badge
                                    variant="outline"
                                    className={
                                      isCctv
                                        ? "shrink-0 gap-1 border-indigo-border bg-indigo-soft text-[10px] text-indigo"
                                        : "shrink-0 gap-1 border-ochre-border bg-ochre-soft text-[10px] text-ochre-fg"
                                    }
                                  >
                                    {isCctv ? (
                                      <Camera className="size-3" />
                                    ) : (
                                      <User className="size-3" />
                                    )}
                                    <span>{report.source_type}</span>
                                  </Badge>
                                  <div className="min-w-0">
                                    <p
                                      title={
                                        report.reporter_name || "Anonymous"
                                      }
                                      className="truncate text-xs font-semibold text-charcoal"
                                    >
                                      {report.reporter_name || "Anonymous"}
                                    </p>
                                    <p className="font-mono text-[11px] text-text-muted">
                                      Report #{report.id}
                                    </p>
                                  </div>
                                </div>
                                <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-text-muted">
                                  <CalendarClock className="size-3.5 text-ochre" />
                                  {formatTimestamp(report.created_at)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="rounded-md border border-dashed border-border-strong bg-surface-alt/50 px-4 py-8 text-center text-xs text-text-muted">
                          No individual report records returned for this ticket.
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 4: OPERATIONAL UPDATES */}
                {activeTab === "updates" && (
                  <section className="space-y-5 rounded-md border border-border bg-surface p-5 shadow-card">
                    <div className="border-b border-border pb-3">
                      <h3 className="font-heading text-sm font-semibold text-indigo">
                        Operational Updates &amp; Dispatch
                      </h3>
                      <p className="mt-0.5 text-xs text-text-muted">
                        Update repair workflow status, override priority, assign
                        crews, and log repair cost estimates.
                      </p>
                    </div>

                    {saveSuccess && (
                      <Alert className="border-sage-border bg-sage-soft text-sage-fg">
                        <CheckCircle2 className="size-4 text-sage" />
                        <AlertTitle>Saved</AlertTitle>
                        <AlertDescription className="text-sage-fg/90">
                          {saveSuccess}
                        </AlertDescription>
                      </Alert>
                    )}

                    {saveError && (
                      <Alert
                        variant="destructive"
                        className="border-clay-border bg-clay-soft text-clay-fg"
                      >
                        <AlertCircle className="size-4" />
                        <AlertTitle>Update failed</AlertTitle>
                        <AlertDescription className="text-clay-fg/90">
                          {saveError}
                        </AlertDescription>
                      </Alert>
                    )}

                    <form onSubmit={handleSaveUpdates} className="space-y-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="drawer-status">Workflow Status</Label>
                          <Select
                            value={status}
                            onValueChange={(value) => {
                              if (
                                value === "PENDING" ||
                                value === "IN_PROGRESS" ||
                                value === "NEEDS_REVIEW" ||
                                value === "RESOLVED"
                              ) {
                                setStatus(value);
                              }
                            }}
                          >
                            <SelectTrigger
                              id="drawer-status"
                              className="h-10 w-full border-border bg-surface text-sm"
                            >
                              <SelectValue>{STATUS_LABELS[status]}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="PENDING">Pending</SelectItem>
                              <SelectItem value="IN_PROGRESS">
                                In Progress
                              </SelectItem>
                              <SelectItem value="NEEDS_REVIEW">
                                Needs Review
                              </SelectItem>
                              <SelectItem value="RESOLVED">Resolved</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="drawer-priority">
                            Repair Priority
                          </Label>
                          <Select
                            value={priority}
                            onValueChange={(value) => {
                              if (
                                value === "LOW" ||
                                value === "MEDIUM" ||
                                value === "HIGH" ||
                                value === "CRITICAL"
                              ) {
                                setPriority(value);
                              }
                            }}
                          >
                            <SelectTrigger
                              id="drawer-priority"
                              className="h-10 w-full border-border bg-surface text-sm"
                            >
                              <SelectValue>
                                {PRIORITY_LABELS[priority]}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="LOW">LOW</SelectItem>
                              <SelectItem value="MEDIUM">MEDIUM</SelectItem>
                              <SelectItem value="HIGH">HIGH</SelectItem>
                              <SelectItem value="CRITICAL">CRITICAL</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="drawer-assigned">Assigned Crew</Label>
                          <Input
                            id="drawer-assigned"
                            type="text"
                            value={assignedTo}
                            onChange={(e) => setAssignedTo(e.target.value)}
                            placeholder="e.g. Zone-2 Pothole Crew"
                            className="h-10 bg-surface text-sm"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="drawer-cost">Estimated Cost</Label>
                          <Input
                            id="drawer-cost"
                            type="number"
                            step="any"
                            min="0"
                            value={estimatedCost}
                            onChange={(e) => setEstimatedCost(e.target.value)}
                            placeholder="e.g. 25000"
                            className="h-10 bg-surface font-mono text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="drawer-notes">Repair Notes</Label>
                        <textarea
                          id="drawer-notes"
                          rows={4}
                          value={repairNotes}
                          onChange={(e) => setRepairNotes(e.target.value)}
                          placeholder="Add field inspection findings, crew instructions, or repair remarks..."
                          className="w-full rounded-sm border border-border bg-surface px-3.5 py-2.5 text-sm text-charcoal shadow-xs transition-[color,background-color,border-color,box-shadow] duration-180 ease-out outline-none placeholder:text-text-muted hover:border-border-strong focus-visible:border-indigo focus-visible:ring-3 focus-visible:ring-ochre/45"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                        <Button
                          type="submit"
                          disabled={saving || applyingPriority}
                          className="h-10 w-full gap-1.5 sm:w-auto"
                        >
                          {saving ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              <span>Saving...</span>
                            </>
                          ) : (
                            <>
                              <Save className="size-4" />
                              <span>Save Operational Updates</span>
                            </>
                          )}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          disabled={saving || applyingPriority}
                          onClick={() => void handlePriorityOverride()}
                          className="h-10 w-full gap-1.5 sm:w-auto"
                        >
                          {applyingPriority ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              <span>Applying...</span>
                            </>
                          ) : (
                            <>
                              <Zap className="size-4 text-ochre" />
                              <span>Apply Priority Override</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  </section>
                )}

                {/* TAB 5: ACTIONS */}
                {activeTab === "actions" && (
                  <div className="space-y-5">
                    {/* Section A — AI Proof-of-Repair Verification */}
                    <section className="space-y-3 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="size-4 text-sage" />
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            AI Proof-of-Repair Verification
                          </h3>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setProofExpanded((prev) => !prev)}
                          aria-label="Toggle proof-of-repair section"
                          className="border-transparent text-text-muted hover:bg-surface-alt hover:text-indigo"
                        >
                          {proofExpanded ? (
                            <ChevronUp className="size-4" />
                          ) : (
                            <ChevronDown className="size-4" />
                          )}
                        </Button>
                      </div>

                      {proofExpanded && (
                        <div className="space-y-4 pt-1">
                          <p className="text-xs leading-relaxed text-text-muted">
                            Upload an after-repair photo to run automated YOLO
                            verification before closing the ticket.
                          </p>

                          <input
                            ref={proofInputRef}
                            id="after-repair-photo-input"
                            type="file"
                            accept="image/*"
                            onChange={handleProofFileChange}
                            className="sr-only"
                          />

                          {!afterFile || !localAfterPreviewUrl ? (
                            <div className="space-y-1.5">
                              <Label htmlFor="after-repair-photo-input">
                                After-Repair Photo
                              </Label>
                              <button
                                type="button"
                                onClick={() => proofInputRef.current?.click()}
                                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-border-strong bg-surface-alt px-4 py-7 text-xs font-medium text-indigo transition-colors duration-180 hover:border-ochre hover:bg-ochre-soft/65 focus-visible:outline-none"
                              >
                                <Upload className="size-4 text-ochre" />
                                <span>Select After-Repair Photo</span>
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="relative overflow-hidden rounded-md border border-border bg-surface-alt">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={localAfterPreviewUrl}
                                  alt="Selected after-repair photo preview"
                                  className="aspect-video w-full object-cover"
                                />
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon-xs"
                                  onClick={handleClearProofFile}
                                  aria-label="Clear after-repair photo"
                                  className="absolute top-2 right-2 shadow-xs"
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </div>
                              <div className="flex items-center justify-between text-xs text-text-muted">
                                <span className="truncate font-medium text-charcoal">
                                  {afterFile.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => proofInputRef.current?.click()}
                                  className="link-underline cursor-pointer rounded-sm font-medium text-indigo transition-colors hover:text-ochre-fg focus-visible:outline-none"
                                >
                                  Change
                                </button>
                              </div>
                            </div>
                          )}

                          {proofError && (
                            <Alert
                              variant="destructive"
                              className="border-clay-border bg-clay-soft text-clay-fg"
                            >
                              <AlertCircle className="size-4" />
                              <AlertTitle>Verification failed</AlertTitle>
                              <AlertDescription className="text-clay-fg/90">
                                {proofError}
                              </AlertDescription>
                            </Alert>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="default"
                              disabled={!afterFile || verifyingProof}
                              onClick={() => void handleVerifyRepair()}
                              className="h-9 w-full gap-1.5 sm:w-auto"
                            >
                              {verifyingProof ? (
                                <>
                                  <Loader2 className="size-3.5 animate-spin" />
                                  <span>Running AI Repair Verification...</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="size-3.5" />
                                  <span>Approve &amp; Verify Repair</span>
                                </>
                              )}
                            </Button>
                            {afterFile && !verifyingProof && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={handleClearProofFile}
                                className="h-9 gap-1.5 px-3.5 text-xs"
                              >
                                <X className="size-3.5" />
                                <span>Reject Photo</span>
                              </Button>
                            )}
                          </div>

                          {/* Proof-of-Repair Result Card */}
                          {proofResult && (
                            <div
                              className={
                                proofResult.resolved
                                  ? "space-y-3 rounded-md border border-sage-border bg-sage-soft/75 p-4"
                                  : "space-y-3 rounded-md border border-clay-border bg-clay-soft/70 p-4"
                              }
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {proofResult.resolved ? (
                                    <CheckCircle2 className="size-4 text-sage" />
                                  ) : (
                                    <AlertTriangle className="size-4 text-clay" />
                                  )}
                                  <span className="text-xs font-semibold text-charcoal">
                                    {proofResult.resolved
                                      ? "Repair Verified & Resolved"
                                      : "Residual Damage Flagged — Needs Review"}
                                  </span>
                                </div>
                                <StatusBadge status={proofResult.status} />
                              </div>

                              <p className="text-xs text-charcoal">
                                {proofResult.message}
                              </p>

                              {!proofResult.resolved && proofResult.warning && (
                                <p className="rounded-sm border border-ochre-border bg-ochre-soft px-3 py-2 text-xs text-ochre-fg">
                                  {proofResult.warning}
                                </p>
                              )}

                              {!proofResult.resolved &&
                                proofResult.residual_critical_detections
                                  .length > 0 && (
                                  <div className="space-y-2 pt-1">
                                    <p className="text-[11px] font-semibold tracking-wider text-clay-fg uppercase">
                                      Residual Critical Detections (
                                      {
                                        proofResult.residual_critical_detections
                                          .length
                                      }
                                      )
                                    </p>
                                    <AnnotatedImageViewer
                                      imageUrl={
                                        localAfterPreviewUrl ||
                                        resolveMediaUrl(
                                          proofResult.after_image_url,
                                        ) ||
                                        ""
                                      }
                                      detections={
                                        proofResult.residual_critical_detections
                                      }
                                      alt={`Residual damage detected on ${proofResult.ticket_code}`}
                                    />
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      )}
                    </section>

                    {/* Section B — Corridor Work-Order Bundling */}
                    <section className="space-y-3 rounded-md border border-border bg-surface p-5 shadow-card">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Radar className="size-4 text-ochre" />
                          <h3 className="font-heading text-sm font-semibold text-indigo">
                            Corridor Work-Order Bundling
                          </h3>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setBundleExpanded((prev) => !prev)}
                          aria-label="Toggle corridor bundling section"
                          className="border-transparent text-text-muted hover:bg-surface-alt hover:text-indigo"
                        >
                          {bundleExpanded ? (
                            <ChevronUp className="size-4" />
                          ) : (
                            <ChevronDown className="size-4" />
                          )}
                        </Button>
                      </div>

                      {bundleExpanded && (
                        <div className="space-y-4 pt-1">
                          <p className="text-xs leading-relaxed text-text-muted">
                            Identify nearby pending tickets along the same
                            corridor to dispatch a single maintenance crew
                            efficiently.
                          </p>

                          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                            <div className="w-full sm:w-32">
                              <Select
                                value={bundleRadius}
                                onValueChange={(value) => {
                                  if (typeof value === "string") {
                                    setBundleRadius(value);
                                  }
                                }}
                              >
                                <SelectTrigger
                                  aria-label="Corridor scan radius"
                                  className="h-9 w-full border-border bg-surface text-xs"
                                >
                                  <SelectValue>{bundleRadius}m</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  {RADIUS_OPTIONS.map(({ value, label }) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              disabled={scanningBundle}
                              onClick={() => void handleScanCorridor()}
                              className="h-9 w-full gap-1.5 text-xs sm:w-auto"
                            >
                              {scanningBundle ? (
                                <>
                                  <Loader2 className="size-3.5 animate-spin" />
                                  <span>Scanning Corridor...</span>
                                </>
                              ) : (
                                <>
                                  <Radar className="size-3.5 text-ochre" />
                                  <span>Scan Corridor for Pending Tickets</span>
                                </>
                              )}
                            </Button>
                          </div>

                          {bundleError && (
                            <Alert
                              variant="destructive"
                              className="border-clay-border bg-clay-soft text-clay-fg"
                            >
                              <AlertCircle className="size-4" />
                              <AlertTitle>Corridor scan failed</AlertTitle>
                              <AlertDescription className="text-clay-fg/90">
                                {bundleError}
                              </AlertDescription>
                            </Alert>
                          )}

                          {bundleResult && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between text-xs text-text-muted">
                                <span>
                                  Found{" "}
                                  <span className="font-mono font-semibold text-indigo">
                                    {bundleResult.bundle_count}
                                  </span>{" "}
                                  nearby pending{" "}
                                  {bundleResult.bundle_count === 1
                                    ? "ticket"
                                    : "tickets"}{" "}
                                  within{" "}
                                  <span className="font-mono font-medium">
                                    {bundleResult.radius_meters}m
                                  </span>
                                </span>
                              </div>

                              {bundleResult.bundle_tickets.length === 0 ? (
                                <p className="rounded-md border border-dashed border-border-strong bg-surface-alt/60 px-3 py-5 text-center text-xs text-text-muted">
                                  No other pending tickets found within{" "}
                                  {bundleResult.radius_meters}m. Try expanding
                                  the scan radius.
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {bundleResult.bundle_tickets.map((item) => (
                                    <li
                                      key={item.ticket.id}
                                      className="flex flex-col gap-2.5 rounded-md border border-border bg-surface-alt/65 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-mono text-xs font-bold text-indigo">
                                            {item.ticket.ticket_code}
                                          </span>
                                          <SeverityBadge
                                            severity={
                                              item.ticket.severity_level
                                            }
                                          />
                                          <Badge
                                            variant="outline"
                                            className="border-indigo-border bg-indigo-soft font-mono text-[10px] text-indigo"
                                          >
                                            {Math.round(item.distance_meters)}m
                                            away
                                          </Badge>
                                        </div>
                                        <p className="text-xs font-medium text-charcoal">
                                          <span className="font-mono text-[11px] text-indigo">
                                            {item.ticket.primary_class_code}
                                          </span>{" "}
                                          ({item.ticket.primary_class_name}) ·
                                          Score{" "}
                                          <span className="font-mono font-semibold">
                                            {item.ticket.priority_score.toFixed(
                                              1,
                                            )}
                                          </span>
                                        </p>
                                        <p className="truncate text-[11px] text-text-muted">
                                          {item.ticket.road_name ||
                                            `${item.ticket.latitude.toFixed(5)}, ${item.ticket.longitude.toFixed(5)}`}
                                        </p>
                                      </div>

                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          if (onSelectTicket) {
                                            onSelectTicket(item.ticket);
                                          } else {
                                            setDetailTicket(item.ticket);
                                          }
                                        }}
                                        className="h-8 shrink-0 gap-1 text-xs"
                                      >
                                        <Eye className="size-3.5" />
                                        <span>Inspect Ticket</span>
                                      </Button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </section>

                    {/* Section C — Danger Zone */}
                    <section className="space-y-3 rounded-md border border-clay-border bg-clay-soft/65 p-5">
                      <div className="flex items-center gap-2 text-clay-fg">
                        <ShieldAlert className="size-4 text-clay" />
                        <h3 className="font-heading text-sm font-semibold text-clay-fg">
                          Danger Zone
                        </h3>
                      </div>
                      <p className="text-xs leading-relaxed text-clay-fg/90">
                        Permanently delete ticket{" "}
                        <span className="font-mono font-semibold">
                          {activeTicket.ticket_code}
                        </span>{" "}
                        and its linked records from the database. This action
                        cannot be undone.
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteDialogOpen(true);
                        }}
                        className="gap-1.5"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete Ticket</span>
                      </Button>
                    </section>
                  </div>
                )}
              </div>

              {/* 4. Fixed Bottom Action Bar */}
              <footer className="shrink-0 border-t border-border bg-surface px-4 py-3 shadow-[0_-4px_16px_rgba(38,36,31,0.06)] sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (onViewOnMap) {
                          onViewOnMap(activeTicket);
                        } else {
                          onClose();
                        }
                      }}
                      className="h-9 gap-1.5 px-3 text-xs"
                    >
                      <MapPin className="size-3.5 text-ochre" />
                      <span>View on Map</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleViewTimeline}
                      className="h-9 gap-1.5 px-3 text-xs"
                    >
                      <History className="size-3.5 text-indigo" />
                      <span>View Timeline</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleJumpToUpdateStatus}
                    className="h-9 gap-1.5 px-4 text-xs"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    <span>Update Status</span>
                  </Button>
                </div>
              </footer>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Permanent Delete Confirmation Modal */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!deleting) setDeleteDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-indigo">
              Delete Ticket{" "}
              <span className="font-mono">{activeTicket?.ticket_code}</span>?
            </DialogTitle>
            <DialogDescription>
              This action is permanent and will remove ticket{" "}
              <span className="font-mono font-semibold text-charcoal">
                #{activeTicket?.id}
              </span>{" "}
              from the repair queue, GIS map, and analytics summary.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <Alert
              variant="destructive"
              className="border-clay-border bg-clay-soft text-clay-fg"
            >
              <AlertCircle className="size-4" />
              <AlertTitle>Delete failed</AlertTitle>
              <AlertDescription className="text-clay-fg/90">
                {deleteError}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="gap-1.5"
            >
              {deleting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="size-3.5" />
                  <span>Confirm Permanent Delete</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
