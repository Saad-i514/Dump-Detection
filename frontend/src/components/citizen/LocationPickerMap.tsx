"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

let locationMapInstanceSeq = 0;

export const DEFAULT_CENTER = {
  latitude: 33.6007,
  longitude: 73.0679,
  zoom: 13,
} as const;

const defaultMarkerIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = defaultMarkerIcon;

export interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  mapHeightClassName?: string;
}

function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function MapClickHandler({
  onChange,
}: {
  onChange: (lat: number, lng: number) => void;
}) {
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useMapEvents({
    click(event) {
      if (!isMountedRef.current) return;
      const nextLat = Number(event.latlng.lat.toFixed(6));
      const nextLng = Number(event.latlng.lng.toFixed(6));
      onChange(nextLat, nextLng);
    },
  });
  return null;
}

function MapViewUpdater({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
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

    try {
      const container = map.getContainer();
      if (container && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          scheduleInvalidate();
        });
        observer.observe(container);
      }
    } catch {
      // Ignore if container is unavailable
    }

    window.addEventListener("resize", scheduleInvalidate);

    return () => {
      active = false;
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

    if (!isValidCoordinate(latitude, longitude)) {
      return;
    }

    try {
      const container = map.getContainer();
      if (cancelled || !container || !container.isConnected) {
        return;
      }

      const currentCenter = map.getCenter();
      const latDiff = Math.abs(currentCenter.lat - latitude);
      const lngDiff = Math.abs(currentCenter.lng - longitude);

      if (latDiff > 0.00001 || lngDiff > 0.00001) {
        map.flyTo([latitude, longitude], map.getZoom(), {
          duration: 0.45,
        });
      }
    } catch {
      // Ignore transient Leaflet errors if map is unmounting during fast route transitions
    }

    return () => {
      cancelled = true;
      try {
        map.stop();
      } catch {
        // Map already disposed
      }
    };
  }, [latitude, longitude, map]);

  return null;
}

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
  mapHeightClassName = "h-64 sm:h-72",
}: LocationPickerMapProps) {
  const [mountId, setMountId] = useState<number | null>(null);

  useEffect(() => {
    setMountId(++locationMapInstanceSeq);
    return () => {
      setMountId(null);
    };
  }, []);

  const safeLat = isValidCoordinate(latitude, longitude)
    ? latitude
    : DEFAULT_CENTER.latitude;
  const safeLng = isValidCoordinate(latitude, longitude)
    ? longitude
    : DEFAULT_CENTER.longitude;

  return (
    <div className="relative z-0 overflow-hidden rounded-md border border-border bg-surface shadow-xs">
      {mountId === null ? (
        <div className={`w-full bg-surface-alt ${mapHeightClassName}`} />
      ) : (
        <MapContainer
          key={`location-picker-map-${mountId}`}
          center={[safeLat, safeLng]}
          zoom={DEFAULT_CENTER.zoom}
          scrollWheelZoom
          className={`w-full ${mapHeightClassName}`}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="authority-muted-tiles"
          />
          <MapClickHandler onChange={onChange} />
          <MapViewUpdater latitude={safeLat} longitude={safeLng} />
          <Marker position={[safeLat, safeLng]} icon={defaultMarkerIcon} />
        </MapContainer>
      )}
    </div>
  );
}
