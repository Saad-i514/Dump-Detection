"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Camera, Search, Video } from "lucide-react";
import { ImageReportForm } from "@/components/citizen/ImageReportForm";
import { TicketTracker } from "@/components/citizen/TicketTracker";
import { VideoReportForm } from "@/components/citizen/VideoReportForm";
import { PageHeader } from "@/components/layout/PageHeader";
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
  "relative z-10 h-auto flex-1 cursor-pointer gap-1.5 rounded-full border-0 bg-transparent px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-[color,background-color,transform] duration-200 ease-out hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-1 focus-visible:ring-offset-navy active:scale-[0.96] motion-reduce:active:scale-100 data-active:bg-transparent data-active:text-white data-active:shadow-none data-active:hover:bg-transparent [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-110 motion-reduce:hover:[&_svg]:scale-100 sm:flex-none";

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
      className="min-h-full gap-0 bg-background"
    >
      <PageHeader
        title="Citizen Reporting & Tracking Portal"
        subtitle="Submit road damage reports and track existing ticket progress."
        actions={
          <TabsList className="relative inline-flex h-auto w-full flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-white/10 p-1 text-slate-200 group-data-horizontal/tabs:h-auto sm:w-auto sm:rounded-full">
            <TabsIndicator className="rounded-full bg-teal ring-1 ring-white/25" />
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
        }
      />

      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-5 sm:px-5">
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
