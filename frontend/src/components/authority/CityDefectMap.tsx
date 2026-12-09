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
import type { DamageTicketResponse } from "@/types/api";

let cityMapInstanceSeq = 0;

export interface CityDefectMapProps {
  tickets: DamageTicketResponse[];
  selectedTicketId?: number | null;
  onSelectTicket: (ticket: DamageTicketResponse) => void;
}

const DEFAULT_CENTER: [number, number] = [33.635, 73.06];
const DEFAULT_ZOOM = 12;

const CLASS_COLORS: Record<string, string> = {
  D40: "#A75B41", // Earthy Clay — Pothole
  D20: "#C08A2D", // Muted Ochre — Alligator Crack
  D10: "#22305A", // Deep Indigo — Transverse Crack
  D00: "#5D6E96", // Lighter indigo/slate tint — Longitudinal Crack
};

const LEGEND_ITEMS = [
  { code: "D40", label: "D40 Pothole", color: "#A75B41" },
  { code: "D20", label: "D20 Alligator", color: "#C08A2D" },
  { code: "D10", label: "D10 Transverse", color: "#22305A" },
  { code: "D00", label: "D00 Longitudinal", color: "#5D6E96" },
] as const;

function getClassColor(classCode: string): string {
  return CLASS_COLORS[classCode?.toUpperCase()] ?? "#5D6E96";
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
    <div className="relative z-0 h-full w-full overflow-hidden rounded-md border border-border bg-surface shadow-card">
      {/* Full-Height Interactive Map Canvas */}
      {mountId === null ? (
        <div className="h-full w-full bg-surface-alt" />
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
            const color = getClassColor(ticket.primary_class_code);
            const isSelected = ticket.id === selectedTicketId;
            const isOchre = ticket.primary_class_code?.toUpperCase() === "D20";

            return (
              <CircleMarker
                key={ticket.id}
                center={[ticket.latitude, ticket.longitude]}
                radius={isSelected ? 12 : 8}
                pathOptions={{
                  color: isSelected ? "#22305A" : "#FCFAF6",
                  weight: isSelected ? 3 : 2,
                  fillColor: color,
                  fillOpacity: isSelected ? 0.96 : 0.9,
                }}
              >
                <Popup>
                  <div className="min-w-[220px] space-y-2.5 text-charcoal">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-indigo">
                        {ticket.ticket_code}
                      </span>
                      <span
                        className={
                          isOchre
                            ? "rounded-full border border-ochre-border bg-ochre-soft px-2 py-0.5 text-[10px] font-semibold text-ochre-fg"
                            : "rounded-full px-2 py-0.5 text-[10px] font-semibold text-on-dark"
                        }
                        style={isOchre ? undefined : { backgroundColor: color }}
                      >
                        {ticket.primary_class_code} · {ticket.severity_level}
                      </span>
                    </div>

                    <div className="space-y-0.5 text-xs">
                      <p className="font-semibold text-charcoal">
                        {ticket.primary_class_code} —{" "}
                        {ticket.primary_class_name}
                      </p>
                      <p className="text-text-muted">
                        Status:{" "}
                        <span className="font-medium text-charcoal">
                          {ticket.status}
                        </span>
                      </p>
                      <p className="line-clamp-2 text-text-muted">
                        {ticket.road_name ||
                          `${ticket.latitude.toFixed(5)}, ${ticket.longitude.toFixed(5)}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectTicket(ticket)}
                      className="w-full cursor-pointer rounded-sm bg-indigo px-3 py-1.5 text-xs font-medium text-on-dark transition-colors hover:bg-indigo-hover focus-visible:outline-none active:bg-indigo-active"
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
      <div className="pointer-events-none absolute top-3 right-3 z-[500] inline-flex items-center gap-1.5 rounded-md border border-border bg-surface/95 px-3 py-1.5 font-mono text-xs font-semibold text-indigo shadow-card backdrop-blur-sm">
        <MapPin className="size-3.5 text-ochre" />
        <span>
          {validTickets.length} {validTickets.length === 1 ? "pin" : "pins"}
        </span>
      </div>

      {/* Bottom-Left Floating Damage Class Legend Overlay */}
      <div className="pointer-events-none absolute right-3 bottom-7 left-3 z-[500] flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-surface/95 px-3 py-2 text-[11px] font-medium text-indigo shadow-card backdrop-blur-sm sm:right-auto sm:bottom-3">
        {LEGEND_ITEMS.map(({ code, label, color }) => (
          <div key={code} className="flex items-center gap-1.5">
            <span
              className="size-2.5 shrink-0 rounded-full ring-1 ring-indigo/15"
              style={{ backgroundColor: color }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
