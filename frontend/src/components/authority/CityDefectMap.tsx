"use client";

import { useEffect, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DamageTicketResponse } from "@/types/api";

let cityMapInstanceSeq = 0;

export interface CityDefectMapProps {
  tickets: DamageTicketResponse[];
  selectedTicketId?: number | null;
  onSelectTicket: (ticket: DamageTicketResponse) => void;
}

const DEFAULT_CENTER: [number, number] = [33.635, 73.06];
const DEFAULT_ZOOM = 12;

const SEVERITY_COLORS: Record<string, string> = {
  critical: "#991B1B",
  high: "#EA4318",
  medium: "#F59E0B",
  low: "#E6CA19",
};

const LEGEND_ITEMS = [
  { label: "Critical", color: "#991B1B" },
  { label: "High", color: "#EA4318" },
  { label: "Medium", color: "#F59E0B" },
  { label: "Low", color: "#E6CA19" },
] as const;

function getSeverityColor(severity: string): string {
  return SEVERITY_COLORS[severity.toLowerCase()] ?? "#E6CA19";
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function MapFocusSelected({
  tickets,
  selectedTicketId,
}: {
  tickets: DamageTicketResponse[];
  selectedTicketId?: number | null;
}) {
  const map = useMap();

  useEffect(() => {
    let active = true;
    let rafId: number | null = null;
    let observer: ResizeObserver | null = null;

    const safeInvalidate = () => {
      if (!active) return;
      try {
        const container = map.getContainer();
        if (container && container.isConnected) {
          map.invalidateSize({ animate: false });
        }
      } catch {
        // Ignore if map was disposed during rapid route navigation
      }
    };

    const scheduleInvalidate = () => {
      if (!active) return;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        rafId = null;
        safeInvalidate();
      });
    };

    const timer = setTimeout(safeInvalidate, 150);

    try {
      const container = map.getContainer();
      if (container && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          scheduleInvalidate();
        });
        observer.observe(container);
      }
    } catch {
      // Ignore ResizeObserver setup failure if container is unavailable
    }

    window.addEventListener("resize", scheduleInvalidate);

    return () => {
      active = false;
      clearTimeout(timer);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (observer) {
        observer.disconnect();
      }
      window.removeEventListener("resize", scheduleInvalidate);
    };
  }, [map]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedTicketId) return;
    const target = tickets.find((t) => t.id === selectedTicketId);
    if (!target || !isValidLatLng(target.latitude, target.longitude)) return;

    try {
      const container = map.getContainer();
      if (cancelled || !container || !container.isConnected) return;

      map.flyTo(
        [target.latitude, target.longitude],
        Math.max(map.getZoom(), 13),
        { duration: 0.45 },
      );
    } catch {
      // Ignore transient Leaflet errors if map is unmounting
    }

    return () => {
      cancelled = true;
      try {
        map.stop();
      } catch {
        // Map already disposed
      }
    };
  }, [selectedTicketId, tickets, map]);

  return null;
}

export function CityDefectMap({
  tickets,
  selectedTicketId,
  onSelectTicket,
}: CityDefectMapProps) {
  const [mountId, setMountId] = useState<number | null>(null);

  useEffect(() => {
    setMountId(++cityMapInstanceSeq);
    return () => {
      setMountId(null);
    };
  }, []);

  const validTickets = tickets.filter((ticket) =>
    isValidLatLng(ticket.latitude, ticket.longitude),
  );

  return (
    <div className="relative z-0 h-full w-full overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {/* Full-Height Interactive Map Canvas */}
      {mountId === null ? (
        <div className="h-full w-full bg-surface-subtle" />
      ) : (
        <MapContainer
          key={`city-defect-map-${mountId}`}
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="authority-muted-tiles"
          />

          <MapFocusSelected
            tickets={validTickets}
            selectedTicketId={selectedTicketId}
          />

          {validTickets.map((ticket) => {
            const color = getSeverityColor(ticket.severity_level);
            const isSelected = ticket.id === selectedTicketId;

            return (
              <CircleMarker
                key={ticket.id}
                center={[ticket.latitude, ticket.longitude]}
                radius={isSelected ? 12 : 8}
                pathOptions={{
                  color: isSelected ? "#0F1E36" : "#FFFFFF",
                  weight: isSelected ? 3 : 2,
                  fillColor: color,
                  fillOpacity: isSelected ? 0.96 : 0.88,
                }}
              >
                <Popup>
                  <div className="min-w-[220px] space-y-2.5 text-foreground">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-navy">
                        {ticket.ticket_code}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          ticket.severity_level.toLowerCase() === "low"
                            ? "text-navy"
                            : "text-white",
                        )}
                        style={{ backgroundColor: color }}
                      >
                        {ticket.severity_level}
                      </span>
                    </div>

                    <div className="space-y-0.5 text-xs">
                      <p className="font-semibold text-foreground">
                        {ticket.primary_class_code} —{" "}
                        {ticket.primary_class_name}
                      </p>
                      <p className="text-muted-foreground">
                        Status:{" "}
                        <span className="font-medium text-foreground">
                          {ticket.status}
                        </span>
                      </p>
                      <p className="line-clamp-2 text-muted-foreground">
                        {ticket.road_name ||
                          `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectTicket(ticket)}
                      className="w-full rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-teal hover:text-teal-foreground"
                    >
                      View Ticket Details
                    </button>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      )}

      {/* Top-Right Floating Pin Counter Overlay */}
      <div className="pointer-events-none absolute top-3 right-3 z-[500] inline-flex items-center gap-1.5 rounded-full border border-border/90 bg-white/92 px-3 py-1 font-mono text-xs font-semibold text-navy shadow-card backdrop-blur-sm">
        <MapPin className="size-3.5 text-teal" />
        <span>
          {validTickets.length} {validTickets.length === 1 ? "pin" : "pins"}
        </span>
      </div>

      {/* Bottom-Left Floating Severity Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-2.5 rounded-full border border-border/90 bg-white/92 px-3 py-1.5 text-[11px] font-medium text-navy shadow-card backdrop-blur-sm">
        {LEGEND_ITEMS.map(({ label, color }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span
              className="size-2 shrink-0 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
