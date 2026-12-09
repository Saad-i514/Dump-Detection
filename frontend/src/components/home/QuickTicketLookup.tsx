"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface QuickTicketLookupProps {
  className?: string;
}

export function QuickTicketLookup({ className }: QuickTicketLookupProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      router.push("/citizen?tab=track");
      return;
    }
    router.push(`/citizen?tab=track&q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "flex w-full max-w-lg flex-col gap-2 sm:flex-row",
        className,
      )}
    >
      <div className="group relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-text-muted transition-colors duration-200 group-hover:text-ochre group-focus-within:text-ochre" />
        <Input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter Ticket Code (e.g. RD-2026-0002) or ID"
          aria-label="Ticket code or ID"
          className="h-9 rounded-sm border-border bg-surface pl-9 pr-4 text-xs shadow-xs placeholder:text-text-muted sm:h-10 sm:text-sm"
        />
      </div>
      <Button
        type="submit"
        size="default"
        className="h-9 rounded-sm px-5 text-xs font-medium shadow-xs sm:h-10 sm:text-sm"
      >
        Track Ticket
      </Button>
    </form>
  );
}
