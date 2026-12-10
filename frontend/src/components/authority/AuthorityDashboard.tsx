"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Columns2,
  Database,
  FilterX,
  Gauge,
  Loader2,
  Map as MapIcon,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  User,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  AnalyticsDistributionCharts,
  AnalyticsSummaryCards,
} from "@/components/authority/AnalyticsOverview";
import { CreateOfficialDialog } from "@/components/authority/CreateOfficialDialog";
import { TicketDetailDrawer } from "@/components/authority/TicketDetailDrawer";
import {
  DEFAULT_TICKET_FILTERS,
  TicketQueueTable,
  type TicketQueueFilters,
} from "@/components/authority/TicketQueueTable";
import {
  formatRoleLabel,
  ProfileAvatar,
} from "@/components/profile/ProfileAvatar";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError,
  getAnalyticsSummary,
  listTickets,
  seedDemoData,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import type {
  AnalyticsSummary,
  DamageTicketResponse,
  TicketListParams,
  TicketListResponse,
} from "@/types/api";

const CityDefectMap = dynamic(
  () =>
    import("@/components/authority/CityDefectMap").then(
      (mod) => mod.CityDefectMap,
    ),
  {
    ssr: false,
    loading: () => (
      <Skeleton className="h-[360px] w-full rounded-2xl lg:h-[calc(100vh-220px)] lg:min-h-[480px]" />
    ),
  },
);

type WorkspaceViewMode = "split" | "map" | "table";

type SeedNotice =
  | { type: "success"; message: string }
  | { type: "error"; message: string };

const PAGE_SIZE = 10;

function formatSeedMessage(response: Record<string, unknown>): string {
  if (
    typeof response.message === "string" &&
    response.message.trim().length > 0
  ) {
    return response.message;
  }
  if (
    typeof response.detail === "string" &&
    response.detail.trim().length > 0
  ) {
    return response.detail;
  }
  return `Demo seed completed (${JSON.stringify(response)}).`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error) return err.message;
  return fallback;
}

export default function AuthorityDashboardPage() {
  const { session } = useAuth();
  const isOfficial = session?.role?.toUpperCase() === "OFFICIAL";

  // Add Official modal & mobile sidebar state
  const [addOfficialOpen, setAddOfficialOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Analytics state
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // Seed notice state
  const [seeding, setSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<SeedNotice | null>(null);

  // Map tickets state (top 100 by priority)
  const [mapTickets, setMapTickets] = useState<DamageTicketResponse[]>([]);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  // Paginated table queue state
  const [filters, setFilters] = useState<TicketQueueFilters>(
    DEFAULT_TICKET_FILTERS,
  );
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [tableData, setTableData] = useState<TicketListResponse | null>(null);
  const [tableLoading, setTableLoading] = useState(true);
  const [tableError, setTableError] = useState<string | null>(null);

  // Workspace view mode + selected ticket
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("split");
  const [selectedTicket, setSelectedTicket] =
    useState<DamageTicketResponse | null>(null);
  const [focusedMapTicketId, setFocusedMapTicketId] = useState<number | null>(
    null,
  );
  const workspaceRef = useRef<HTMLElement | null>(null);

  // Track component mount status to prevent state updates after rapid route switches
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Debounce search text
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const data = await getAnalyticsSummary();
      if (!isMountedRef.current) return;
      setSummary(data);
    } catch (err) {
      if (!isMountedRef.current) return;
      setAnalyticsError(
        getErrorMessage(err, "Failed to fetch analytics summary."),
      );
    } finally {
      if (isMountedRef.current) {
        setAnalyticsLoading(false);
      }
    }
  }, []);

  const fetchMapTickets = useCallback(async () => {
    setMapLoading(true);
    setMapError(null);
    try {
      const data = await listTickets({
        size: 100,
        sort_by: "priority_score",
        sort_order: "desc",
      });
      if (!isMountedRef.current) return;
      setMapTickets(data.items);
    } catch (err) {
      if (!isMountedRef.current) return;
      setMapError(getErrorMessage(err, "Failed to load GIS map tickets."));
    } finally {
      if (isMountedRef.current) {
        setMapLoading(false);
      }
    }
  }, []);

  const fetchTableTickets = useCallback(async () => {
    setTableLoading(true);
    setTableError(null);

    const params: TicketListParams = {
      search: debouncedSearch.trim() || null,
      status: filters.status === "ALL" ? null : filters.status,
      severity_level:
        filters.severity_level === "ALL" ? null : filters.severity_level,
      class_code: filters.class_code === "ALL" ? null : filters.class_code,
      sort_by: filters.sort_by,
      sort_order: filters.sort_order,
      page,
      size: PAGE_SIZE,
    };

    try {
      const data = await listTickets(params);
      if (!isMountedRef.current) return;
      setTableData(data);
    } catch (err) {
      if (!isMountedRef.current) return;
      setTableError(
        getErrorMessage(err, "Failed to load prioritized repair queue."),
      );
    } finally {
      if (isMountedRef.current) {
        setTableLoading(false);
      }
    }
  }, [
    debouncedSearch,
    filters.status,
    filters.severity_level,
    filters.class_code,
    filters.sort_by,
    filters.sort_order,
    page,
  ]);

  useEffect(() => {
    void fetchAnalytics();
    void fetchMapTickets();
  }, [fetchAnalytics, fetchMapTickets]);

  useEffect(() => {
    void fetchTableTickets();
  }, [fetchTableTickets]);

  async function handleRefreshAll() {
    await Promise.all([
      fetchAnalytics(),
      fetchMapTickets(),
      fetchTableTickets(),
    ]);
  }

  async function handleSeedDemoData() {
    setSeeding(true);
    setSeedNotice(null);

    try {
      const response = await seedDemoData(false);
      setSeedNotice({
        type: "success",
        message: formatSeedMessage(response),
      });
      await handleRefreshAll();
    } catch (err) {
      setSeedNotice({
        type: "error",
        message: getErrorMessage(err, "Failed to seed demo data."),
      });
    } finally {
      setSeeding(false);
    }
  }

  function handleFiltersChange(nextFilters: TicketQueueFilters) {
    setFilters(nextFilters);
    setPage(1);
  }

  const isRefreshing = analyticsLoading || mapLoading || tableLoading;

  // Derived operational metrics from live analytics summary
  const totalTicketsCount = summary?.total_tickets ?? 0;
  const resolvedCount =
    summary?.repaired_tickets ?? summary?.by_status?.RESOLVED ?? 0;
  const needsReviewCount = summary?.by_status?.NEEDS_REVIEW ?? 0;
  const pendingCount = summary?.by_status?.PENDING ?? 0;
  const inProgressCount =
    summary?.in_progress_tickets ?? summary?.by_status?.IN_PROGRESS ?? 0;
  const activeBacklogCount = pendingCount + inProgressCount + needsReviewCount;
  const resolutionRate =
    totalTicketsCount > 0
      ? Math.round((resolvedCount / totalTicketsCount) * 100)
      : 0;

  const topDamageClassEntry = summary?.by_class
    ? Object.entries(summary.by_class).sort((a, b) => b[1] - a[1])[0]
    : undefined;

  const sidebarNavItems: {
    id: WorkspaceViewMode;
    label: string;
    Icon: typeof Columns2;
  }[] = [
    { id: "split", label: "Overview (Split)", Icon: Columns2 },
    { id: "map", label: "Defect Map", Icon: MapIcon },
    { id: "table", label: "Priority Queue", Icon: Table2 },
  ];

  function renderSidebarContent() {
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="space-y-6 p-4">
          {/* Sidebar Brand / Role Header */}
          <div className="flex items-center justify-between gap-2 border-b border-on-dark/12 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-on-dark/20 bg-ochre text-on-dark shadow-xs">
                <ShieldCheck className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="font-heading truncate text-sm font-semibold text-on-dark">
                  Command Center
                </p>
                <p className="truncate text-[11px] text-on-dark/65">
                  Municipal GIS Ops
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close authority sidebar"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-on-dark/75 hover:bg-on-dark/10 hover:text-on-dark lg:hidden"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Workspace Navigation */}
          <div className="space-y-1.5">
            <p className="px-2.5 text-[10px] font-semibold tracking-wider text-on-dark/55 uppercase">
              Workspace
            </p>
            <nav aria-label="Authority workspace navigation" className="space-y-1">
              {sidebarNavItems.map(({ id, label, Icon }) => {
                const isActive = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setViewMode(id);
                      setSidebarOpen(false);
                    }}
                    className={cn(
                      "relative flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-left text-xs font-medium transition-colors duration-180",
                      isActive
                        ? "bg-indigo-active text-ochre-on-dark"
                        : "text-on-dark/80 hover:bg-on-dark/10 hover:text-on-dark",
                    )}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-ochre"
                      />
                    )}
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        isActive ? "text-ochre-on-dark" : "text-on-dark/60",
                      )}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quick Operations */}
          <div className="space-y-1.5">
            <p className="px-2.5 text-[10px] font-semibold tracking-wider text-on-dark/55 uppercase">
              Operations
            </p>
            <div className="space-y-1">
              <button
                type="button"
                disabled={isRefreshing || seeding}
                onClick={() => void handleRefreshAll()}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-left text-xs font-medium text-on-dark/80 transition-colors hover:bg-on-dark/10 hover:text-on-dark disabled:opacity-45"
              >
                <RefreshCw
                  className={cn(
                    "size-4 shrink-0 text-on-dark/65",
                    isRefreshing && "animate-spin",
                  )}
                />
                <span>Refresh Data</span>
              </button>

              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedDemoData()}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-left text-xs font-medium text-on-dark/80 transition-colors hover:bg-on-dark/10 hover:text-on-dark disabled:opacity-45"
              >
                {seeding ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-ochre-on-dark" />
                ) : (
                  <Database className="size-4 shrink-0 text-on-dark/65" />
                )}
                <span>{seeding ? "Seeding..." : "Seed Demo Data"}</span>
              </button>

              {isOfficial && (
                <button
                  type="button"
                  onClick={() => {
                    setAddOfficialOpen(true);
                    setSidebarOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-left text-xs font-medium text-on-dark/80 transition-colors hover:bg-on-dark/10 hover:text-on-dark"
                >
                  <UserPlus className="size-4 shrink-0 text-ochre-on-dark" />
                  <span>Add Official</span>
                </button>
              )}
            </div>
          </div>

          {/* Portal Links */}
          <div className="space-y-1.5">
            <p className="px-2.5 text-[10px] font-semibold tracking-wider text-on-dark/55 uppercase">
              Portals
            </p>
            <div className="space-y-1">
              <Link
                href="/citizen"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-medium text-on-dark/80 transition-colors hover:bg-on-dark/10 hover:text-on-dark"
              >
                <Users className="size-4 shrink-0 text-on-dark/60" />
                <span>Citizen Portal</span>
              </Link>
              <Link
                href="/profile"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-medium text-on-dark/80 transition-colors hover:bg-on-dark/10 hover:text-on-dark"
              >
                <User className="size-4 shrink-0 text-on-dark/60" />
                <span>My Profile</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Sidebar Footer Summary */}
        <div className="border-t border-on-dark/12 p-4">
          <div className="rounded-sm border border-on-dark/15 bg-indigo-hover/70 px-3 py-2.5">
            <p className="text-[10px] font-semibold tracking-wider text-on-dark/60 uppercase">
              Active Backlog
            </p>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-heading text-xl font-bold text-ochre-on-dark tabular-nums">
                {activeBacklogCount}
              </span>
              <span className="font-mono text-[11px] text-on-dark/70">
                {resolutionRate}% resolved
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] bg-paper">
      {/* 1. Permanent Vertical Left Sidebar (Desktop lg+) */}
      <aside
        aria-label="Authority sidebar"
        className="hidden w-60 shrink-0 border-r border-on-dark/12 bg-indigo text-on-dark lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-3.5rem)] lg:overflow-y-auto"
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer (< lg) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-charcoal/40 backdrop-blur-xs"
          />
          <aside
            aria-label="Mobile authority sidebar"
            className="relative z-10 flex h-full w-64 max-w-[82vw] flex-col bg-indigo text-on-dark shadow-overlay"
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Right Main Column: Compact Top Header + Workspace + Bottom Analytics */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 2. Compact Top Header: Search, Notifications, Authority Profile */}
        <div className="sticky top-14 z-30 border-b border-border bg-surface/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open authority navigation"
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-sm border border-border bg-surface text-indigo hover:bg-surface-alt lg:hidden"
              >
                <Menu className="size-4" />
              </button>

              <div className="relative w-full max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-text-muted" />
                <Input
                  type="text"
                  value={filters.search}
                  onChange={(e) =>
                    handleFiltersChange({ ...filters, search: e.target.value })
                  }
                  placeholder="Quick search ticket code, road, or reporter..."
                  aria-label="Quick search authority tickets"
                  className="h-9 rounded-sm border-border bg-paper pl-8.5 pr-3 text-xs placeholder:text-text-muted focus-visible:bg-surface"
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Live Attention / Needs Review Notification Trigger */}
              <button
                type="button"
                onClick={() =>
                  handleFiltersChange({
                    ...filters,
                    status:
                      filters.status === "NEEDS_REVIEW"
                        ? "ALL"
                        : "NEEDS_REVIEW",
                  })
                }
                title={
                  needsReviewCount > 0
                    ? `${needsReviewCount} ticket(s) awaiting repair review — click to filter`
                    : "No tickets awaiting repair review"
                }
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 text-xs font-medium transition-colors",
                  filters.status === "NEEDS_REVIEW"
                    ? "border-ochre-border bg-ochre-soft text-ochre-fg"
                    : "border-border bg-surface text-indigo hover:bg-surface-alt",
                )}
              >
                <Bell className="size-3.5 text-ochre" />
                <span className="hidden sm:inline">Review</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 min-w-5 justify-center rounded-full px-1.5 font-mono text-[10px]",
                    needsReviewCount > 0
                      ? "border-clay-border bg-clay-soft text-clay-fg"
                      : "border-border bg-surface-alt text-text-muted",
                  )}
                >
                  {needsReviewCount}
                </Badge>
              </button>

              {/* Authority Profile Chip */}
              {session && (
                <Link
                  href="/profile"
                  className="flex items-center gap-2 rounded-sm border border-border bg-surface px-2 py-1 text-xs transition-colors hover:border-border-strong hover:bg-surface-alt"
                >
                  <ProfileAvatar
                    name={session.name}
                    email={session.email}
                    role={session.role}
                    size="sm"
                    className="size-7 text-[11px]"
                  />
                  <div className="hidden min-w-0 leading-tight md:block">
                    <p className="max-w-[120px] truncate font-semibold text-indigo">
                      {session.name}
                    </p>
                    <p className="text-[10px] text-text-muted">
                      {formatRoleLabel(session.role)}
                    </p>
                  </div>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Main Scrollable Content */}
        <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:py-6">
          {/* Page Heading + Inline Actions */}
          <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 space-y-1">
              <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight text-indigo sm:text-3xl">
                Authority Control Center
              </h1>
              <p className="text-xs leading-relaxed text-text-muted sm:text-sm">
                Municipal Road Maintenance &amp; GIS Prioritization Operations
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleRefreshAll()}
                disabled={isRefreshing || seeding}
                className="h-9 gap-1.5 px-3 text-xs"
              >
                <RefreshCw
                  className={cn("size-3.5", isRefreshing && "animate-spin")}
                />
                <span>Refresh</span>
              </Button>

              {isOfficial && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddOfficialOpen(true)}
                  className="h-9 gap-1.5 px-3.5 text-xs"
                >
                  <UserPlus className="size-3.5" />
                  <span>Add Official</span>
                </Button>
              )}
            </div>
          </header>

          {/* Dismissible Seed Status / Error Alert */}
          {seedNotice && (
            <Alert
              variant={seedNotice.type === "error" ? "destructive" : "default"}
              className={cn(
                "rounded-md border shadow-xs",
                seedNotice.type === "error"
                  ? "border-clay-border bg-clay-soft text-clay-fg"
                  : "border-sage-border bg-sage-soft text-sage-fg",
              )}
            >
              {seedNotice.type === "error" ? (
                <AlertCircle className="size-4 text-clay" />
              ) : (
                <CheckCircle2 className="size-4 text-sage" />
              )}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <AlertTitle>
                    {seedNotice.type === "error"
                      ? "Demo Seed Failed"
                      : "Demo Seed Status"}
                  </AlertTitle>
                  <AlertDescription
                    className={
                      seedNotice.type === "error"
                        ? "text-clay-fg/90"
                        : "text-sage-fg/90"
                    }
                  >
                    {seedNotice.message}
                  </AlertDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSeedNotice(null)}
                  aria-label="Dismiss notice"
                  className="shrink-0 rounded-sm border-transparent"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </Alert>
          )}

          {/* 3. Four Statistics Cards Beneath the Page Heading */}
          <AnalyticsSummaryCards
            summary={summary}
            loading={analyticsLoading}
            error={analyticsError}
            onRetry={() => void fetchAnalytics()}
          />

          {/* 4. Main Workspace: Large Map on Left + Prioritized Tickets on Right */}
          <section
            ref={workspaceRef}
            aria-label="Operations workspace"
            className="space-y-4"
          >
            {mapError && viewMode !== "table" && (
              <Alert
                variant="destructive"
                className="rounded-md border-clay-border bg-clay-soft text-clay-fg"
              >
                <AlertCircle className="size-4" />
                <AlertTitle>Unable to load GIS defect markers</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-clay-fg/90">
                  <span>{mapError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void fetchMapTickets()}
                    className="rounded-sm border-clay-border bg-surface text-clay-fg hover:bg-clay-soft"
                  >
                    Retry Map
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Large Interactive Road Damage Map (Left) */}
              {viewMode !== "table" && (
                <div
                  className={cn(
                    "h-[380px] sm:h-[440px] lg:h-[540px]",
                    viewMode === "split" ? "lg:col-span-7" : "lg:col-span-12",
                  )}
                >
                  {mapLoading && mapTickets.length === 0 ? (
                    <Skeleton className="h-full w-full rounded-md" />
                  ) : (
                    <CityDefectMap
                      tickets={mapTickets}
                      selectedTicketId={
                        selectedTicket?.id ?? focusedMapTicketId
                      }
                      onSelectTicket={(ticket) => {
                        setFocusedMapTicketId(ticket.id);
                        setSelectedTicket(ticket);
                      }}
                    />
                  )}
                </div>
              )}

              {/* Prioritized / Recent Tickets Panel (Right) */}
              {viewMode !== "map" && (
                <div
                  className={cn(
                    viewMode === "split"
                      ? "h-[480px] lg:col-span-5 lg:h-[540px]"
                      : "lg:col-span-12",
                  )}
                >
                  <TicketQueueTable
                    tickets={tableData?.items ?? []}
                    total={tableData?.total ?? 0}
                    page={tableData?.page ?? page}
                    size={tableData?.size ?? PAGE_SIZE}
                    totalPages={tableData?.total_pages ?? 1}
                    loading={tableLoading}
                    error={tableError}
                    filters={filters}
                    selectedTicketId={selectedTicket?.id ?? null}
                    compact={viewMode === "split"}
                    onFiltersChange={handleFiltersChange}
                    onPageChange={(nextPage) => setPage(nextPage)}
                    onSelectTicket={(ticket) => setSelectedTicket(ticket)}
                    onRetry={() => void fetchTableTickets()}
                  />
                </div>
              )}
            </div>
          </section>

          {/* 5. Bottom Section: Performance Analytics + Operational Metrics + Quick Actions */}
          <section
            aria-label="Analytics, operational metrics, and quick actions"
            className="grid items-stretch gap-5 xl:grid-cols-12"
          >
            {/* Performance Analytics & Report Distribution */}
            <div className="xl:col-span-8">
              <AnalyticsDistributionCharts
                summary={summary}
                loading={analyticsLoading}
                defaultExpanded
              />
            </div>

            {/* Key Operational Metrics & Quick Actions */}
            <div className="flex flex-col gap-5 xl:col-span-4">
              {/* Key Operational Metrics Card */}
              <Card className="gap-0 border-border bg-surface py-0 shadow-card">
                <CardHeader className="border-b border-border px-5 py-3.5">
                  <CardTitle className="flex items-center gap-2 font-heading text-sm font-semibold text-indigo">
                    <Gauge className="size-4 text-ochre" />
                    <span>Key Operational Metrics</span>
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    Live throughput computed from municipal ticket records.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 p-5">
                  {/* Resolution Rate Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-charcoal">
                        Resolution Rate
                      </span>
                      <span className="font-mono font-semibold text-sage-fg">
                        {resolutionRate}% ({resolvedCount}/{totalTicketsCount})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-alt">
                      <div
                        className="h-full rounded-full bg-sage transition-all duration-300"
                        style={{ width: `${resolutionRate}%` }}
                      />
                    </div>
                  </div>

                  {/* Operational Breakdown Grid */}
                  <dl className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-sm border border-border bg-surface-alt/70 p-3">
                      <dt className="text-[11px] text-text-muted">
                        Active Backlog
                      </dt>
                      <dd className="mt-1 font-heading text-xl font-bold text-indigo tabular-nums">
                        {activeBacklogCount}
                      </dd>
                    </div>

                    <div className="rounded-sm border border-border bg-surface-alt/70 p-3">
                      <dt className="text-[11px] text-text-muted">
                        Needs Review
                      </dt>
                      <dd className="mt-1 font-heading text-xl font-bold text-clay-fg tabular-nums">
                        {needsReviewCount}
                      </dd>
                    </div>

                    <div className="col-span-2 flex items-center justify-between rounded-sm border border-border bg-surface-alt/70 px-3 py-2.5">
                      <dt className="text-[11px] text-text-muted">
                        Top Reported Defect Class
                      </dt>
                      <dd className="font-mono text-xs font-semibold text-indigo">
                        {topDamageClassEntry
                          ? `${topDamageClassEntry[0]} (${topDamageClassEntry[1]})`
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>

              {/* Quick Actions for Report Management */}
              <Card className="flex flex-1 flex-col gap-0 border-border bg-surface py-0 shadow-card">
                <CardHeader className="border-b border-border px-5 py-3.5">
                  <CardTitle className="flex items-center gap-2 font-heading text-sm font-semibold text-indigo">
                    <Zap className="size-4 text-ochre" />
                    <span>Quick Report Actions</span>
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    One-click filters and management shortcuts.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid flex-1 grid-cols-1 content-start gap-2.5 p-5 sm:grid-cols-2 xl:grid-cols-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleFiltersChange({
                        ...DEFAULT_TICKET_FILTERS,
                        severity_level: "Critical",
                      });
                      if (viewMode === "map") setViewMode("split");
                    }}
                    className="h-9 justify-start gap-2 text-xs"
                  >
                    <AlertTriangle className="size-3.5 text-clay" />
                    <span>Triage Critical Defects</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleFiltersChange({
                        ...DEFAULT_TICKET_FILTERS,
                        status: "NEEDS_REVIEW",
                      });
                      if (viewMode === "map") setViewMode("split");
                    }}
                    className="h-9 justify-start gap-2 text-xs"
                  >
                    <ShieldCheck className="size-3.5 text-ochre" />
                    <span>Review Proof-of-Repair Queue</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleFiltersChange(DEFAULT_TICKET_FILTERS)}
                    className="h-9 justify-start gap-2 text-xs"
                  >
                    <FilterX className="size-3.5 text-text-muted" />
                    <span>Reset Queue Filters</span>
                  </Button>

                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={seeding}
                    onClick={() => void handleSeedDemoData()}
                    className="h-9 justify-start gap-2 text-xs"
                  >
                    {seeding ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Database className="size-3.5" />
                    )}
                    <span>{seeding ? "Seeding Demo Data..." : "Seed Demo Data"}</span>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </section>
        </div>
      </div>

      {/* Slide-Over Ticket Detail & Operational Update Drawer */}
      <TicketDetailDrawer
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        onSelectTicket={(nextTicket) => {
          setFocusedMapTicketId(nextTicket.id);
          setSelectedTicket(nextTicket);
        }}
        onViewOnMap={(target) => {
          setFocusedMapTicketId(target.id);
          if (viewMode === "table") {
            setViewMode("split");
          }
          setSelectedTicket(null);
          workspaceRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }}
        onTicketUpdated={(updated) => {
          setFocusedMapTicketId(updated.id);
          setSelectedTicket(updated);
          void handleRefreshAll();
        }}
        onTicketDeleted={() => {
          setFocusedMapTicketId(null);
          setSelectedTicket(null);
          void handleRefreshAll();
        }}
      />

      {isOfficial && (
        <CreateOfficialDialog
          open={addOfficialOpen}
          onOpenChange={setAddOfficialOpen}
        />
      )}
    </div>
  );
}
