import { Suspense } from "react";
import { CitizenPortalTabs } from "@/components/citizen/CitizenPortalTabs";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function CitizenTabsFallback() {
  return (
    <div className="min-h-full bg-paper">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-indigo sm:text-3xl">
              Citizen Reporting &amp; Tracking Portal
            </h1>
            <p className="text-sm text-text-muted">
              Submit road damage reports and track existing ticket progress.
            </p>
          </div>
          <Skeleton className="h-10 w-full rounded-md sm:w-96" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:py-7">
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-[520px] w-full rounded-md lg:col-span-5" />
          <Skeleton className="h-[520px] w-full rounded-md lg:col-span-7" />
        </div>
      </div>
    </div>
  );
}

export default function CitizenPortalPage() {
  return (
    <Suspense fallback={<CitizenTabsFallback />}>
      <CitizenPortalTabs />
    </Suspense>
  );
}
