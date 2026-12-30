"use client";

import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { LiveDriver } from "@/actions/tracking";

/** Google's encoded polyline format, as the booking's planned route is stored. */
export function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0, shift = 0, byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

const COLOURS: Record<LiveDriver["state"], string> = { on_trip: "#38d9f8", assigned: "#a78bfa", available: "#7be8a4", offline: "#8b90a8" };
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");

interface LiveMapProps {
  drivers: LiveDriver[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** The route the selected driver actually took. */
  trail: [number, number][] | null;
  labels: { recenter: string; pickup: string; drop: string; lastKnown: string; noPositions: string; mapLabel: string };
}

/**
 * Drivers at their latest reported position. Colour shows what they are doing; a dashed ring
 * means the position is out of date. Only positions the phones actually reported are drawn.
 */
export function LiveMap({ drivers, selected, onSelect, trail, labels }: LiveMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const overlay = useRef<LayerGroup | null>(null);
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      leaflet.current = L;
      map.current = L.map(box.current, { zoomControl: true, attributionControl: true, preferCanvas: true }).setView([11.1271, 78.6569], 7); // Tamil Nadu
      // OpenStreetMap tiles, fetched and cached by this portal's server (see app/api/tiles), so a
      // browser that strips the Referer can no longer get the map blocked.
      L.tileLayer("/api/tiles/{z}/{x}/{y}", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map.current);
      overlay.current = L.layerGroup().addTo(map.current);
      setReady(true);
    });
    const current = markers.current;
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      current.clear();
    };
  }, []);

  // Markers: moved in place on each refresh rather than redrawn.
  useEffect(() => {
    const L = leaflet.current, m = map.current;
    if (!ready || !L || !m) return;
    const seen = new Set<string>();
    for (const driver of drivers) {
      if (!driver.location) continue;
      seen.add(driver.id);
      const { lat, lng, heading } = driver.location;
      const stale = driver.freshness === "stale" || driver.freshness === "lost";
      const colour = COLOURS[driver.state];
      const arrow = heading != null && driver.state !== "offline"
        ? `<span style="position:absolute;left:50%;top:-9px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:9px solid ${colour};transform:translateX(-50%) rotate(${heading}deg);transform-origin:50% 25px"></span>` : "";
      const html = `<div style="position:relative;width:34px;height:34px">${arrow}<div style="width:34px;height:34px;border-radius:999px;display:grid;place-items:center;font:600 12px system-ui;color:#0b0f24;background:${colour};${driver.state === "offline" ? "opacity:.6;" : ""}box-shadow:0 0 0 3px ${driver.id === selected ? "#fff" : "rgba(11,15,36,.85)"}${stale ? `,0 0 0 6px rgba(255,184,107,.9)` : ""};${stale ? "outline:2px dashed #ffb86b;outline-offset:5px;" : ""}">${escape(initials(driver.name))}</div></div>`;
      const icon = L.divIcon({ html, className: "", iconSize: [34, 34], iconAnchor: [17, 17] });
      const title = `${driver.name}${driver.vehicle?.registration ? ` · ${driver.vehicle.registration}` : ""}${driver.state === "offline" ? ` · ${labels.lastKnown}` : ""}`;
      let marker = markers.current.get(driver.id);
      if (marker) {
        marker.setLatLng([lat, lng]);
        marker.setIcon(icon);
        marker.options.title = title;
        marker.setTooltipContent(escape(title));
      } else {
        marker = L.marker([lat, lng], { icon, title, keyboard: true, riseOnHover: true }).addTo(m);
        marker.bindTooltip(escape(title), { direction: "top", offset: [0, -18] });
        marker.on("click", () => select.current(driver.id));
        markers.current.set(driver.id, marker);
      }
      marker.setZIndexOffset(driver.id === selected ? 1000 : driver.state === "offline" ? -100 : 0);
    }
    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    if (!fitted.current && seen.size > 0) {
      fitted.current = true;
      const bounds = L.latLngBounds([...markers.current.values()].map((marker) => marker.getLatLng()));
      m.fitBounds(bounds.pad(0.25), { maxZoom: 14 });
    }
  }, [drivers, selected, ready, labels.lastKnown]);

  // The selected driver's trip: pickup, drop, planned route, and the route actually taken.
  const chosen = drivers.find((driver) => driver.id === selected) ?? null;
  const trip = chosen?.trip ?? null;
  const tripKey = trip ? `${trip.id}:${trip.polyline?.length ?? 0}` : "";
  useEffect(() => {
    const L = leaflet.current, layer = overlay.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    if (trip?.polyline) L.polyline(decodePolyline(trip.polyline), { color: "#a78bfa", weight: 4, opacity: 0.7, dashArray: "8 8" }).addTo(layer);
    if (trail && trail.length > 1) L.polyline(trail, { color: "#ffb86b", weight: 4, opacity: 0.9 }).addTo(layer);
    const pin = (point: [number, number], colour: string, label: string) =>
      L.circleMarker(point, { radius: 9, color: "#0b0f24", weight: 3, fillColor: colour, fillOpacity: 1 }).bindTooltip(label).addTo(layer);
    if (trip?.pickup_point) pin(trip.pickup_point, "#7be8a4", `${labels.pickup}: ${trip.pickup}`);
    if (trip?.drop_point) pin(trip.drop_point, "#ff6b7a", `${labels.drop}: ${trip.drop}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redrawn when the trip or the trail changes, not on every refresh
  }, [ready, tripKey, trail, labels.pickup, labels.drop]);

  // Bring the selected driver into view.
  useEffect(() => {
    const m = map.current;
    const marker = selected ? markers.current.get(selected) : null;
    if (ready && m && marker) m.panTo(marker.getLatLng(), { animate: true });
  }, [selected, ready]);

  function recenter() {
    const L = leaflet.current, m = map.current;
    if (!L || !m || markers.current.size === 0) return;
    m.fitBounds(L.latLngBounds([...markers.current.values()].map((marker) => marker.getLatLng())).pad(0.25), { maxZoom: 14 });
  }

  const anyPosition = drivers.some((driver) => driver.location);
  return (
    <div className="relative">
      <div ref={box} role="application" aria-label={labels.mapLabel} className="live-map h-[min(62vh,40rem)] min-h-[22rem] w-full overflow-hidden rounded-2xl border border-line bg-[#151a36]" />
      <button type="button" onClick={recenter} className="button button-quiet absolute top-3 right-3 z-[500] !min-h-10 bg-ink/90">{labels.recenter}</button>
      {ready && !anyPosition && (
        <p className="pointer-events-none absolute inset-x-0 bottom-4 z-[500] mx-auto w-fit max-w-[90%] rounded-full bg-ink/90 px-4 py-2 text-center text-sm text-muted">{labels.noPositions}</p>
      )}
    </div>
  );
}
