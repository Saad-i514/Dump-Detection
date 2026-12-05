import { Suspense } from "react";
import { CitizenPortalTabs } from "@/components/citizen/CitizenPortalTabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function CitizenTabsFallback() {
  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Citizen Reporting & Tracking Portal"
        subtitle="Submit road damage reports and track existing ticket progress."
        actions={
          <Skeleton className="h-9 w-72 rounded-full bg-white/10 sm:w-96" />
        }
      />
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-5 sm:px-5">
        <Skeleton className="h-56 w-full rounded-2xl" />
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
