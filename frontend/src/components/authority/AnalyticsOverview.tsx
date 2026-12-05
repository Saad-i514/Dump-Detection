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

const SEVERITY_ORDER: { key: string; label: string; color: string }[] = [
  { key: "Low", label: "Low", color: "#E6CA19" },
  { key: "Medium", label: "Medium", color: "#F59E0B" },
  { key: "High", label: "High", color: "#EA4318" },
  { key: "Critical", label: "Critical", color: "#991B1B" },
];

const STATUS_ORDER: { key: string; label: string; color: string }[] = [
  { key: "PENDING", label: "Pending", color: "#E6CA19" },
  { key: "IN_PROGRESS", label: "In Progress", color: "#F59E0B" },
  { key: "NEEDS_REVIEW", label: "Needs Review", color: "#EA4318" },
  { key: "RESOLVED", label: "Resolved", color: "#0F766E" },
];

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
                className="font-medium text-teal underline underline-offset-4 hover:text-teal-hover"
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
      topBorderClass: "border-t-[#64748B]",
      iconClasses: "bg-slate-100 text-slate-700 border-slate-200",
      valueClasses: "text-navy",
    },
    {
      label: "High Severity",
      value: String(highSeverityTickets),
      subtext: "High & critical defects",
      Icon: AlertTriangle,
      topBorderClass: "border-t-severity-critical",
      iconClasses:
        "bg-severity-critical-bg text-severity-critical-fg border-severity-critical-border",
      valueClasses: "text-severity-critical-fg",
    },
    {
      label: "In Progress",
      value: String(inProgressTickets),
      subtext: "Active repair crews",
      Icon: Wrench,
      topBorderClass: "border-t-severity-medium",
      iconClasses:
        "bg-severity-medium-bg text-severity-medium-fg border-severity-medium-border",
      valueClasses: "text-navy",
    },
    {
      label: "Resolved",
      value: String(resolvedTickets),
      subtext: "Verified completed",
      Icon: CheckCircle2,
      topBorderClass: "border-t-teal",
      iconClasses: "bg-teal-soft text-teal border-teal-border",
      valueClasses: "text-teal",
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
                "flex min-h-[72px] items-center gap-3 rounded-xl border border-border border-t-2 bg-card px-3.5 py-2.5 shadow-card transition-shadow hover:border-x-border-strong hover:border-b-border-strong hover:shadow-card-hover",
                topBorderClass,
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                  iconClasses,
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-[11px] font-medium text-muted-foreground">
                  {label}
                </p>
                <p
                  className={cn(
                    "font-mono text-2xl leading-none font-bold tracking-tight tabular-nums",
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
}: Pick<AnalyticsOverviewProps, "summary" | "loading">) {
  const [chartsExpanded, setChartsExpanded] = useState(false);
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
    <section aria-label="Defect distribution charts" className="space-y-3">
      {/* Slim Toggle Bar */}
      <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2 shadow-card">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md border border-border bg-teal-soft text-teal">
            <BarChart3 className="size-3.5" />
          </span>
          <h2 className="text-xs font-semibold tracking-tight text-navy">
            Defect Distribution Charts
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setChartsExpanded((prev) => !prev)}
          className="h-7 gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground hover:bg-surface-subtle hover:text-navy"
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
      </div>

      {chartsExpanded && (
        <div className="grid gap-3 lg:grid-cols-3">
          {/* Chart 1: Damage by Class */}
          <Card
            size="sm"
            className="gap-2 rounded-xl border border-border bg-card py-3 shadow-card ring-0"
          >
            <CardHeader
              title="D00 Longitudinal · D10 Transverse · D20 Alligator · D40 Pothole"
              className="px-3.5 pb-0"
            >
              <CardTitle className="text-xs font-semibold text-navy">
                Damage by Class
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3.5 pt-1">
              <div className="h-[180px] w-full min-w-0">
                {mounted ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart
                      data={classData}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="shortLabel"
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "#F1F5F9" }}
                        labelFormatter={(_, payload) => {
                          const item = payload?.[0]?.payload as
                            | { name?: string }
                            | undefined;
                          return item?.name ?? "";
                        }}
                        contentStyle={{
                          borderRadius: "10px",
                          borderColor: "#E2E8F0",
                          fontSize: "12px",
                          boxShadow: "0 8px 20px -6px rgb(15 30 54 / 0.12)",
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Tickets"
                        fill="#0F1E36"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Skeleton className="h-[180px] w-full rounded-lg" />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Chart 2: Tickets by Severity */}
          <Card
            size="sm"
            className="gap-2 rounded-xl border border-border bg-card py-3 shadow-card ring-0"
          >
            <CardHeader
              title="AI severity breakdown across Low, Medium, High, and Critical"
              className="px-3.5 pb-0"
            >
              <CardTitle className="text-xs font-semibold text-navy">
                Tickets by Severity
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3.5 pt-1">
              <div className="h-[180px] w-full min-w-0">
                {mounted ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart
                      data={severityData}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "#F1F5F9" }}
                        contentStyle={{
                          borderRadius: "10px",
                          borderColor: "#E2E8F0",
                          fontSize: "12px",
                          boxShadow: "0 8px 20px -6px rgb(15 30 54 / 0.12)",
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Tickets"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      >
                        {severityData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Skeleton className="h-[180px] w-full rounded-lg" />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Chart 3: Tickets by Status */}
          <Card
            size="sm"
            className="gap-2 rounded-xl border border-border bg-card py-3 shadow-card ring-0"
          >
            <CardHeader
              title="Workflow distribution across municipal repair stages"
              className="px-3.5 pb-0"
            >
              <CardTitle className="text-xs font-semibold text-navy">
                Tickets by Status
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3.5 pt-1">
              <div className="h-[180px] w-full min-w-0">
                {mounted ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart
                      data={statusData}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: "#475569" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "#F1F5F9" }}
                        contentStyle={{
                          borderRadius: "10px",
                          borderColor: "#E2E8F0",
                          fontSize: "12px",
                          boxShadow: "0 8px 20px -6px rgb(15 30 54 / 0.12)",
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Tickets"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Skeleton className="h-[180px] w-full rounded-lg" />
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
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
