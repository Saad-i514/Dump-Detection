"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Loader2,
  MapPin,
  ShieldCheck,
  Users,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { Badge } from "@/components/ui/badge";
import { ApiError, getHealth } from "@/lib/api";
import { cn } from "@/lib/utils";

type HealthState =
  | { status: "loading" }
  | { status: "online"; details: string }
  | { status: "error"; detail: string };

const HEALTH_TIMEOUT_MS = 15_000;
let inFlightHealthCheck: Promise<Record<string, unknown>> | null = null;

function fetchHealthDeduped(): Promise<Record<string, unknown>> {
  if (!inFlightHealthCheck) {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new ApiError(0, "Health check timed out"));
      }, HEALTH_TIMEOUT_MS);
    });

    inFlightHealthCheck = Promise.race([getHealth(), timeoutPromise]).finally(
      () => {
        inFlightHealthCheck = null;
      },
    );
  }
  return inFlightHealthCheck;
}

const NAV_LINKS = [
  {
    href: "/citizen",
    label: "Citizen Portal",
    Icon: Users,
  },
  {
    href: "/authority",
    label: "Authority Dashboard",
    Icon: ShieldCheck,
  },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { status: authStatus, session, logout } = useAuth();
  const [health, setHealth] = useState<HealthState>({ status: "loading" });

  function handleSignOut() {
    logout();
    router.replace("/login");
  }

  useEffect(() => {
    let cancelled = false;

    async function checkHealth() {
      try {
        const data = await fetchHealthDeduped();
        if (cancelled) return;

        const details = Object.entries(data)
          .map(([key, value]) => {
            const formatted =
              typeof value === "object" && value !== null
                ? JSON.stringify(value)
                : String(value);
            return `${key}: ${formatted}`;
          })
          .join(" | ");

        setHealth({
          status: "online",
          details: details || "Backend health check passed",
        });
      } catch (err) {
        if (cancelled) return;

        const detail =
          err instanceof ApiError
            ? err.detail
            : err instanceof Error
              ? err.message
              : "Unable to reach backend API";

        setHealth({
          status: "error",
          detail,
        });
      }
    }

    void checkHealth();

    return () => {
      cancelled = true;
    };
  }, []);

  const isSignedIn = authStatus === "authenticated" && Boolean(session);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy text-white shadow-xs">
      <div
        className={cn(
          "mx-auto flex max-w-[1440px] px-4 sm:px-6 md:h-13 md:flex-row md:items-center md:justify-between md:py-0",
          isSignedIn
            ? "flex-col gap-2 py-2"
            : "h-13 flex-row items-center justify-between py-0",
        )}
      >
        {/* Left: Brand Logo + Mobile Indicators */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href={isSignedIn ? "/" : "/login"}
            className="group flex items-center gap-2.5 rounded-lg text-white transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-teal text-white shadow-xs transition-[transform,background-color,box-shadow] duration-200 ease-out group-hover:scale-110 group-hover:bg-teal-hover group-hover:shadow-teal-glow motion-reduce:group-hover:scale-100">
              <MapPin className="size-3.5 transition-transform duration-200 ease-out group-hover:-rotate-6 motion-reduce:group-hover:rotate-0" />
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tracking-tight text-white transition-colors duration-200 group-hover:text-teal-soft">
                RoadWatch
              </span>
              <span className="hidden text-[11px] font-medium text-slate-300 lg:inline">
                GIS Operations
              </span>
            </div>
          </Link>

          {/* Compact indicators & auth controls visible on mobile (signed-in only) */}
          {isSignedIn && session && (
            <div className="flex items-center gap-1.5 md:hidden">
              <HealthIndicator health={health} compact />
              <ProfileMenu
                name={session.name}
                email={session.email}
                role={session.role}
                onSignOut={handleSignOut}
                compact
              />
            </div>
          )}
        </div>

        {/* Center: Slim Portal Navigation (signed-in only) */}
        {isSignedIn && (
          <nav
            aria-label="Portal navigation"
            className="grid grid-cols-2 gap-1 rounded-full border border-white/12 bg-white/8 p-0.5 md:flex md:items-center"
          >
            {NAV_LINKS.map(({ href, label, Icon }) => {
              const isActive =
                pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium transition-[color,background-color,box-shadow,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy active:scale-[0.96] motion-reduce:active:scale-100",
                    isActive
                      ? "bg-teal text-teal-foreground shadow-button-hover ring-1 ring-white/25 hover:bg-teal-hover"
                      : "nav-link-slide bg-transparent text-slate-300 hover:bg-white/15 hover:text-white",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0 transition-transform duration-200 ease-out group-hover:scale-110 motion-reduce:group-hover:scale-100",
                      isActive
                        ? "text-white"
                        : "text-slate-400 group-hover:text-teal-soft",
                    )}
                  />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right (Desktop): Live Health Indicator + Profile Menu (signed-in only) */}
        {isSignedIn && session && (
          <div className="hidden items-center gap-2 md:flex">
            <HealthIndicator health={health} />
            <ProfileMenu
              name={session.name}
              email={session.email}
              role={session.role}
              onSignOut={handleSignOut}
            />
          </div>
        )}
      </div>

      {/* Inline error detail bar if API health check fails (signed-in only) */}
      {isSignedIn && health.status === "error" && (
        <div className="border-t border-severity-critical-border bg-severity-critical-bg px-4 py-1 text-center text-xs text-severity-critical-fg sm:px-6">
          Backend health check failed: {health.detail}
        </div>
      )}
    </header>
  );
}

function HealthIndicator({
  health,
  compact = false,
}: {
  health: HealthState;
  compact?: boolean;
}) {
  if (health.status === "loading") {
    return (
      <Badge
        variant="outline"
        className="gap-1.5 rounded-full border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200"
        title="Checking backend API health..."
      >
        <Loader2 className="size-3 animate-spin" />
        <span>{compact ? "API..." : "Checking API"}</span>
      </Badge>
    );
  }

  if (health.status === "online") {
    return (
      <Badge
        variant="outline"
        className="gap-1.5 rounded-full border-teal/60 bg-teal/25 px-2.5 py-0.5 text-[11px] font-medium text-teal-soft"
        title={health.details}
      >
        <Activity className="size-3" />
        <span>API Online</span>
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="gap-1.5 rounded-full border-red-400/50 bg-red-950/60 px-2.5 py-0.5 text-[11px] font-medium text-red-200"
      title={health.detail}
    >
      <WifiOff className="size-3" />
      <span>API Error</span>
    </Badge>
  );
}
