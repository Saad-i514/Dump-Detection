"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Camera, Search, Video } from "lucide-react";
import { ImageReportForm } from "@/components/citizen/ImageReportForm";
import { TicketTracker } from "@/components/citizen/TicketTracker";
import { VideoReportForm } from "@/components/citizen/VideoReportForm";
import {
  Tabs,
  TabsContent,
  TabsIndicator,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

type CitizenTab = "report" | "track" | "video";

function resolveTab(rawTab: string | null): CitizenTab {
  if (rawTab === "track") return "track";
  if (rawTab === "video") return "video";
  return "report";
}

const HEADER_TAB_TRIGGER_CLASS =
  "relative z-10 h-auto flex-1 cursor-pointer gap-1.5 rounded-sm border-0 bg-transparent px-3.5 py-2 text-xs font-medium text-text-muted transition-colors duration-180 ease-out hover:text-indigo focus-visible:outline-none data-active:bg-transparent data-active:text-on-dark data-active:shadow-none data-active:hover:bg-transparent sm:flex-none";

export function CitizenPortalTabs() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const activeTab = resolveTab(searchParams.get("tab"));
  const initialQuery = searchParams.get("q") ?? undefined;

  function handleTabChange(nextValue: unknown) {
    if (
      nextValue !== "report" &&
      nextValue !== "track" &&
      nextValue !== "video"
    ) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", nextValue);
    if (nextValue !== "track") {
      params.delete("q");
    }
    router.replace(`/citizen?${params.toString()}`, { scroll: false });
  }

  function handleTrackTicket(ticketCode: string) {
    const encoded = encodeURIComponent(ticketCode);
    router.push(`/citizen?tab=track&q=${encoded}`);
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="min-h-full gap-0 bg-paper"
    >
      {/* Dedicated Editorial Header Band */}
      <div className="border-b border-border bg-surface">
        <header className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:py-6">
          <div className="min-w-0 space-y-1">
            <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight text-indigo sm:text-3xl">
              Citizen Reporting &amp; Tracking Portal
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-text-muted">
              Submit road damage reports and track existing ticket progress.
            </p>
          </div>

          <TabsList className="relative inline-flex h-auto w-full flex-wrap items-center gap-1 rounded-md border border-border bg-surface-alt p-1 text-text-muted group-data-horizontal/tabs:h-auto sm:w-auto">
            <TabsIndicator className="rounded-sm bg-indigo ring-1 ring-ochre/70 shadow-xs" />
            <TabsTrigger value="report" className={HEADER_TAB_TRIGGER_CLASS}>
              <Camera className="size-3.5" />
              <span>Report Road Damage</span>
            </TabsTrigger>

            <TabsTrigger value="track" className={HEADER_TAB_TRIGGER_CLASS}>
              <Search className="size-3.5" />
              <span>Track My Report</span>
            </TabsTrigger>

            <TabsTrigger value="video" className={HEADER_TAB_TRIGGER_CLASS}>
              <Video className="size-3.5" />
              <span>Video Inspection</span>
            </TabsTrigger>
          </TabsList>
        </header>
      </div>

      {/* Main Content Container */}
      <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:py-7">
        <TabsContent value="report" className="mt-0">
          <ImageReportForm onTrackTicket={handleTrackTicket} />
        </TabsContent>

        <TabsContent value="track" className="mt-0">
          <TicketTracker initialQuery={initialQuery} />
        </TabsContent>

        <TabsContent value="video" className="mt-0">
          <VideoReportForm onTrackTicket={handleTrackTicket} />
        </TabsContent>
      </div>
    </Tabs>
  );
}
