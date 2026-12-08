"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, LogOut, ShieldAlert, Users } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/api";

export interface AuthGuardProps {
  children: ReactNode;
  requiredRole?: UserRole | null;
}

export function AuthGuard({
  children,
  requiredRole = "OFFICIAL",
}: AuthGuardProps) {
  const { status, session, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "unauthenticated") {
      const targetPath = pathname && pathname.startsWith("/") ? pathname : "/authority";
      router.replace(`/login?next=${encodeURIComponent(targetPath)}`);
    }
  }, [status, pathname, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4 py-12">
        <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-teal" />
          <p className="text-sm font-medium">
            {status === "loading"
              ? "Verifying session..."
              : "Redirecting to sign in..."}
          </p>
        </div>
      </div>
    );
  }

  if (
    requiredRole &&
    session &&
    session.role.toUpperCase() !== requiredRole.toUpperCase()
  ) {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-lg items-center justify-center px-4 py-12">
        <Card className="w-full border-border bg-card shadow-card">
          <CardHeader className="space-y-3">
            <div className="flex size-11 items-center justify-center rounded-xl border border-severity-critical-border bg-severity-critical-bg text-severity-critical-fg">
              <ShieldAlert className="size-5" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-lg font-semibold text-foreground">
                Municipal Officials Only
              </CardTitle>
              <CardDescription className="text-sm leading-relaxed text-muted-foreground">
                The Authority Command Dashboard is restricted to verified
                municipal officials (<span className="font-mono">OFFICIAL</span>{" "}
                role).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">
                Signed in as{" "}
                <span className="font-medium text-foreground">
                  {session.email}
                </span>
              </span>
              <Badge
                variant="outline"
                className="font-mono text-[11px] uppercase"
              >
                {session.role}
              </Badge>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="default"
                onClick={() => {
                  logout();
                  router.replace("/login?next=/authority");
                }}
                className="gap-1.5 bg-navy text-white hover:bg-navy-hover"
              >
                <LogOut className="size-4" />
                <span>Sign out</span>
              </Button>
              <Link
                href="/citizen"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "gap-1.5 bg-white",
                )}
              >
                <Users className="size-4" />
                <span>Go to Citizen Portal</span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
