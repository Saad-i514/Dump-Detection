import { cn } from "@/lib/utils";

export function getUserInitials(
  name: string | null | undefined,
  email?: string | null,
): string {
  const trimmedName = (name ?? "").trim();
  if (trimmedName) {
    const parts = trimmedName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return trimmedName.slice(0, 2).toUpperCase();
  }

  const trimmedEmail = (email ?? "").trim();
  if (trimmedEmail) {
    return trimmedEmail.slice(0, 2).toUpperCase();
  }

  return "RW";
}

export function formatRoleLabel(role: string | null | undefined): string {
  const normalized = (role ?? "").trim().toUpperCase();
  if (normalized === "OFFICIAL") return "Official";
  if (normalized === "CITIZEN") return "Citizen";
  return normalized ? normalized.charAt(0) + normalized.slice(1).toLowerCase() : "User";
}

export interface ProfileAvatarProps {
  name: string | null | undefined;
  email?: string | null;
  role?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProfileAvatarProps["size"]>, string> = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-xl",
};

export function ProfileAvatar({
  name,
  email,
  role,
  size = "md",
  className,
}: ProfileAvatarProps) {
  const initials = getUserInitials(name, email);
  const isOfficial = (role ?? "").trim().toUpperCase() === "OFFICIAL";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight select-none shadow-xs",
        isOfficial
          ? "bg-ochre text-on-dark ring-2 ring-ochre-border/80"
          : "bg-indigo text-on-dark ring-2 ring-ochre/65",
        SIZE_CLASSES[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}
