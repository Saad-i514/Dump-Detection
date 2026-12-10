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
            className="h-8 gap-1.5 rounded-sm border-on-dark/25 bg-on-dark/10 px-3.5 text-xs font-medium text-on-dark hover:border-ochre/70 hover:bg-on-dark/15 hover:text-on-dark"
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
                  <h2 className="font-heading truncate text-xl font-semibold tracking-tight text-indigo">
                    {session.name}
                  </h2>
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      isOfficial
                        ? "border-ochre-border bg-ochre-soft text-ochre-fg"
                        : "border-indigo-border bg-indigo-soft text-indigo",
                    )}
                  >
                    {roleLabel}
                  </Badge>
                </div>
                <p className="flex items-center gap-1.5 truncate text-sm text-text-muted">
                  <Mail className="size-3.5 shrink-0 text-ochre" />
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
                <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-ochre-border bg-ochre-soft text-ochre-fg shadow-xs">
                  <ShieldCheck className="size-5" />
                </div>
                <div>
                  <CardTitle className="font-heading text-base font-semibold text-indigo">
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
              <CardTitle className="font-heading text-lg font-semibold text-indigo">
                My Complaints
              </CardTitle>
              <Badge
                variant="outline"
                className="rounded-full border-ochre-border bg-ochre-soft font-mono text-xs text-ochre-fg"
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
            <Ticket className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted transition-colors duration-200 group-hover:text-ochre group-focus-within:text-ochre" />
            <Input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Add a ticket by code (e.g. RD-2026-0002 or ID)"
              aria-label="Add a ticket by code"
              disabled={adding}
              className="h-10 rounded-sm bg-surface pl-10 pr-4 text-sm"
            />
          </div>
          <Button
            type="submit"
            disabled={adding}
            className="h-10 gap-1.5 rounded-sm px-5 text-xs font-medium"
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
            className="border-clay-border bg-clay-soft text-clay-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Could not add ticket</AlertTitle>
            <AlertDescription className="text-clay-fg/90">
              {addError}
            </AlertDescription>
          </Alert>
        )}

        {addSuccess && (
          <Alert className="border-sage-border bg-sage-soft text-sage-fg">
            <CheckCircle2 className="size-4 text-sage" />
            <AlertTitle>Ticket added</AlertTitle>
            <AlertDescription className="text-sage-fg/90">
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
          <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border-strong bg-surface-alt/60 px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-ochre-border bg-ochre-soft text-ochre-fg shadow-xs">
              <Camera className="size-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading text-base font-semibold text-indigo">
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
                    className="flex flex-col gap-3 rounded-md border border-clay-border bg-clay-soft/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-clay-fg" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono text-sm font-semibold text-clay-fg">
                          {entry.code}
                        </p>
                        <p className="text-xs text-clay-fg/90">
                          {entry.error}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/citizen?tab=track&q=${encodeURIComponent(entry.code)}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-8 rounded-sm px-3 text-xs",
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
                        className="rounded-sm border-transparent text-clay-fg hover:bg-clay-soft"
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
                  className="group flex flex-col gap-3 rounded-md border border-border bg-surface p-4 shadow-xs transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-ochre-border hover:shadow-card-hover motion-reduce:hover:translate-y-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-indigo">
                        {ticket.ticket_code}
                      </span>
                      <StatusBadge status={ticket.status} />
                      <SeverityBadge severity={ticket.severity_level} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                      <span className="flex min-w-0 items-center gap-1">
                        <MapPin className="size-3.5 shrink-0 text-ochre" />
                        <span className="truncate">{locationText}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <CalendarClock className="size-3.5 shrink-0 text-text-muted" />
                        <span>{formatDate(ticket.created_at)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/citizen?tab=track&q=${encodeURIComponent(ticket.ticket_code)}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-8 gap-1.5 rounded-sm px-3.5 text-xs font-medium",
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
