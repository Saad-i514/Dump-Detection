"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, createOfficial } from "@/lib/api";
import type { AuthUser } from "@/types/api";

interface CreateOfficialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateOfficialDialog({
  open,
  onOpenChange,
}: CreateOfficialDialogProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOfficial, setCreatedOfficial] = useState<AuthUser | null>(null);

  function resetFormFields() {
    setFullName("");
    setEmail("");
    setDepartment("");
    setPassword("");
    setShowPassword(false);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (submitting && !nextOpen) {
      return;
    }
    if (!nextOpen) {
      resetFormFields();
      setError(null);
      setCreatedOfficial(null);
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setCreatedOfficial(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedDepartment = department.trim();

    if (trimmedName.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    if (!trimmedEmail) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6 || password.length > 72) {
      setError("Password must be between 6 and 72 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOfficial({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        department: trimmedDepartment || null,
      });
      setCreatedOfficial(created);
      resetFormFields();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Unable to create official account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ShieldCheck className="size-4 text-teal" />
            <span>Add Official Account</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Provision a new municipal OFFICIAL account with access to the
            Authority Control Center and ticket status updates.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert
            variant="destructive"
            className="border-severity-critical-border bg-severity-critical-bg text-severity-critical-fg"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>Could not create official</AlertTitle>
            <AlertDescription className="text-severity-critical-fg/90">
              {error}
            </AlertDescription>
          </Alert>
        )}

        {createdOfficial && (
          <Alert className="border-status-resolved-border bg-status-resolved-bg text-status-resolved-fg">
            <CheckCircle2 className="size-4 text-status-resolved-fg" />
            <AlertTitle>Official account created</AlertTitle>
            <AlertDescription className="text-status-resolved-fg/90">
              Created <span className="font-semibold">{createdOfficial.full_name}</span>{" "}
              ({createdOfficial.email})
              {createdOfficial.department
                ? ` — ${createdOfficial.department}`
                : ""}
              . They can sign in immediately with the password you set.
            </AlertDescription>
          </Alert>
        )}

        <form id="create-official-form" onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="official-full-name">Full name</Label>
            <Input
              id="official-full-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Inspector Bilal Ahmed"
              disabled={submitting}
              className="h-10 bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="official-email">Email address</Label>
            <Input
              id="official-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="official@rda.gov.pk"
              disabled={submitting}
              className="h-10 bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="official-department">
              Department <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="official-department"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. RDA Rawalpindi"
              disabled={submitting}
              className="h-10 bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="official-password">Password</Label>
            <div className="relative">
              <Input
                id="official-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 to 72 characters"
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
        </form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            {createdOfficial ? "Done" : "Cancel"}
          </Button>
          <Button
            type="submit"
            form="create-official-form"
            disabled={submitting}
            className="gap-1.5 bg-teal text-teal-foreground hover:bg-teal-hover"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Creating...</span>
              </>
            ) : (
              <>
                <UserPlus className="size-4" />
                <span>Create Official</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
