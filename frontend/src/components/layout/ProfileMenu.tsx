"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { LogOut, ShieldCheck, User } from "lucide-react";
import {
  formatRoleLabel,
  ProfileAvatar,
} from "@/components/profile/ProfileAvatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface ProfileMenuProps {
  name: string;
  email: string;
  role: string;
  onSignOut: () => void;
  compact?: boolean;
}

export function ProfileMenu({
  name,
  email,
  role,
  onSignOut,
  compact = false,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const isOfficial = role.trim().toUpperCase() === "OFFICIAL";
  const roleLabel = formatRoleLabel(role);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;

    const currentIndex = items.findIndex((el) => el === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = items[(currentIndex + 1 + items.length) % items.length];
      next?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = items[(currentIndex - 1 + items.length) % items.length];
      prev?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Open profile menu for ${name}`}
        title={`${name} (${roleLabel})`}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "group inline-flex cursor-pointer items-center justify-center rounded-full p-0.5 transition-[transform,box-shadow,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:scale-105 hover:shadow-teal-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-navy active:translate-y-0 active:scale-95 motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100 motion-reduce:active:scale-100",
          open && "ring-2 ring-teal ring-offset-2 ring-offset-navy",
        )}
      >
        <ProfileAvatar
          name={name}
          email={email}
          role={role}
          size="sm"
          className={cn(
            compact ? "size-7 text-[11px]" : "size-8 text-xs",
            isOfficial
              ? "bg-teal text-white ring-2 ring-white/30 group-hover:ring-white/75"
              : "bg-navy-hover text-white ring-2 ring-teal/80 group-hover:bg-teal group-hover:ring-white/75",
          )}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="User account menu"
          onKeyDown={handleMenuKeyDown}
          className="animate-tab-enter absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-overlay"
        >
          {/* User Identity Header */}
          <div className="flex items-center gap-3 border-b border-border/80 bg-surface-subtle/50 px-4 py-3.5">
            <ProfileAvatar name={name} email={email} role={role} size="md" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-navy">
                  {name}
                </p>
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0 text-[10px] font-semibold",
                    isOfficial
                      ? "border-teal-border bg-teal-soft text-teal"
                      : "border-border-strong bg-card text-navy",
                  )}
                >
                  {roleLabel}
                </Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground" title={email}>
                {email}
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="p-1.5">
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-[background-color,color] duration-150 ease-out hover:bg-teal-soft hover:text-navy focus-visible:bg-teal-soft focus-visible:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50"
            >
              <User className="size-4 text-muted-foreground transition-transform duration-150 group-hover:scale-110 group-hover:text-teal motion-reduce:group-hover:scale-100" />
              <span>My Profile</span>
            </Link>

            {isOfficial && (
              <Link
                href="/authority"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-[background-color,color] duration-150 ease-out hover:bg-teal-soft hover:text-navy focus-visible:bg-teal-soft focus-visible:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50"
              >
                <ShieldCheck className="size-4 text-muted-foreground transition-transform duration-150 group-hover:scale-110 group-hover:text-teal motion-reduce:group-hover:scale-100" />
                <span>Dashboard</span>
              </Link>
            )}
          </div>

          {/* Sign Out Action */}
          <div className="border-t border-border/80 p-1.5">
            <button
              type="button"
              role="menuitem"
              aria-label="Sign out"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-severity-critical-fg transition-[background-color,color,transform] duration-150 ease-out hover:bg-severity-critical-bg focus-visible:bg-severity-critical-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/50 active:scale-[0.98] motion-reduce:active:scale-100"
            >
              <LogOut className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
