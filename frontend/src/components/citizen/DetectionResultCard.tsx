"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Info,
  MapPin,
  RotateCcw,
  Users,
} from "lucide-react";
import { AnnotatedImageViewer } from "@/components/shared/AnnotatedImageViewer";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/shared/StatusBadges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resolveMediaUrl } from "@/lib/api";
import type { ImageReportResultResponse } from "@/types/api";

export interface DetectionResultCardProps {
  result: ImageReportResultResponse;
  localPreviewUrl: string | null;
  onReset: () => void;
  onTrackTicket: (ticketCode: string) => void;
}

export function DetectionResultCard({
  result,
  localPreviewUrl,
  onReset,
  onTrackTicket,
}: DetectionResultCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCode(ticketCode: string) {
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  // Case A: No damage detected or no ticket returned
  if (!result.damage_detected || !result.ticket) {
    return (
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="space-y-3">
          <Alert className="border-blue-200 bg-blue-50 text-blue-950">
            <Info className="size-4 text-blue-700" />
            <AlertTitle>No Road Damage Detected</AlertTitle>
            <AlertDescription className="text-blue-900">
              {result.message}
            </AlertDescription>
          </Alert>
        </CardHeader>
        <CardContent className="space-y-5">
          {localPreviewUrl && (
            <div className="flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={localPreviewUrl}
                alt="Uploaded road photo"
                className="mx-auto block h-auto max-h-[460px] w-auto max-w-full object-contain"
              />
            </div>
          )}

          <div>
            <Button
              type="button"
              size="lg"
              onClick={onReset}
              className="gap-2"
            >
              <RotateCcw className="size-4" />
              <span>Try Another Photo</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Case B: Damage detected and ticket created/updated
  const { ticket, detections } = result;
  const displayImageUrl =
    localPreviewUrl || resolveMediaUrl(ticket.before_image_url) || "";

  return (
    <div className="space-y-6">
      {/* Annotated Image + Detected Items Card */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                <CheckCircle2 className="size-5 text-emerald-600" />
                <span>AI Damage Detection Results</span>
              </CardTitle>
              <CardDescription>{result.message}</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          <AnnotatedImageViewer
            imageUrl={displayImageUrl}
            detections={detections}
            alt={`Detected road damage for ${ticket.ticket_code}`}
          />

          {detections.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Detected Defects ({detections.length})
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {detections.map((det, idx) => (
                  <div
                    key={`${det.code}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: det.severity_hex || "#EF4444",
                          }}
                        />
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {det.code}
                        </span>
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {det.class_name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Confidence:{" "}
                        <span className="font-mono font-medium text-slate-800">
                          {Math.round(det.confidence * 100)}%
                        </span>{" "}
                        &middot; Severity Score:{" "}
                        <span className="font-mono font-medium text-slate-800">
                          {det.severity_score.toFixed(2)}
                        </span>
                      </p>
                    </div>
                    <SeverityBadge severity={det.severity_level} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ticket Confirmation Summary Card */}
      <Card className="border-emerald-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
                Ticket Confirmed
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <CardTitle className="font-mono text-2xl font-bold text-slate-900">
                  {ticket.ticket_code}
                </CardTitle>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyCode(ticket.ticket_code)}
                  className="h-8 gap-1.5 bg-white text-xs"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ticket.status} />
              <SeverityBadge severity={ticket.severity_level} />
              <PriorityBadge priority={ticket.priority} />
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* Conditional Geo-Cluster Notice (Strictly only when report_count > 1) */}
          {ticket.report_count > 1 && (
            <Alert className="border-blue-200 bg-blue-50 text-blue-950">
              <Users className="size-4 text-blue-700" />
              <AlertTitle>Nearby Report Cluster Matched</AlertTitle>
              <AlertDescription className="text-blue-900">
                Merged with existing nearby report (&lt;20m). Total reports on
                this defect: {ticket.report_count}
              </AlertDescription>
            </Alert>
          )}

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="text-xs text-slate-500">Priority Score</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-slate-900">
                {ticket.priority_score}
              </dd>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="flex items-center gap-1 text-xs text-slate-500">
                <MapPin className="size-3.5" />
                <span>Location</span>
              </dt>
              <dd className="mt-1 space-y-0.5 text-sm font-medium text-slate-900">
                {ticket.road_name && <p>{ticket.road_name}</p>}
                <p className="font-mono text-xs text-slate-600">
                  {ticket.latitude.toFixed(6)}, {ticket.longitude.toFixed(6)}
                </p>
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              type="button"
              size="lg"
              onClick={() => onTrackTicket(ticket.ticket_code)}
              className="gap-2"
            >
              <span>Track Repair Status</span>
              <ArrowRight className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onReset}
              className="gap-2 bg-white"
            >
              <RotateCcw className="size-4" />
              <span>Submit Another Report</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
