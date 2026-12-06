'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

type Point = { lat: number; lng: number };

// A drawn pin (no image files: Leaflet's default marker images break under bundlers).
const pinIcon = L.divIcon({
  className: '',
  html: '<span style="display:block;width:28px;height:28px;border-radius:50% 50% 50% 0;background:#0B5D3B;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:rotate(-45deg)"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

/** OpenStreetMap with one draggable pin; tapping the map moves the pin there (spec FR-6, E8). */
export function PinMap({ center, pin, onPin, label = 'Map: drag the pin to the exact spot' }: { center: Point; pin: Point | null; onPin: (p: Point) => void; label?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const onPinRef = useRef(onPin);
  useEffect(() => {
    onPinRef.current = onPin;
  }, [onPin]);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { center: [center.lat, center.lng], zoom: 16 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => onPinRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; later centre changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.setView([center.lat, center.lng]);
  }, [center.lat, center.lng]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = L.marker([pin.lat, pin.lng], { draggable: true, icon: pinIcon, keyboard: true, title: 'Your door' }).addTo(m);
      marker.current.on('dragend', () => {
        const p = marker.current!.getLatLng();
        onPinRef.current({ lat: p.lat, lng: p.lng });
      });
    } else marker.current.setLatLng([pin.lat, pin.lng]);
  }, [pin]);

  // `isolate` keeps Leaflet's internal z-indexes (400+) inside the map, so overlays such as the
  // new-order alert and dialogs always cover it.
  return <div ref={el} role="application" aria-label={label} className="relative isolate z-0 h-72 w-full overflow-hidden rounded-2xl border border-line" />;
}
