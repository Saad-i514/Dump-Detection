"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Layers,
  RotateCw,
  Wrench,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AnalyticsSummary } from "@/types/api";

export interface AnalyticsOverviewProps {
  summary: AnalyticsSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const DAMAGE_CLASS_LABELS: Record<string, string> = {
  D00: "D00 Longitudinal",
  D10: "D10 Transverse",
  D20: "D20 Alligator",
  D40: "D40 Pothole",
};

const CLASS_BAR_COLORS: Record<string, string> = {
  D00: "#5D6E96", // Lighter indigo/slate tint
  D10: "#22305A", // Deep Indigo
  D20: "#C08A2D", // Muted Ochre
  D40: "#A75B41", // Earthy Clay
};

const SEVERITY_ORDER: { key: string; label: string; color: string }[] = [
  { key: "Low", label: "Low", color: "#5D6E96" },
  { key: "Medium", label: "Medium", color: "#C08A2D" },
  { key: "High", label: "High", color: "#A75B41" },
  { key: "Critical", label: "Critical", color: "#8F4B33" },
];

const STATUS_ORDER: { key: string; label: string; color: string }[] = [
  { key: "PENDING", label: "Pending", color: "#C08A2D" },
  { key: "IN_PROGRESS", label: "In Progress", color: "#22305A" },
  { key: "NEEDS_REVIEW", label: "Needs Review", color: "#A75B41" },
  { key: "RESOLVED", label: "Resolved", color: "#4B745F" },
];

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#FCFAF6",
  borderColor: "#E3DACA",
  borderRadius: "12px",
  color: "#26241F",
  fontSize: "12px",
  fontFamily: "var(--font-sans)",
  boxShadow: "0 10px 24px -8px rgba(38, 36, 31, 0.12)",
};

function buildClassChartData(byClass?: Record<string, number>) {
  const source = byClass ?? {};
  const standardCodes = ["D00", "D10", "D20", "D40"];
  const extraCodes = Object.keys(source).filter(
    (code) => !standardCodes.includes(code),
  );
  const allCodes = [...standardCodes, ...extraCodes];

  return allCodes.map((code) => ({
    code,
    name: DAMAGE_CLASS_LABELS[code] ?? code,
    shortLabel: code,
    count: source[code] ?? 0,
  }));
}

function buildSeverityChartData(bySeverity?: Record<string, number>) {
  const source = bySeverity ?? {};
  return SEVERITY_ORDER.map(({ key, label, color }) => ({
    name: label,
    count: source[key] ?? source[key.toLowerCase()] ?? 0,
    color,
  }));
}

function buildStatusChartData(byStatus?: Record<string, number>) {
  const source = byStatus ?? {};
  return STATUS_ORDER.map(({ key, label, color }) => ({
    name: label,
    count: source[key] ?? 0,
    color,
  }));
}

export function AnalyticsSummaryCards({
  summary,
  loading,
  error,
  onRetry,
}: AnalyticsOverviewProps) {
  // 1. Loading State
  if (loading && !summary) {
    return (
      <section aria-label="Summary metrics loading">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="flex h-[72px] items-center gap-3 rounded-xl border border-border border-t-2 border-t-border bg-card px-3.5 shadow-card"
            >
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-10" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 2. Error State
  if (error && !summary) {
    return (
      <Alert
        variant="destructive"
        className="rounded-xl border-severity-high-border bg-severity-high-bg text-severity-high-fg"
      >
        <AlertCircle className="size-4" />
        <AlertTitle>Failed to load analytics summary</AlertTitle>
        <AlertDescription className="mt-1 flex flex-col gap-3 text-severity-high-fg sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="w-fit gap-1.5 rounded-full border-severity-high-border bg-card text-severity-high-fg hover:bg-severity-high-bg"
          >
            <RotateCw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  // 3. Empty Database State
  if (summary && summary.total_tickets === 0) {
    return (
      <Card className="rounded-2xl border border-dashed border-border-strong bg-card shadow-card">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground">
            <Database className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              No road damage tickets in the database yet
            </h2>
            <p className="mx-auto max-w-md text-xs text-muted-foreground">
              Submit a new photo via the{" "}
              <Link
                href="/citizen"
                className="font-medium text-indigo underline underline-offset-4 hover:text-ochre-fg"
              >
                Citizen Reporting Portal
              </Link>{" "}
              or click <span className="font-semibold text-foreground">Seed Demo Data</span>{" "}
              in the toolbar above to populate sample municipal tickets.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!summary) {
    return null;
  }

  const highSeverityTickets =
    (summary.by_severity?.High ?? summary.by_severity?.high ?? 0) +
    (summary.by_severity?.Critical ?? summary.by_severity?.critical ?? 0);
  const inProgressTickets =
    summary.in_progress_tickets ?? summary.by_status?.IN_PROGRESS ?? 0;
  const resolvedTickets =
    summary.repaired_tickets ?? summary.by_status?.RESOLVED ?? 0;

  const summaryCards = [
    {
      label: "Total Tickets",
      value: String(summary.total_tickets),
      subtext: "Recorded city-wide",
      Icon: Layers,
      topBorderClass: "border-t-indigo",
      iconClasses: "bg-indigo-soft text-indigo border-indigo-border",
      valueClasses: "text-indigo",
    },
    {
      label: "High Severity",
      value: String(highSeverityTickets),
      subtext: "High & critical defects",
      Icon: AlertTriangle,
      topBorderClass: "border-t-clay",
      iconClasses: "bg-clay-soft text-clay-fg border-clay-border",
      valueClasses: "text-clay-fg",
    },
    {
      label: "In Progress",
      value: String(inProgressTickets),
      subtext: "Active repair crews",
      Icon: Wrench,
      topBorderClass: "border-t-ochre",
      iconClasses: "bg-ochre-soft text-ochre-fg border-ochre-border",
      valueClasses: "text-indigo",
    },
    {
      label: "Resolved",
      value: String(resolvedTickets),
      subtext: "Verified completed",
      Icon: CheckCircle2,
      topBorderClass: "border-t-sage",
      iconClasses: "bg-sage-soft text-sage-fg border-sage-border",
      valueClasses: "text-sage-fg",
    },
  ];

  return (
    <section aria-label="Executive analytics overview" className="space-y-3">
      {/* Inline refresh error if stale summary is shown */}
      {error && (
        <Alert
          variant="destructive"
          className="rounded-xl border-severity-high-border bg-severity-high-bg text-severity-high-fg"
        >
          <AlertCircle className="size-4" />
          <AlertTitle>Unable to refresh analytics</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-severity-high-fg">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="gap-1.5 rounded-full border-severity-high-border bg-card text-severity-high-fg hover:bg-severity-high-bg"
            >
              <RotateCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* 4 Compact Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map(
          ({
            label,
            value,
            subtext,
            Icon,
            topBorderClass,
            iconClasses,
            valueClasses,
          }) => (
            <div
              key={label}
              title={subtext}
              className={cn(
                "flex min-h-[76px] items-center gap-3 rounded-md border border-border border-t-2 bg-surface px-3.5 py-2.5 shadow-card",
                topBorderClass,
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-sm border",
                  iconClasses,
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-[11px] font-medium text-text-muted">
                  {label}
                </p>
                <p
                  className={cn(
                    "font-heading text-2xl leading-none font-bold tracking-tight tabular-nums",
                    valueClasses,
                  )}
                >
                  {value}
                </p>
              </div>
            </div>
          ),
        )}
      </div>
    </section>
  );
}

export function AnalyticsDistributionCharts({
  summary,
  loading,
  defaultExpanded = false,
}: Pick<AnalyticsOverviewProps, "summary" | "loading"> & {
  defaultExpanded?: boolean;
}) {
  const [chartsExpanded, setChartsExpanded] = useState(defaultExpanded);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (loading && !summary) {
    return (
      <section aria-label="Distribution charts loading">
        <Skeleton className="h-10 w-full rounded-xl" />
      </section>
    );
  }

  if (!summary || summary.total_tickets === 0) {
    return null;
  }

  const classData = buildClassChartData(summary.by_class);
  const severityData = buildSeverityChartData(summary.by_severity);
  const statusData = buildStatusChartData(summary.by_status);

  return (
    <section aria-label="Defect distribution charts" className="h-full">
      <Card className="flex h-full flex-col gap-0 border-border bg-surface py-0 shadow-card">
        {/* Unified Card Header with Toggle */}
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-sm border border-ochre-border bg-ochre-soft text-ochre-fg">
              <BarChart3 className="size-4" />
            </span>
            <div>
              <CardTitle className="font-heading text-sm font-semibold tracking-tight text-indigo">
                Defect Distribution &amp; Performance Analytics
              </CardTitle>
              <p className="text-[11px] text-text-muted">
                Live breakdown by defect class, AI severity, and workflow stage.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setChartsExpanded((prev) => !prev)}
            className="h-7 gap-1.5 rounded-sm border-transparent px-2.5 text-xs font-medium text-text-muted hover:bg-surface-alt hover:text-indigo"
          >
            {chartsExpanded ? (
              <>
                <span>Hide Charts</span>
                <ChevronUp className="size-3.5" />
              </>
            ) : (
              <>
                <span>Show Charts</span>
                <ChevronDown className="size-3.5" />
              </>
            )}
          </Button>
        </CardHeader>

        {chartsExpanded && (
          <CardContent className="flex flex-1 flex-col gap-4 p-5">
            {/* Top Row: 2 Spacious Side-by-Side Charts */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Chart 1: Damage by Class */}
              <div className="rounded-md border border-border bg-paper/55 p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="font-heading text-xs font-semibold text-indigo">
                    Damage by Class
                  </h3>
                  <span className="text-[10px] text-text-muted">
                    D00 · D10 · D20 · D40
                  </span>
                </div>
                <div className="h-[195px] w-full min-w-0">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height={195}>
                      <BarChart
                        data={classData}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E3DACA"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="shortLabel"
                          tick={{
                            fontSize: 11,
                            fill: "#6B655A",
                            fontFamily: "var(--font-sans)",
                          }}
                          axisLine={{ stroke: "#E3DACA" }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{
                            fontSize: 11,
                            fill: "#6B655A",
                            fontFamily: "var(--font-sans)",
                          }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "#F1EBDF" }}
                          labelFormatter={(_, payload) => {
                            const item = payload?.[0]?.payload as
                              | { name?: string }
                              | undefined;
                            return item?.name ?? "";
                          }}
                          contentStyle={CHART_TOOLTIP_STYLE}
                        />
                        <Bar
                          dataKey="count"
                          name="Tickets"
                          fill="#22305A"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={42}
                        >
                          {classData.map((entry) => (
                            <Cell
                              key={entry.code}
                              fill={CLASS_BAR_COLORS[entry.code] ?? "#22305A"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Skeleton className="h-[195px] w-full rounded-sm" />
                  )}
                </div>
              </div>

              {/* Chart 2: Tickets by Severity */}
              <div className="rounded-md border border-border bg-paper/55 p-3.5">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="font-heading text-xs font-semibold text-indigo">
                    Tickets by Severity
                  </h3>
                  <span className="text-[10px] text-text-muted">
                    Low → Critical
                  </span>
                </div>
                <div className="h-[195px] w-full min-w-0">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height={195}>
                      <BarChart
                        data={severityData}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E3DACA"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          tick={{
                            fontSize: 11,
                            fill: "#6B655A",
                            fontFamily: "var(--font-sans)",
                          }}
                          axisLine={{ stroke: "#E3DACA" }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{
                            fontSize: 11,
                            fill: "#6B655A",
                            fontFamily: "var(--font-sans)",
                          }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "#F1EBDF" }}
                          contentStyle={CHART_TOOLTIP_STYLE}
                        />
                        <Bar
                          dataKey="count"
                          name="Tickets"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={42}
                        >
                          {severityData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Skeleton className="h-[195px] w-full rounded-sm" />
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Row: Full-Width Horizontal Bar Chart for Workflow Status (Zero Label Overlap) */}
            <div className="flex-1 rounded-md border border-border bg-paper/55 p-3.5">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="font-heading text-xs font-semibold text-indigo">
                  Tickets by Workflow Status
                </h3>
                <span className="text-[10px] text-text-muted">
                  Municipal repair stages
                </span>
              </div>
              <div className="h-[175px] w-full min-w-0">
                {mounted ? (
                  <ResponsiveContainer width="100%" height={175}>
                    <BarChart
                      data={statusData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E3DACA"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{
                          fontSize: 11,
                          fill: "#6B655A",
                          fontFamily: "var(--font-sans)",
                        }}
                        axisLine={{ stroke: "#E3DACA" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={92}
                        tick={{
                          fontSize: 11,
                          fill: "#26241F",
                          fontFamily: "var(--font-sans)",
                          fontWeight: 500,
                        }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "#F1EBDF" }}
                        contentStyle={CHART_TOOLTIP_STYLE}
                      />
                      <Bar
                        dataKey="count"
                        name="Tickets"
                        radius={[0, 6, 6, 0]}
                        barSize={22}
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Skeleton className="h-[175px] w-full rounded-sm" />
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>
    </section>
  );
}

export function AnalyticsOverview(props: AnalyticsOverviewProps) {
  return (
    <div className="space-y-5">
      <AnalyticsSummaryCards {...props} />
      <AnalyticsDistributionCharts
        summary={props.summary}
        loading={props.loading}
      />
    </div>
  );
}
