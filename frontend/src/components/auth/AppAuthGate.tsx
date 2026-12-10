"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

const PUBLIC_PATHS = new Set(["/login", "/register"]);

function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return PUBLIC_PATHS.has(pathname);
}

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return null;
  }
  const pathOnly = rawNext.split("?")[0];
  if (PUBLIC_PATHS.has(pathOnly)) {
    return null;
  }
  return rawNext;
}

function getDefaultDestination(role: string): string {
  return role.trim().toUpperCase() === "OFFICIAL" ? "/authority" : "/citizen";
}

function SessionCheckLoader({ label = "Checking your session…" }: { label?: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4 py-12">
      <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-ochre" />
        <p className="text-sm font-medium">{label}</p>
      </div>
    </div>
  );
}

export function AppAuthGate({ children }: { children: ReactNode }) {
  const { status, session } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const onPublicRoute = isPublicPath(pathname);

  useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" && !onPublicRoute) {
      const currentPath =
        pathname && pathname.startsWith("/") && !pathname.startsWith("//")
          ? pathname
          : "/";
      const currentSearch =
        typeof window !== "undefined" ? window.location.search : "";
      const fullTarget = `${currentPath}${currentSearch}`;

      if (fullTarget === "/") {
        router.replace("/login");
      } else {
        router.replace(`/login?next=${encodeURIComponent(fullTarget)}`);
      }
      return;
    }

    if (status === "authenticated" && session && onPublicRoute) {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const nextParam = new URLSearchParams(search).get("next");
      const safeNext = getSafeNextPath(nextParam);
      router.replace(safeNext ?? getDefaultDestination(session.role));
    }
  }, [status, session, onPublicRoute, pathname, router]);

  if (status === "loading") {
    return <SessionCheckLoader label="Checking your session…" />;
  }

  if (status === "unauthenticated" && !onPublicRoute) {
    return <SessionCheckLoader label="Checking your session…" />;
  }

  if (status === "authenticated" && onPublicRoute) {
    return <SessionCheckLoader label="Checking your session…" />;
  }

  return <>{children}</>;
}
