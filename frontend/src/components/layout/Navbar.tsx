"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Loader2,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  WifiOff,
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function handleSignOut() {
    setMobileMenuOpen(false);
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
    <header className="sticky top-0 z-40 border-b border-on-dark/12 bg-indigo text-on-dark shadow-xs">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Brand Logo */}
        <Link
          href={isSignedIn ? "/" : "/login"}
          onClick={() => setMobileMenuOpen(false)}
          className="group flex items-center gap-2.5 rounded-sm text-on-dark transition-colors duration-200 ease-out focus-visible:outline-none"
        >
          <span className="flex size-7.5 shrink-0 items-center justify-center rounded-sm border border-on-dark/20 bg-ochre text-on-dark shadow-xs transition-colors duration-200 ease-out group-hover:bg-ochre/90">
            <MapPin className="size-3.5" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-heading text-base font-semibold tracking-tight text-on-dark transition-colors duration-200 group-hover:text-ochre-on-dark">
              RoadWatch
            </span>
            <span className="hidden text-[11px] font-medium text-on-dark/70 lg:inline">
              GIS Operations
            </span>
          </div>
        </Link>

        {/* Center (Desktop): Portal Navigation with Ochre active indicator bar + Ochre text on Indigo */}
        {isSignedIn && (
          <nav
            aria-label="Portal navigation"
            className="hidden h-full items-center gap-1 md:flex"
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
                    "group relative flex h-full items-center justify-center gap-1.5 px-3.5 text-xs font-medium transition-colors duration-200 ease-out focus-visible:outline-none",
                    isActive
                      ? "text-ochre-on-dark"
                      : "nav-link-slide bg-transparent text-on-dark/80 hover:bg-on-dark/10 hover:text-on-dark",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0 transition-colors duration-200",
                      isActive
                        ? "text-ochre-on-dark"
                        : "text-on-dark/65 group-hover:text-on-dark",
                    )}
                  />
                  <span className="truncate">{label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-ochre"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right (Desktop): Live Health Indicator + Profile Menu (signed-in only) */}
        {isSignedIn && session && (
          <div className="hidden items-center gap-2.5 md:flex">
            <HealthIndicator health={health} />
            <ProfileMenu
              name={session.name}
              email={session.email}
              role={session.role}
              onSignOut={handleSignOut}
            />
          </div>
        )}

        {/* Right (Mobile): Health + Profile + Collapsing Mobile Menu Button */}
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
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-sm border border-on-dark/20 bg-on-dark/10 text-on-dark transition-colors hover:bg-on-dark/15 focus-visible:outline-none"
            >
              {mobileMenuOpen ? (
                <X className="size-4" />
              ) : (
                <Menu className="size-4" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Mobile Navigation Drawer */}
      {isSignedIn && mobileMenuOpen && (
        <div className="border-t border-on-dark/12 bg-indigo-hover px-4 py-2.5 md:hidden">
          <nav
            aria-label="Mobile portal navigation"
            className="flex flex-col gap-1"
          >
            {NAV_LINKS.map(({ href, label, Icon }) => {
              const isActive =
                pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-indigo-active text-ochre-on-dark"
                      : "text-on-dark/85 hover:bg-on-dark/10 hover:text-on-dark",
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
                      isActive ? "text-ochre-on-dark" : "text-on-dark/65",
                    )}
                  />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Inline error detail bar if API health check fails (signed-in only) */}
      {isSignedIn && health.status === "error" && (
        <div className="border-t border-clay-border bg-clay-soft px-4 py-1.5 text-center text-xs text-clay-fg sm:px-6">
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
        className="gap-1.5 rounded-full border-on-dark/15 bg-on-dark/10 px-2.5 py-0.5 text-[11px] font-medium text-on-dark/80"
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
        className="gap-1.5 rounded-full border-sage-border/45 bg-sage/25 px-2.5 py-0.5 text-[11px] font-medium text-on-dark"
        title={health.details}
      >
        <Activity className="size-3 text-sage-border" />
        <span>API Online</span>
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="gap-1.5 rounded-full border-clay-border/50 bg-clay/30 px-2.5 py-0.5 text-[11px] font-medium text-on-dark"
      title={health.detail}
    >
      <WifiOff className="size-3" />
      <span>API Error</span>
    </Badge>
  );
}
