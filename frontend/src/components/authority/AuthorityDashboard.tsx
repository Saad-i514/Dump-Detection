"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  CheckCircle2,
  Columns2,
  Database,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Table2,
  UserPlus,
  X,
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
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

  // Add Official modal state
  const [addOfficialOpen, setAddOfficialOpen] = useState(false);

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

  return (
    <div className="min-h-full bg-background">
      {/* Shared Deep Navy Header Band */}
      <PageHeader
        title="Authority Control Center"
        subtitle="Municipal Road Maintenance & GIS Prioritization Operations"
        actions={
          <>
            {/* Workspace Layout Pill Switcher */}
            <div
              role="group"
              aria-label="Workspace layout mode"
              className="inline-flex h-9 items-center rounded-full border border-white/15 bg-white/10 p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={cn(
                  "flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-[color,background-color,box-shadow,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy active:scale-[0.96] motion-reduce:active:scale-100 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-110 motion-reduce:hover:[&_svg]:scale-100",
                  viewMode === "split"
                    ? "bg-teal text-white shadow-button-hover ring-1 ring-white/25 hover:bg-teal-hover"
                    : "nav-link-slide text-slate-200 hover:bg-white/15 hover:text-white",
                )}
              >
                <Columns2 className="size-3.5" />
                <span>Split View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={cn(
                  "flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-[color,background-color,box-shadow,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy active:scale-[0.96] motion-reduce:active:scale-100 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-110 motion-reduce:hover:[&_svg]:scale-100",
                  viewMode === "map"
                    ? "bg-teal text-white shadow-button-hover ring-1 ring-white/25 hover:bg-teal-hover"
                    : "nav-link-slide text-slate-200 hover:bg-white/15 hover:text-white",
                )}
              >
                <MapIcon className="size-3.5" />
                <span>Map Only</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={cn(
                  "flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-[color,background-color,box-shadow,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy active:scale-[0.96] motion-reduce:active:scale-100 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-110 motion-reduce:hover:[&_svg]:scale-100",
                  viewMode === "table"
                    ? "bg-teal text-white shadow-button-hover ring-1 ring-white/25 hover:bg-teal-hover"
                    : "nav-link-slide text-slate-200 hover:bg-white/15 hover:text-white",
                )}
              >
                <Table2 className="size-3.5" />
                <span>Table Only</span>
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => void handleRefreshAll()}
              disabled={isRefreshing || seeding}
              className="h-9 gap-1.5 rounded-full border-white/20 bg-white/10 px-3.5 text-xs font-medium text-white shadow-xs hover:border-teal hover:bg-teal hover:text-white"
            >
              <RefreshCw
                className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </Button>

            <Button
              type="button"
              variant="default"
              size="default"
              onClick={() => void handleSeedDemoData()}
              disabled={seeding}
              className="h-9 gap-1.5 rounded-full border border-white/25 bg-navy-hover px-4 text-xs font-medium text-white shadow-xs hover:border-teal hover:bg-teal hover:text-white"
            >
              {seeding ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Seeding...</span>
                </>
              ) : (
                <>
                  <Database className="size-3.5" />
                  <span>Seed Demo Data</span>
                </>
              )}
            </Button>

            {isOfficial && (
              <Button
                type="button"
                variant="default"
                size="default"
                onClick={() => setAddOfficialOpen(true)}
                className="h-9 gap-1.5 rounded-full border border-teal/40 bg-teal px-4 text-xs font-medium text-white shadow-xs hover:bg-teal-hover"
              >
                <UserPlus className="size-3.5" />
                <span>Add Official</span>
              </Button>
            )}
          </>
        }
      />

      <div className="mx-auto max-w-[1440px] space-y-3.5 px-4 py-4 sm:space-y-4 sm:px-5">

      {/* Dismissible Seed Status / Error Alert */}
      {seedNotice && (
        <Alert
          variant={seedNotice.type === "error" ? "destructive" : "default"}
          className={cn(
            "rounded-xl border shadow-xs",
            seedNotice.type === "error"
              ? "border-severity-high-border bg-severity-high-bg text-severity-high-fg"
              : "border-teal-border bg-teal-soft text-navy",
          )}
        >
          {seedNotice.type === "error" ? (
            <AlertCircle className="size-4 text-severity-high" />
          ) : (
            <CheckCircle2 className="size-4 text-teal" />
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
                    ? "text-severity-high-fg"
                    : "text-muted-foreground"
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
              className="shrink-0 rounded-full"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </Alert>
      )}

      {/* 4 Compact Summary KPI Cards */}
      <AnalyticsSummaryCards
        summary={summary}
        loading={analyticsLoading}
        error={analyticsError}
        onRetry={() => void fetchAnalytics()}
      />

      {/* Map-Centric Operations Workspace */}
      <section aria-label="Operations workspace" className="space-y-4">
        {/* Map Error Banner (if map fetch fails) */}
        {mapError && viewMode !== "table" && (
          <Alert
            variant="destructive"
            className="rounded-xl border-severity-high-border bg-severity-high-bg text-severity-high-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Unable to load GIS defect markers</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-severity-high-fg">
              <span>{mapError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchMapTickets()}
                className="rounded-full border-severity-high-border bg-card text-severity-high-fg hover:bg-severity-high-bg"
              >
                Retry Map
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Single-Screen Split (60/40) / Map Only / Table Only Workspace */}
        <div
          className={cn(
            "grid gap-4",
            viewMode === "split"
              ? "grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
              : "grid-cols-1",
          )}
        >
          {/* GIS Map Panel (60% in Split View, 100% in Map Only, 360px tall on mobile) */}
          {viewMode !== "table" && (
            <div className="h-[360px] lg:h-[calc(100vh-220px)] lg:min-h-[480px]">
              {mapLoading && mapTickets.length === 0 ? (
                <Skeleton className="h-full w-full rounded-2xl" />
              ) : (
                <CityDefectMap
                  tickets={mapTickets}
                  selectedTicketId={selectedTicket?.id ?? null}
                  onSelectTicket={(ticket) => setSelectedTicket(ticket)}
                />
              )}
            </div>
          )}

          {/* Prioritized Repair Queue Panel (40% scrollable panel in Split View, full table in Table Only) */}
          {viewMode !== "map" && (
            <div
              className={cn(
                viewMode === "split" &&
                  "min-h-[420px] lg:h-[calc(100vh-220px)] lg:min-h-[480px]",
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

      {/* Secondary Distribution Charts Below Workspace */}
      <AnalyticsDistributionCharts
        summary={summary}
        loading={analyticsLoading}
      />

      {/* Slide-Over Ticket Detail & Operational Update Drawer */}
      <TicketDetailDrawer
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        onSelectTicket={(nextTicket) => setSelectedTicket(nextTicket)}
        onTicketUpdated={(updated) => {
          setSelectedTicket(updated);
          void handleRefreshAll();
        }}
        onTicketDeleted={() => {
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
    </div>
  );
}
