import type { ReactNode } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";

export const instant = false;

export default function AuthorityLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthGuard requiredRole="OFFICIAL">{children}</AuthGuard>;
}
