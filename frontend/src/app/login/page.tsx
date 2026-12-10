import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { Skeleton } from "@/components/ui/skeleton";

export const instant = false;

function LoginFormFallback() {
  return <Skeleton className="h-[380px] w-full max-w-md rounded-md" />;
}

export default function LoginPage() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center bg-paper px-4 pt-10 pb-14 sm:px-6 sm:pt-14">
      <div className="mb-7 w-full max-w-md space-y-2 text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-indigo sm:text-4xl">
          Sign In
        </h1>
        <p className="text-sm leading-relaxed text-text-muted">
          Authenticate to access municipal repair controls or manage your citizen
          reports
        </p>
      </div>
      <Suspense fallback={<LoginFormFallback />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
