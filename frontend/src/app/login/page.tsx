import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function LoginFormFallback() {
  return <Skeleton className="h-[380px] w-full max-w-md rounded-xl" />;
}

export default function LoginPage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Sign In"
        subtitle="Authenticate to access municipal repair controls or manage your citizen reports"
      />
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:py-14">
        <Suspense fallback={<LoginFormFallback />}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
