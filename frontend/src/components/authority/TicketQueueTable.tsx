"use client";

import {
  AlertCircle,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilterX,
  ListFilter,
  RotateCw,
  Search,
  Users,
} from "lucide-react";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type {
  DamageTicketResponse,
  SeverityLevel,
  TicketStatus,
} from "@/types/api";

export interface TicketQueueFilters {
  search: string;
  status: TicketStatus | "ALL";
  severity_level: SeverityLevel | "ALL";
  class_code: string;
  sort_by: "priority_score" | "created_at" | "updated_at";
  sort_order: "asc" | "desc";
}

export const DEFAULT_TICKET_FILTERS: TicketQueueFilters = {
  search: "",
  status: "ALL",
  severity_level: "ALL",
  class_code: "ALL",
  sort_by: "priority_score",
  sort_order: "desc",
};

export interface TicketQueueTableProps {
  tickets: DamageTicketResponse[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
  loading: boolean;
  error: string | null;
  filters: TicketQueueFilters;
  selectedTicketId?: number | null;
  compact?: boolean;
  onFiltersChange: (nextFilters: TicketQueueFilters) => void;
  onPageChange: (newPage: number) => void;
  onSelectTicket: (ticket: DamageTicketResponse) => void;
  onRetry: () => void;
}

const STATUS_LABELS: Record<TicketStatus | "ALL", string> = {
  ALL: "All Statuses",
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  NEEDS_REVIEW: "Needs Review",
  RESOLVED: "Resolved",
};

const COMPACT_STATUS_LABELS: Record<TicketStatus | "ALL", string> = {
  ALL: "Status",
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  NEEDS_REVIEW: "Review",
  RESOLVED: "Resolved",
};

const SEVERITY_LABELS: Record<SeverityLevel | "ALL", string> = {
  ALL: "All Severities",
  Critical: "Critical",
  High: "High",
  Medium: "Medium",
  Low: "Low",
};

const COMPACT_SEVERITY_LABELS: Record<SeverityLevel | "ALL", string> = {
  ALL: "Severity",
  Critical: "Critical",
  High: "High",
  Medium: "Medium",
  Low: "Low",
};

const CLASS_CODE_LABELS: Record<string, string> = {
  ALL: "All Classes",
  D40: "D40 - Pothole",
  D20: "D20 - Alligator Crack",
  D10: "D10 - Transverse Crack",
  D00: "D00 - Longitudinal Crack",
};

const COMPACT_CLASS_LABELS: Record<string, string> = {
  ALL: "Class",
  D40: "D40",
  D20: "D20",
  D10: "D10",
  D00: "D00",
};

const SORT_LABELS: Record<TicketQueueFilters["sort_by"], string> = {
  priority_score: "Priority Score",
  created_at: "Newest Reported",
  updated_at: "Recently Updated",
};

const COMPACT_SORT_LABELS: Record<TicketQueueFilters["sort_by"], string> = {
  priority_score: "Priority",
  created_at: "Newest",
  updated_at: "Updated",
};

const PILL_TRIGGER_BASE =
  "h-9 data-[size=default]:h-9 rounded-sm border border-border bg-surface px-3 text-xs font-medium text-charcoal shadow-xs hover:border-border-strong hover:bg-surface-alt focus-visible:border-indigo focus-visible:ring-3 focus-visible:ring-ochre/45";

const PILL_TRIGGER_ACTIVE =
  "border-ochre-border bg-ochre-soft text-ochre-fg hover:bg-ochre-soft/80";

export function TicketQueueTable({
  tickets,
  total,
  page,
  totalPages,
  loading,
  error,
  filters,
  selectedTicketId,
  compact = false,
  onFiltersChange,
  onPageChange,
  onSelectTicket,
  onRetry,
}: TicketQueueTableProps) {
  const hasActiveFilters =
    filters.search.trim().length > 0 ||
    filters.status !== "ALL" ||
    filters.severity_level !== "ALL" ||
    filters.class_code !== "ALL" ||
    filters.sort_by !== "priority_score" ||
    filters.sort_order !== "desc";

  function handleResetFilters() {
    onFiltersChange({ ...DEFAULT_TICKET_FILTERS });
  }

  const safeTotalPages = Math.max(1, totalPages);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-border bg-surface shadow-card">
      {/* Header + Compact Filter Bar */}
      <div
        className={cn(
          "shrink-0 space-y-2.5 border-b border-border bg-surface",
          compact ? "px-3.5 py-2.5" : "px-5 py-3.5",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-sm border border-indigo-border bg-indigo-soft text-indigo">
              <ListFilter className="size-3.5" />
            </span>
            <h3 className="font-heading text-sm font-semibold tracking-tight text-indigo">
              Prioritized Repair Queue
            </h3>
            <Badge
              variant="outline"
              className="rounded-full border-border bg-surface-alt px-2 py-0 font-mono text-[11px] font-medium text-indigo"
            >
              {total}
            </Badge>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="h-7 gap-1 rounded-sm border-transparent px-2.5 text-xs text-text-muted hover:bg-surface-alt hover:text-indigo"
            >
              <FilterX className="size-3" />
              <span>Clear</span>
            </Button>
          )}
        </div>

        {/* Responsive Search & Filter Controls */}
        <div
          className={cn(
            "flex flex-wrap items-center gap-1.5",
            !compact && "xl:flex-nowrap",
          )}
        >
          {/* Search Input */}
          <div
            className={cn(
              "relative w-full sm:w-auto sm:min-w-[150px] sm:flex-1",
              !compact && "xl:max-w-xs",
            )}
          >
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-text-muted" />
            <Input
              type="text"
              value={filters.search}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder={
                compact ? "Search code or road..." : "Search code, road, or reporter..."
              }
              aria-label="Search tickets"
              className="h-9 rounded-sm border-border bg-paper pl-8 pr-3 text-xs shadow-xs placeholder:text-text-muted focus-visible:border-indigo focus-visible:bg-surface"
            />
          </div>

          {/* Status Pill Dropdown */}
          <Select
            value={filters.status}
            onValueChange={(value) => {
              if (
                value === "ALL" ||
                value === "PENDING" ||
                value === "IN_PROGRESS" ||
                value === "NEEDS_REVIEW" ||
                value === "RESOLVED"
              ) {
                onFiltersChange({ ...filters, status: value });
              }
            }}
          >
            <SelectTrigger
              aria-label="Filter by status"
              className={cn(
                PILL_TRIGGER_BASE,
                "w-auto shrink-0",
                compact ? "px-2.5" : "min-w-[126px]",
                filters.status !== "ALL" && PILL_TRIGGER_ACTIVE,
              )}
            >
              <SelectValue>
                {compact
                  ? COMPACT_STATUS_LABELS[filters.status]
                  : STATUS_LABELS[filters.status]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border shadow-overlay">
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="NEEDS_REVIEW">Needs Review</SelectItem>
              <SelectItem value="RESOLVED">Resolved</SelectItem>
            </SelectContent>
          </Select>

          {/* Severity Pill Dropdown */}
          <Select
            value={filters.severity_level}
            onValueChange={(value) => {
              if (
                value === "ALL" ||
                value === "Critical" ||
                value === "High" ||
                value === "Medium" ||
                value === "Low"
              ) {
                onFiltersChange({ ...filters, severity_level: value });
              }
            }}
          >
            <SelectTrigger
              aria-label="Filter by severity"
              className={cn(
                PILL_TRIGGER_BASE,
                "w-auto shrink-0",
                compact ? "px-2.5" : "min-w-[130px]",
                filters.severity_level !== "ALL" && PILL_TRIGGER_ACTIVE,
              )}
            >
              <SelectValue>
                {compact
                  ? COMPACT_SEVERITY_LABELS[filters.severity_level]
                  : SEVERITY_LABELS[filters.severity_level]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border shadow-overlay">
              <SelectItem value="ALL">All Severities</SelectItem>
              <SelectItem value="Critical">Critical</SelectItem>
              <SelectItem value="High">High</SelectItem>
              <SelectItem value="Medium">Medium</SelectItem>
              <SelectItem value="Low">Low</SelectItem>
            </SelectContent>
          </Select>

          {/* Damage Class Pill Dropdown */}
          <Select
            value={filters.class_code}
            onValueChange={(value) => {
              if (typeof value === "string") {
                onFiltersChange({ ...filters, class_code: value });
              }
            }}
          >
            <SelectTrigger
              aria-label="Filter by damage class"
              className={cn(
                PILL_TRIGGER_BASE,
                "w-auto shrink-0",
                compact ? "px-2.5" : "min-w-[126px]",
                filters.class_code !== "ALL" && PILL_TRIGGER_ACTIVE,
              )}
            >
              <SelectValue>
                {compact
                  ? (COMPACT_CLASS_LABELS[filters.class_code] ??
                    filters.class_code)
                  : (CLASS_CODE_LABELS[filters.class_code] ??
                    filters.class_code)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border shadow-overlay">
              <SelectItem value="ALL">All Classes</SelectItem>
              <SelectItem value="D40">D40 - Pothole</SelectItem>
              <SelectItem value="D20">D20 - Alligator Crack</SelectItem>
              <SelectItem value="D10">D10 - Transverse Crack</SelectItem>
              <SelectItem value="D00">D00 - Longitudinal Crack</SelectItem>
            </SelectContent>
          </Select>

          {/* Sort Pill Dropdown + Direction Button */}
          <div className="flex shrink-0 items-center gap-1">
            <Select
              value={filters.sort_by}
              onValueChange={(value) => {
                if (
                  value === "priority_score" ||
                  value === "created_at" ||
                  value === "updated_at"
                ) {
                  onFiltersChange({ ...filters, sort_by: value });
                }
              }}
            >
              <SelectTrigger
                aria-label="Sort tickets"
                className={cn(
                  PILL_TRIGGER_BASE,
                  "w-auto shrink-0",
                  compact ? "px-2.5" : "min-w-[138px]",
                  filters.sort_by !== "priority_score" && PILL_TRIGGER_ACTIVE,
                )}
              >
                <SelectValue>
                  {compact
                    ? COMPACT_SORT_LABELS[filters.sort_by]
                    : SORT_LABELS[filters.sort_by]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl border-border shadow-overlay">
                <SelectItem value="priority_score">Priority Score</SelectItem>
                <SelectItem value="created_at">Newest Reported</SelectItem>
                <SelectItem value="updated_at">Recently Updated</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  sort_order: filters.sort_order === "desc" ? "asc" : "desc",
                })
              }
              title={`Sort order: ${filters.sort_order.toUpperCase()} (click to toggle)`}
              aria-label="Toggle sort direction"
              className={cn(
                "size-9 shrink-0 rounded-sm border-border bg-surface shadow-xs hover:border-border-strong hover:bg-surface-alt",
                filters.sort_order === "asc" && PILL_TRIGGER_ACTIVE,
              )}
            >
              <ArrowDownUp className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Scrollable Body Area: Loading / Error / Empty / Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        {loading ? (
          <div className="space-y-2 p-3.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex h-[52px] items-center justify-between gap-3 rounded-xl border border-border/70 px-3"
              >
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="size-7 rounded-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-4">
            <Alert
              variant="destructive"
              className="rounded-xl border-severity-high-border bg-severity-high-bg text-severity-high-fg"
            >
              <AlertCircle className="size-4" />
              <AlertTitle>Unable to load repair queue</AlertTitle>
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
          </div>
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full border border-border bg-surface-subtle text-subtle-foreground">
              <Search className="size-4" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                No tickets match the current filters
              </p>
              <p className="text-xs text-muted-foreground">
                Try broadening your search query or clearing active filter
                selections.
              </p>
            </div>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="gap-1.5 rounded-full border-border bg-card hover:bg-surface-subtle"
              >
                <FilterX className="size-3.5" />
                <span>Reset Filters</span>
              </Button>
            )}
          </div>
        ) : compact ? (
          /* Compact Split-View Table: Ticket Code (+ Location), Severity (+ Score), Status, Inspect Icon */
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-surface-subtle/95 backdrop-blur-xs">
              <TableRow className="border-b border-border hover:bg-surface-subtle/95">
                <TableHead className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Ticket
                </TableHead>
                <TableHead className="px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Severity
                </TableHead>
                <TableHead className="px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Status
                </TableHead>
                <TableHead className="w-11 px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="sr-only">Inspect</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border/80">
              {tickets.map((ticket) => {
                const isSelected = ticket.id === selectedTicketId;
                const locationText =
                  ticket.road_name ||
                  `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`;

                return (
                  <TableRow
                    key={ticket.id}
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => onSelectTicket(ticket)}
                    className={cn(
                      "h-[52px] cursor-pointer border-b border-border/80 shadow-[inset_3px_0_0_0_transparent] transition-[background-color,box-shadow] duration-180 ease-out hover:bg-ochre-soft/50 hover:shadow-[inset_3px_0_0_0_var(--ochre)]",
                      isSelected &&
                        "bg-indigo-soft/80 shadow-[inset_3px_0_0_0_var(--indigo)] hover:bg-indigo-soft hover:shadow-[inset_3px_0_0_0_var(--indigo)]",
                    )}
                  >
                    <TableCell className="max-w-[200px] px-3.5 py-1.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 font-mono text-xs font-semibold text-indigo">
                            {ticket.ticket_code}
                          </span>
                          <span className="truncate text-[11px] font-medium text-muted-foreground">
                            · {ticket.primary_class_code}{" "}
                            {ticket.primary_class_name}
                          </span>
                        </div>
                        <span
                          className="block truncate text-[11px] text-subtle-foreground"
                          title={locationText}
                        >
                          {locationText}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <SeverityBadge
                          severity={ticket.severity_level}
                          className="px-2 py-0.5 text-[11px]"
                        />
                        <span
                          title={`Priority score: ${ticket.priority_score.toFixed(1)}`}
                          className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums"
                        >
                          {ticket.priority_score.toFixed(0)}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="px-2.5 py-1.5 whitespace-nowrap">
                      <StatusBadge
                        status={ticket.status}
                        className="px-2 py-0.5 text-[11px]"
                      />
                    </TableCell>

                    <TableCell className="px-3 py-1.5 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="Inspect"
                        title="Inspect ticket"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTicket(ticket);
                        }}
                        className="size-7 rounded-sm border-border bg-surface text-text-muted shadow-xs hover:border-ochre-border hover:bg-ochre-soft hover:text-ochre-fg"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          /* Full Table-Only Mode: All Columns */
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-surface-subtle/95 backdrop-blur-xs">
              <TableRow className="border-b border-border hover:bg-surface-subtle/95">
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Ticket Code
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Damage Class
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Location
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Severity
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Priority
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Reports
                </TableHead>
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Status
                </TableHead>
                <TableHead className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border/80">
              {tickets.map((ticket) => {
                const isSelected = ticket.id === selectedTicketId;
                return (
                  <TableRow
                    key={ticket.id}
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => onSelectTicket(ticket)}
                    className={cn(
                      "h-[52px] cursor-pointer border-b border-border/80 shadow-[inset_3px_0_0_0_transparent] transition-[background-color,box-shadow] duration-180 ease-out hover:bg-ochre-soft/50 hover:shadow-[inset_3px_0_0_0_var(--ochre)]",
                      isSelected &&
                        "bg-indigo-soft/80 shadow-[inset_3px_0_0_0_var(--indigo)] hover:bg-indigo-soft hover:shadow-[inset_3px_0_0_0_var(--indigo)]",
                    )}
                  >
                    <TableCell className="px-4 py-2 font-mono text-xs font-semibold text-indigo">
                      {ticket.ticket_code}
                    </TableCell>

                    <TableCell className="px-4 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-subtle-foreground">
                          {ticket.primary_class_code}
                        </span>
                        <span className="text-xs font-medium text-foreground">
                          {ticket.primary_class_name}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="max-w-[240px] px-4 py-2">
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={
                          ticket.road_name ||
                          `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`
                        }
                      >
                        {ticket.road_name ||
                          `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`}
                      </span>
                    </TableCell>

                    <TableCell className="px-4 py-2">
                      <SeverityBadge severity={ticket.severity_level} />
                    </TableCell>

                    <TableCell className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={ticket.priority} />
                        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                          {ticket.priority_score.toFixed(1)}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-2">
                      {ticket.report_count > 1 ? (
                        <Badge
                          variant="outline"
                          className="gap-1 rounded-full border-ochre-border bg-ochre-soft font-mono text-[11px] text-ochre-fg"
                        >
                          <Users className="size-3" />
                          <span>{ticket.report_count}</span>
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="rounded-full border-border bg-surface-alt font-mono text-[11px] text-text-muted"
                        >
                          {ticket.report_count}
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-2">
                      <StatusBadge status={ticket.status} />
                    </TableCell>

                    <TableCell className="px-4 py-2 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTicket(ticket);
                        }}
                        className="h-7 gap-1.5 rounded-sm border-border bg-surface px-3 text-xs font-medium text-indigo shadow-xs hover:border-ochre-border hover:bg-ochre-soft hover:text-ochre-fg"
                      >
                        <Eye className="size-3" />
                        <span>Inspect</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Slim Pagination Footer */}
      <div
        className={cn(
          "flex shrink-0 items-center justify-between gap-2 border-t border-border bg-surface-subtle/60 py-2 text-xs text-muted-foreground",
          compact ? "px-3.5" : "px-5",
        )}
      >
        {compact ? (
          <span>
            Page{" "}
            <span className="font-mono font-semibold text-foreground">
              {page}
            </span>
            /
            <span className="font-mono font-semibold text-foreground">
              {safeTotalPages}
            </span>{" "}
            (<span className="font-mono font-semibold text-foreground">{total}</span>)
          </span>
        ) : (
          <span>
            Showing page{" "}
            <span className="font-mono font-semibold text-foreground">
              {page}
            </span>{" "}
            of{" "}
            <span className="font-mono font-semibold text-foreground">
              {safeTotalPages}
            </span>{" "}
            (
            <span className="font-mono font-semibold text-foreground">
              {total}
            </span>{" "}
            total {total === 1 ? "ticket" : "tickets"})
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="h-7 gap-1 rounded-full border-border bg-card px-2.5 text-xs shadow-xs hover:bg-surface-subtle"
          >
            <ChevronLeft className="size-3.5" />
            <span>Prev</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || page >= safeTotalPages}
            onClick={() => onPageChange(page + 1)}
            className="h-7 gap-1 rounded-full border-border bg-card px-2.5 text-xs shadow-xs hover:bg-surface-subtle"
          >
            <span>Next</span>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
