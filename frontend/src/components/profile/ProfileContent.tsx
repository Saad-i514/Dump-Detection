"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Camera,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  formatRoleLabel,
  ProfileAvatar,
} from "@/components/profile/ProfileAvatar";
import {
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getTicket } from "@/lib/api";
import {
  getUserTickets,
  removeUserTicket,
  saveUserTicket,
} from "@/lib/user-tickets";
import { cn } from "@/lib/utils";
import type { DamageTicketResponse } from "@/types/api";

type TicketEntry =
  | { code: string; status: "loaded"; ticket: DamageTicketResponse }
  | { code: string; status: "error"; error: string };

function formatDate(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.detail;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ProfileContent() {
  const router = useRouter();
  const { session, logout } = useAuth();

  if (!session) {
    return null;
  }

  const isOfficial = session.role.trim().toUpperCase() === "OFFICIAL";
  const roleLabel = formatRoleLabel(session.role);

  function handleSignOut() {
    logout();
    router.replace("/login");
  }

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="My Profile"
        subtitle={
          isOfficial
            ? "Municipal official account overview and operations access."
            : "Manage your account and track road damage reports submitted from this browser."
        }
        actions={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="h-8 gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-medium text-white hover:-translate-y-0.5 hover:border-teal hover:bg-teal hover:text-white hover:shadow-button-hover focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy"
          >
            <LogOut className="size-3.5" />
            <span>Sign out</span>
          </Button>
        }
      />

      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-4 py-6 sm:px-6">
        {/* Account Overview Card */}
        <Card className="border-border bg-card shadow-card">
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <ProfileAvatar
                name={session.name}
                email={session.email}
                role={session.role}
                size="lg"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-bold tracking-tight text-navy">
                    {session.name}
                  </h2>
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      isOfficial
                        ? "border-teal-border bg-teal-soft text-teal"
                        : "border-border-strong bg-surface-subtle text-navy",
                    )}
                  >
                    {roleLabel}
                  </Badge>
                </div>
                <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                  <Mail className="size-3.5 shrink-0 text-teal" />
                  <span className="truncate">{session.email}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isOfficial ? (
                <Link
                  href="/authority"
                  className={cn(
                    buttonVariants({ variant: "default", size: "default" }),
                    "h-9 gap-2 rounded-full px-4 text-xs font-medium",
                  )}
                >
                  <ShieldCheck className="size-4" />
                  <span>Open Authority Dashboard</span>
                </Link>
              ) : (
                <Link
                  href="/citizen"
                  className={cn(
                    buttonVariants({ variant: "default", size: "default" }),
                    "h-9 gap-2 rounded-full px-4 text-xs font-medium",
                  )}
                >
                  <Camera className="size-4" />
                  <span>Report Road Damage</span>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Role-Specific Section */}
        {isOfficial ? (
          <Card className="border-border bg-card shadow-card">
            <CardHeader className="border-b border-border/70 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-border bg-teal-soft text-teal shadow-xs">
                  <ShieldCheck className="size-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold text-navy">
                    Authority Operations Access
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    Your account has municipal official privileges for triage,
                    crew dispatch, and repair verification.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col items-start justify-between gap-4 pt-5 sm:flex-row sm:items-center">
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                Head to the Authority Control Center to inspect the city-wide
                GIS defect map, manage prioritized repair queues, and verify
                completed repairs.
              </p>
              <Link
                href="/authority"
                className={cn(
                  buttonVariants({ variant: "default", size: "default" }),
                  "h-10 shrink-0 gap-2 rounded-full px-5 text-xs font-medium",
                )}
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="size-4" />
              </Link>
            </CardContent>
          </Card>
        ) : (
          <CitizenComplaintsSection key={session.email} email={session.email} />
        )}
      </div>
    </div>
  );
}

function CitizenComplaintsSection({ email }: { email: string }) {
  const [savedCodes, setSavedCodes] = useState<string[]>(() =>
    getUserTickets(email),
  );
  const [entries, setEntries] = useState<TicketEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(
    () => getUserTickets(email).length > 0,
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const [manualCode, setManualCode] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSavedTickets() {
      const codes = getUserTickets(email);
      if (codes.length === 0) {
        await Promise.resolve();
        if (cancelled) return;
        setSavedCodes([]);
        setEntries([]);
        setLoading(false);
        return;
      }

      const results = await Promise.allSettled(
        codes.map(async (code) => {
          const ticket = await getTicket(code);
          return { code, ticket };
        }),
      );

      if (cancelled) return;

      const nextEntries: TicketEntry[] = results.map((res, idx) => {
        const code = codes[idx];
        if (res.status === "fulfilled") {
          return {
            code: res.value.ticket.ticket_code || code,
            status: "loaded",
            ticket: res.value.ticket,
          };
        }
        return {
          code,
          status: "error",
          error: getErrorMessage(
            res.reason,
            "Unable to load latest status for this ticket.",
          ),
        };
      });

      setSavedCodes(codes);
      setEntries(nextEntries);
      setLoading(false);
    }

    void loadSavedTickets();

    return () => {
      cancelled = true;
    };
  }, [email, refreshTick]);

  async function handleAddByCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    setAddSuccess(null);

    const trimmed = manualCode.trim();
    if (!trimmed) {
      setAddError("Please enter a ticket code (e.g. RD-2026-0002) or numeric ID.");
      return;
    }

    setAdding(true);
    try {
      const fetched = await getTicket(trimmed);
      const canonicalCode = fetched.ticket_code || trimmed;
      const updatedCodes = saveUserTicket(email, canonicalCode);
      setSavedCodes(updatedCodes);
      setEntries((prev) => {
        const filtered = prev.filter(
          (item) =>
            item.code.toUpperCase() !== canonicalCode.toUpperCase() &&
            item.code.toUpperCase() !== trimmed.toUpperCase(),
        );
        return [
          { code: canonicalCode, status: "loaded", ticket: fetched },
          ...filtered,
        ];
      });
      setManualCode("");
      setAddSuccess(`Added ${canonicalCode} to your saved complaints.`);
    } catch (err) {
      setAddError(
        getErrorMessage(
          err,
          `Could not find ticket "${trimmed}". Please check the code and try again.`,
        ),
      );
    } finally {
      setAdding(false);
    }
  }

  function handleRemoveSaved(code: string) {
    const updated = removeUserTicket(email, code);
    setSavedCodes(updated);
    setEntries((prev) =>
      prev.filter((item) => item.code.toUpperCase() !== code.toUpperCase()),
    );
  }

  function handleRefresh() {
    if (savedCodes.length === 0) return;
    setLoading(true);
    setRefreshTick((prev) => prev + 1);
  }

  return (
    <Card className="border-border bg-card shadow-card">
      <CardHeader className="space-y-4 border-b border-border/70 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg font-semibold text-navy">
                My Complaints
              </CardTitle>
              <Badge
                variant="outline"
                className="rounded-full border-teal-border bg-teal-soft font-mono text-xs text-teal"
              >
                {savedCodes.length}
              </Badge>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Live status of road damage reports saved to your profile on this
              device.
            </CardDescription>
          </div>

          {savedCodes.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={handleRefresh}
              className="h-8 w-fit gap-1.5 rounded-full bg-card px-3.5 text-xs"
            >
              <RefreshCw
                className={cn("size-3.5", loading && "animate-spin")}
              />
              <span>Refresh Status</span>
            </Button>
          )}
        </div>

        {/* Add a ticket by code */}
        <form
          onSubmit={handleAddByCode}
          className="flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="group relative flex-1">
            <Ticket className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle-foreground transition-colors duration-200 group-hover:text-teal group-focus-within:text-teal" />
            <Input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Add a ticket by code (e.g. RD-2026-0002 or ID)"
              aria-label="Add a ticket by code"
              disabled={adding}
              className="h-10 rounded-full bg-white pl-10 pr-4 text-sm"
            />
          </div>
          <Button
            type="submit"
            disabled={adding}
            className="h-10 gap-1.5 rounded-full px-5 text-xs font-medium"
          >
            {adding ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Validating...</span>
              </>
            ) : (
              <>
                <Plus className="size-3.5" />
                <span>Add Ticket</span>
              </>
            )}
          </Button>
        </form>

        {addError && (
          <Alert
            variant="destructive"
            className="border-severity-critical-border bg-severity-critical-bg text-severity-critical-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Could not add ticket</AlertTitle>
            <AlertDescription className="text-severity-critical-fg/90">
              {addError}
            </AlertDescription>
          </Alert>
        )}

        {addSuccess && (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950">
            <CheckCircle2 className="size-4 text-emerald-700" />
            <AlertTitle>Ticket added</AlertTitle>
            <AlertDescription className="text-emerald-900">
              {addSuccess}
            </AlertDescription>
          </Alert>
        )}
      </CardHeader>

      <CardContent className="pt-5">
        {loading ? (
          <div className="space-y-3" aria-label="Loading saved complaints">
            {Array.from({ length: Math.min(Math.max(savedCodes.length, 2), 4) }).map(
              (_, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface-subtle/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-32" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-56 max-w-full" />
                  </div>
                  <Skeleton className="h-8 w-28 rounded-full" />
                </div>
              ),
            )}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-subtle/30 px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-teal-border bg-teal-soft text-teal shadow-xs">
              <Camera className="size-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-navy">
                You haven&apos;t reported anything yet
              </h3>
              <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                Submit a road damage photo or video while signed in and your
                tickets will appear here automatically. You can also add an
                older ticket above by code.
              </p>
            </div>
            <Link
              href="/citizen"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "mt-1 h-9 gap-2 rounded-full px-5 text-xs font-medium",
              )}
            >
              <Camera className="size-3.5" />
              <span>Report Road Damage</span>
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => {
              if (entry.status === "error") {
                return (
                  <li
                    key={entry.code}
                    className="flex flex-col gap-3 rounded-xl border border-severity-critical-border/70 bg-severity-critical-bg/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-severity-critical-fg" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono text-sm font-semibold text-severity-critical-fg">
                          {entry.code}
                        </p>
                        <p className="text-xs text-severity-critical-fg/90">
                          {entry.error}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/citizen?tab=track&q=${encodeURIComponent(entry.code)}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-8 rounded-full bg-white px-3 text-xs",
                        )}
                      >
                        Try in Tracker
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${entry.code} from saved list`}
                        title="Remove from list"
                        onClick={() => handleRemoveSaved(entry.code)}
                        className="rounded-full text-severity-critical-fg hover:bg-severity-critical-bg"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              }

              const { ticket } = entry;
              const locationText =
                ticket.road_name ||
                `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`;

              return (
                <li
                  key={ticket.ticket_code}
                  className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-[transform,border-color,box-shadow,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-teal hover:shadow-card-hover motion-reduce:hover:translate-y-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-navy">
                        {ticket.ticket_code}
                      </span>
                      <StatusBadge status={ticket.status} />
                      <SeverityBadge severity={ticket.severity_level} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex min-w-0 items-center gap-1">
                        <MapPin className="size-3.5 shrink-0 text-teal" />
                        <span className="truncate">{locationText}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <CalendarClock className="size-3.5 shrink-0 text-subtle-foreground" />
                        <span>{formatDate(ticket.created_at)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/citizen?tab=track&q=${encodeURIComponent(ticket.ticket_code)}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-8 gap-1.5 rounded-full border-border-strong bg-card px-3.5 text-xs font-medium text-navy hover:border-teal hover:bg-teal hover:text-white hover:shadow-button-hover",
                      )}
                    >
                      <span>View in Tracker</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
