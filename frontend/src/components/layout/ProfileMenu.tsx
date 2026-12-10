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
          "group inline-flex cursor-pointer items-center justify-center rounded-full p-0.5 transition-[transform,box-shadow,background-color] duration-200 ease-out hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ochre focus-visible:ring-offset-2 focus-visible:ring-offset-indigo active:scale-95 motion-reduce:hover:scale-100 motion-reduce:active:scale-100",
          open && "ring-2 ring-ochre ring-offset-2 ring-offset-indigo",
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
              ? "bg-ochre text-on-dark ring-2 ring-on-dark/25 group-hover:ring-on-dark/70"
              : "bg-indigo-hover text-on-dark ring-2 ring-ochre/80 group-hover:bg-ochre group-hover:ring-on-dark/70",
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
          className="animate-tab-enter absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-md border border-border bg-surface text-charcoal shadow-overlay"
        >
          {/* User Identity Header */}
          <div className="flex items-center gap-3 border-b border-border bg-surface-alt/70 px-4 py-3.5">
            <ProfileAvatar name={name} email={email} role={role} size="md" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-indigo">
                  {name}
                </p>
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0 text-[10px] font-semibold",
                    isOfficial
                      ? "border-ochre-border bg-ochre-soft text-ochre-fg"
                      : "border-indigo-border bg-indigo-soft text-indigo",
                  )}
                >
                  {roleLabel}
                </Badge>
              </div>
              <p className="truncate text-xs text-text-muted" title={email}>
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
              className="group flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-medium text-charcoal transition-colors duration-150 hover:bg-surface-alt hover:text-indigo focus-visible:bg-surface-alt focus-visible:text-indigo focus-visible:outline-none"
            >
              <User className="size-4 text-text-muted group-hover:text-ochre" />
              <span>My Profile</span>
            </Link>

            {isOfficial && (
              <Link
                href="/authority"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="group flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-medium text-charcoal transition-colors duration-150 hover:bg-surface-alt hover:text-indigo focus-visible:bg-surface-alt focus-visible:text-indigo focus-visible:outline-none"
              >
                <ShieldCheck className="size-4 text-text-muted group-hover:text-ochre" />
                <span>Dashboard</span>
              </Link>
            )}
          </div>

          {/* Sign Out Action */}
          <div className="border-t border-border p-1.5">
            <button
              type="button"
              role="menuitem"
              aria-label="Sign out"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="group flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-semibold text-clay-fg transition-colors duration-150 hover:bg-clay-soft focus-visible:bg-clay-soft focus-visible:outline-none"
            >
              <LogOut className="size-4 text-clay" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
