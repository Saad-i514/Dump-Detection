"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";

function getSafeRedirectPath(nextParam: string | null, role: string): string {
  if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
    return nextParam;
  }
  return role.toUpperCase() === "OFFICIAL" ? "/authority" : "/citizen";
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const nextParam = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const session = await login({ email: trimmedEmail, password });
      const destination = getSafeRedirectPath(nextParam, session.role);
      router.replace(destination);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Unable to sign in. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const registerHref =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? `/register?next=${encodeURIComponent(nextParam)}`
      : "/register";

  return (
    <Card className="w-full max-w-md border-border bg-surface shadow-card">
      <CardHeader className="space-y-1.5 border-b border-border pb-4">
        <CardTitle className="font-heading text-lg font-semibold text-indigo">
          Sign in to RoadWatch
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed text-text-muted">
          Municipal officials sign in to access the Authority Command Dashboard.
          Citizens can also sign in or report publicly without an account.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {error && (
          <Alert
            variant="destructive"
            className="border-clay-border bg-clay-soft text-clay-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Sign in failed</AlertTitle>
            <AlertDescription className="text-clay-fg/90">
              {error}
            </AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email address</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="official@rda.gov.pk"
              disabled={submitting}
              className="h-10 bg-surface"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">Password</Label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={submitting}
                className="h-10 bg-surface pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-sm p-1 text-text-muted transition-colors duration-180 hover:bg-surface-alt hover:text-indigo focus-visible:outline-none"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="h-10 w-full gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </Button>
        </form>

        <div className="border-t border-border pt-4 text-center text-xs text-text-muted">
          Need a citizen account?{" "}
          <Link
            href={registerHref}
            className="link-underline rounded-sm font-semibold text-indigo transition-colors duration-180 hover:text-ochre-fg focus-visible:outline-none"
          >
            Create an account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
