import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function RegisterFormFallback() {
  return <Skeleton className="h-[440px] w-full max-w-md rounded-md" />;
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center bg-paper px-4 pt-10 pb-14 sm:px-6 sm:pt-14">
      <div className="mb-7 w-full max-w-md space-y-2 text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-indigo sm:text-4xl">
          Register Citizen Account
        </h1>
        <p className="text-sm leading-relaxed text-text-muted">
          Create a free citizen account to submit and track road damage reports
        </p>
      </div>
      <Suspense fallback={<RegisterFormFallback />}>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
