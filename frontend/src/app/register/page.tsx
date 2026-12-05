import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function RegisterFormFallback() {
  return <Skeleton className="h-[440px] w-full max-w-md rounded-xl" />;
}

export default function RegisterPage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Register Citizen Account"
        subtitle="Create a free citizen account to submit and track road damage reports"
      />
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:py-14">
        <Suspense fallback={<RegisterFormFallback />}>
          <RegisterForm />
        </Suspense>
      </div>
    </div>
  );
}
