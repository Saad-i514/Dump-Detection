"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, UserPlus } from "lucide-react";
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

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();

  const nextParam = searchParams.get("next");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    if (!trimmedEmail) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const session = await register({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
      });
      const destination = getSafeRedirectPath(nextParam, session.role);
      router.replace(destination);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Unable to create account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? `/login?next=${encodeURIComponent(nextParam)}`
      : "/login";

  return (
    <Card className="w-full max-w-md border-border bg-card shadow-card">
      <CardHeader className="space-y-1.5 border-b border-border/70 pb-4">
        <CardTitle className="text-lg font-semibold text-foreground">
          Create a Citizen Account
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Register as a RoadWatch citizen reporter to keep your sessions synced
          across devices.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {error && (
          <Alert
            variant="destructive"
            className="border-severity-critical-border bg-severity-critical-bg text-severity-critical-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Registration failed</AlertTitle>
            <AlertDescription className="text-severity-critical-fg/90">
              {error}
            </AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="register-full-name">Full name</Label>
            <Input
              id="register-full-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ayesha Khan"
              disabled={submitting}
              className="h-10 bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email">Email address</Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="citizen@example.com"
              disabled={submitting}
              className="h-10 bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-password">Password</Label>
            <div className="relative">
              <Input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                disabled={submitting}
                className="h-10 bg-white pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-muted-foreground transition-[color,background-color,transform] duration-200 ease-out hover:scale-110 hover:bg-teal-soft hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50 motion-reduce:hover:scale-100"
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
            className="h-10 w-full gap-2 bg-teal text-teal-foreground hover:-translate-y-0.5 hover:bg-teal-hover hover:shadow-button-hover"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <UserPlus className="size-4" />
                <span>Create account</span>
              </>
            )}
          </Button>
        </form>

        <div className="border-t border-border/70 pt-4 text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link
            href={loginHref}
            className="link-underline rounded-sm font-semibold text-teal transition-colors duration-200 hover:text-teal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/50"
          >
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
