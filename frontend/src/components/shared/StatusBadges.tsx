import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  RepairPriority,
  SeverityLevel,
  TicketStatus,
} from "@/types/api";

interface StatusBadgeProps {
  status: TicketStatus | string;
  className?: string;
}

const STATUS_CONFIG: Record<
  TicketStatus,
  {
    label: string;
    classes: string;
    Icon: typeof Clock;
  }
> = {
  PENDING: {
    label: "Pending",
    classes:
      "border-severity-low-border bg-severity-low-bg text-severity-low-fg",
    Icon: Clock,
  },
  IN_PROGRESS: {
    label: "In Progress",
    classes:
      "border-severity-medium-border bg-severity-medium-bg text-severity-medium-fg",
    Icon: Wrench,
  },
  NEEDS_REVIEW: {
    label: "Needs Review",
    classes:
      "border-severity-high-border bg-severity-high-bg text-severity-high-fg",
    Icon: AlertCircle,
  },
  RESOLVED: {
    label: "Resolved",
    classes: "border-teal-border bg-teal-soft text-teal",
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const normalized = status?.toUpperCase() as TicketStatus;
  const config = STATUS_CONFIG[normalized];

  if (!config) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1.5 rounded-full border-border bg-surface-subtle text-muted-foreground",
          className,
        )}
      >
        <HelpCircle className="size-3" />
        <span>{status || "Unknown"}</span>
      </Badge>
    );
  }

  const { label, classes, Icon } = config;
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 rounded-full font-medium", classes, className)}
    >
      <Icon className="size-3" />
      <span>{label}</span>
    </Badge>
  );
}

interface SeverityBadgeProps {
  severity: SeverityLevel | string;
  className?: string;
}

const SEVERITY_CONFIG: Record<
  Lowercase<SeverityLevel>,
  {
    label: SeverityLevel;
    classes: string;
    dotClass: string;
  }
> = {
  low: {
    label: "Low",
    classes:
      "border-severity-low-border bg-severity-low-bg text-severity-low-fg",
    dotClass: "bg-severity-low",
  },
  medium: {
    label: "Medium",
    classes:
      "border-severity-medium-border bg-severity-medium-bg text-severity-medium-fg",
    dotClass: "bg-severity-medium",
  },
  high: {
    label: "High",
    classes:
      "border-severity-high-border bg-severity-high-bg text-severity-high-fg",
    dotClass: "bg-severity-high",
  },
  critical: {
    label: "Critical",
    classes:
      "border-severity-critical-border bg-severity-critical-bg font-semibold text-severity-critical-fg",
    dotClass: "bg-severity-critical",
  },
};

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const normalized = severity?.toLowerCase() as Lowercase<SeverityLevel>;
  const config = SEVERITY_CONFIG[normalized];

  if (!config) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "rounded-full border-border bg-surface-subtle text-muted-foreground",
          className,
        )}
      >
        {severity || "Unknown"}
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 rounded-full font-medium", config.classes, className)}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", config.dotClass)} />
      <span>{config.label}</span>
    </Badge>
  );
}

interface PriorityBadgeProps {
  priority: RepairPriority | string;
  className?: string;
}

const PRIORITY_CONFIG: Record<
  RepairPriority,
  {
    label: string;
    classes: string;
  }
> = {
  LOW: {
    label: "LOW",
    classes:
      "border-severity-low-border bg-severity-low-bg text-severity-low-fg",
  },
  MEDIUM: {
    label: "MEDIUM",
    classes:
      "border-severity-medium-border bg-severity-medium-bg text-severity-medium-fg",
  },
  HIGH: {
    label: "HIGH",
    classes:
      "border-severity-high-border bg-severity-high-bg text-severity-high-fg",
  },
  CRITICAL: {
    label: "CRITICAL",
    classes:
      "border-severity-critical-border bg-severity-critical-bg font-semibold text-severity-critical-fg",
  },
};

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  const normalized = priority?.toUpperCase() as RepairPriority;
  const config = PRIORITY_CONFIG[normalized];

  if (!config) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "rounded-full border-border bg-surface-subtle font-mono text-[11px] text-muted-foreground",
          className,
        )}
      >
        {priority || "Unknown"}
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn("rounded-full font-mono text-[11px]", config.classes, className)}
    >
      {config.label}
    </Badge>
  );
}
