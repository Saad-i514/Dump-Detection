import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Cpu,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { QuickTicketLookup } from "@/components/home/QuickTicketLookup";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const instant = false;

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Snap Photo & Pin GPS",
    description: "Capture road damage with exact coordinates.",
    Icon: Camera,
  },
  {
    step: "02",
    title: "AI Detection & Clustering",
    description: "Score severity and group nearby reports.",
    Icon: Cpu,
  },
  {
    step: "03",
    title: "Prioritized Repair",
    description: "Dispatch crews by priority and track fixes.",
    Icon: Wrench,
  },
] as const;

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 py-5 sm:gap-5 sm:px-6 sm:py-6">
      {/* Editorial Two-Column Hero Section */}
      <section className="relative overflow-hidden rounded-md border border-border bg-surface px-5 py-6 shadow-card sm:px-7 sm:py-7">
        {/* Subtle warm ochre & indigo tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(192,138,45,0.07),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(34,48,90,0.06),transparent_55%)]"
        />

        <div className="relative grid items-center gap-6 lg:grid-cols-12 lg:gap-7">
          {/* Left Column: Badge, Heading, Subtitle & Ticket Lookup */}
          <div className="flex flex-col items-start gap-3.5 text-left lg:col-span-7">
            <div className="animate-hero-1 space-y-2.5">
              <Badge
                variant="outline"
                className="rounded-full border-ochre-border bg-ochre-soft px-3 py-0.5 text-[11px] font-medium text-ochre-fg"
              >
                Civic Infrastructure Intelligence
              </Badge>

              <h1 className="font-heading text-2xl leading-[1.16] font-semibold tracking-tight text-indigo sm:text-3xl lg:text-[2.1rem]">
                AI-Powered Road Damage Detection &amp; Maintenance Prioritization
              </h1>
            </div>

            <p className="animate-hero-2 max-w-lg text-xs leading-relaxed text-text-muted sm:text-sm">
              Connect citizen road reports with automated AI defect scoring so
              municipal teams can prioritize hazards and track repairs live.
            </p>

            <div className="animate-hero-3 w-full pt-0.5">
              <QuickTicketLookup />
              <p className="mt-1.5 text-[11px] text-text-muted">
                Already submitted a report? Enter your ticket code or numeric ID
                to jump straight to its live status.
              </p>
            </div>
          </div>

          {/* Right Column: Road Photo Card with Warm Surface Badges */}
          <div className="animate-hero-media lg:col-span-5">
            <div className="relative overflow-hidden rounded-md border border-border bg-surface shadow-card">
              <Image
                src="/hero-road.jpg"
                alt="Road damage detected by RoadWatch"
                width={735}
                height={490}
                priority
                className="h-48 w-full object-cover sm:h-56 lg:h-[268px]"
              />

              {/* Top-Left Floating Badge: AI Detection */}
              <div className="absolute top-2.5 left-2.5 inline-flex max-w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-full border border-border bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-indigo shadow-xs backdrop-blur-sm">
                <span className="size-2 shrink-0 rounded-full bg-clay" />
                <span className="truncate">
                  AI detected: Pothole - High severity
                </span>
              </div>

              {/* Bottom-Left Floating Badge: Crew Dispatched */}
              <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-indigo shadow-xs backdrop-blur-sm">
                <span className="size-2 shrink-0 rounded-full bg-indigo" />
                <span>Crew dispatched</span>
              </div>

              {/* Bottom-Right Floating Badge: Active Defects */}
              <div className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-indigo shadow-xs backdrop-blur-sm">
                <span className="size-2 shrink-0 rounded-full bg-ochre" />
                <span>7 active defects</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Side-by-Side Portal Cards */}
      <section
        aria-label="Portal selection"
        className="grid gap-4 md:grid-cols-2"
      >
        <div className="group flex flex-col justify-between gap-4 rounded-md border border-border bg-surface p-5 shadow-card transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-ochre-border hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-indigo text-on-dark shadow-xs">
                <Users className="size-4" />
              </div>
              <h2 className="font-heading text-lg font-semibold tracking-tight text-indigo">
                Citizen Reporting Portal
              </h2>
            </div>
            <p className="line-clamp-2 text-xs leading-relaxed text-text-muted sm:text-[13px]">
              Submit road damage photos with GPS pins, review instant AI defect
              detection, and track municipal repair progress in real time.
            </p>
          </div>

          <div>
            <Link
              href="/citizen"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "h-9 w-full justify-between rounded-sm px-4 text-xs font-medium shadow-xs sm:w-auto sm:gap-2.5",
              )}
            >
              <span>Open Citizen Portal</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        <div className="group flex flex-col justify-between gap-4 rounded-md border border-border bg-surface p-5 shadow-card transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-ochre-border hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-ochre-border bg-ochre-soft text-ochre-fg shadow-xs">
                <ShieldCheck className="size-4" />
              </div>
              <h2 className="font-heading text-lg font-semibold tracking-tight text-indigo">
                Authority Control Center
              </h2>
            </div>
            <p className="line-clamp-2 text-xs leading-relaxed text-text-muted sm:text-[13px]">
              Explore the city-wide GIS defect map, triage prioritized repair
              queues, inspect severity analytics, and dispatch field crews.
            </p>
          </div>

          <div>
            <Link
              href="/authority"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "h-9 w-full justify-between rounded-sm px-4 text-xs font-medium sm:w-auto sm:gap-2.5",
              )}
            >
              <span>Open Authority Dashboard</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Slim 3-Column Workflow Strip */}
      <section
        aria-label="How RoadWatch works"
        className="rounded-md border border-border bg-surface px-4 py-4 shadow-card sm:px-5"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-sans text-[11px] font-semibold tracking-wider text-text-muted uppercase">
            End-to-End Maintenance Workflow
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-3 md:gap-0 md:divide-x md:divide-border">
          {PIPELINE_STEPS.map(({ step, title, description, Icon }, idx) => (
            <div
              key={step}
              className={cn(
                "flex items-center gap-3",
                idx === 0 && "md:pr-4",
                idx === 1 && "md:px-4",
                idx === 2 && "md:pl-4",
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-border bg-surface-alt text-indigo">
                <Icon className="size-3.5 text-ochre" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-ochre-fg">
                    {step}
                  </span>
                  <h3 className="font-sans truncate text-xs font-semibold text-indigo">
                    {title}
                  </h3>
                </div>
                <p className="truncate text-[11px] text-text-muted">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
