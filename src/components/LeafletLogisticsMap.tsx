import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  CandidateRoute,
  DeliveryOrder,
  ReliefCenter,
  RoadHazard,
  Supplier,
  Vehicle,
} from '../types/resqgrid';

interface MapProps {
  reliefCenters: ReliefCenter[];
  suppliers: Supplier[];
  vehicles: Vehicle[];
  orders: DeliveryOrder[];
  hazards: RoadHazard[];
  extraRoutes?: CandidateRoute[];
  heightClass?: string;
  layers?: {
    centers?: boolean;
    suppliers?: boolean;
    vehicles?: boolean;
    routes?: boolean;
    hazards?: boolean;
  };
  onSelectCoordinates?: (lat: number, lng: number) => void;
}

function makeCircleDivIcon(bg: string, border: string, label: string) {
  return L.divIcon({
    className: 'resq-custom-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};border:2px solid ${border};color:#ffffff;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:600;box-shadow:0 3px 10px rgba(15,23,42,0.22);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function LeafletLogisticsMap({
  reliefCenters,
  suppliers,
  vehicles,
  orders,
  hazards,
  extraRoutes = [],
  heightClass = 'h-[480px]',
  layers = { centers: true, suppliers: true, vehicles: true, routes: true, hazards: true },
  onSelectCoordinates,
}: MapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedBounds = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [16.5062, 80.648],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (onSelectCoordinates) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onSelectCoordinates(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      hasFittedBounds.current = false;
    };
  }, [onSelectCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // 1. Candidate & Active Delivery Routes
    if (layers.routes !== false) {
      for (const order of orders) {
        if (order.status === 'Cancelled' || !order.route.geometry.length) continue;
        const color =
          order.status === 'Delayed' || order.status === 'Failed'
            ? '#DC2626'
            : order.status === 'Delivered — Simulated'
              ? '#059669'
              : '#0284C7';
        const polyline = L.polyline(order.route.geometry, {
          color,
          weight: order.status === 'In Transit — Simulated' ? 4 : 3,
          opacity: order.status === 'Delivered — Simulated' ? 0.5 : 0.85,
          dashArray: order.route.source === 'osrm_fallback_simulated' ? '6 6' : undefined,
        });
        polyline.bindPopup(
          `<div>
            <strong>${escapeHtml(order.orderCode)} — ${escapeHtml(order.status)}</strong><br/>
            ${escapeHtml(order.quantity + ' ' + order.unit)} of ${escapeHtml(order.category)}<br/>
            ${escapeHtml(order.supplierName)} &rarr; ${escapeHtml(order.destinationName)}<br/>
            <span style="color:#475569;font-size:11px;">${order.route.distanceKm} km · ~${order.route.durationMinutes} min · ${order.route.source === 'osrm_live' ? 'OSRM Live' : 'Fallback Simulated'}</span>
          </div>`
        );
        polyline.addTo(group);
      }

      extraRoutes.forEach((route, idx) => {
        if (!route.geometry.length) return;
        const poly = L.polyline(route.geometry, {
          color: idx === 0 ? '#2563EB' : '#0891B2',
          weight: idx === 0 ? 4.5 : 3,
          opacity: idx === 0 ? 0.92 : 0.65,
          dashArray: idx === 0 ? undefined : '7 6',
        });
        poly.bindPopup(
          `<div>
            <strong>${escapeHtml(route.routeLabel)}</strong><br/>
            ${route.distanceKm} km · ~${route.durationMinutes} min<br/>
            <span style="color:#475569;font-size:11px;">${escapeHtml(route.disclaimer)}</span>
          </div>`
        );
        poly.addTo(group);
        route.geometry.forEach((pt) => boundsPoints.push(pt));
      });
    }

    // 2. Road Hazards
    if (layers.hazards !== false) {
      for (const h of hazards) {
        if (!h.active) continue;
        const color = h.severity === 'high' ? '#DC2626' : h.severity === 'medium' ? '#D97706' : '#0284C7';
        const circle = L.circle([h.lat, h.lng], {
          radius: h.radiusMeters,
          color,
          fillColor: color,
          fillOpacity: 0.16,
          weight: 1.5,
        });
        circle.bindPopup(
          `<div>
            <strong style="color:#B91C1C;">Hazard: ${escapeHtml(h.title)}</strong><br/>
            <span>Type: ${escapeHtml(h.hazardType.replace('_', ' '))} · Severity: ${escapeHtml(h.severity)}</span><br/>
            <span style="color:#475569;font-size:11px;">${escapeHtml(h.description)}</span>
          </div>`
        );
        circle.addTo(group);
        boundsPoints.push([h.lat, h.lng]);
      }
    }

    // 3. Relief Centers
    if (layers.centers !== false) {
      for (const center of reliefCenters) {
        const marker = L.marker([center.lat, center.lng], {
          icon: makeCircleDivIcon('#0284C7', '#FFFFFF', 'RC'),
        });
        marker.bindPopup(
          `<div>
            <strong>${escapeHtml(center.name)}</strong> (${escapeHtml(center.code)})<br/>
            Occupancy: ${center.currentOccupancy}/${center.capacity} · Elevation: ${center.elevationMeters}m<br/>
            <span style="color:#475569;font-size:11px;">${escapeHtml(center.address)}</span>
          </div>`
        );
        marker.addTo(group);
        boundsPoints.push([center.lat, center.lng]);
      }
    }

    // 4. Suppliers
    if (layers.suppliers !== false) {
      for (const sup of suppliers) {
        const bg =
          sup.availabilityStatus === 'unavailable'
            ? '#64748B'
            : sup.availabilityStatus === 'limited'
              ? '#D97706'
              : '#059669';
        const marker = L.marker([sup.lat, sup.lng], {
          icon: makeCircleDivIcon(bg, '#FFFFFF', 'SP'),
        });
        marker.bindPopup(
          `<div>
            <strong>${escapeHtml(sup.name)}</strong> (${escapeHtml(sup.code)})<br/>
            Status: ${escapeHtml(sup.availabilityStatus)} · Lead time: ${sup.leadTimeMinutes} min<br/>
            <span style="color:#475569;font-size:11px;">${escapeHtml(sup.address)}</span>
          </div>`
        );
        marker.addTo(group);
        boundsPoints.push([sup.lat, sup.lng]);
      }
    }

    // 5. Simulated Fleet Vehicles
    if (layers.vehicles !== false) {
      for (const veh of vehicles) {
        const bg =
          veh.availability === 'in_transit' || veh.availability === 'assigned'
            ? '#0891B2'
            : veh.availability === 'unavailable' || veh.availability === 'maintenance'
              ? '#DC2626'
              : '#1E293B';
        const marker = L.marker([veh.currentLat, veh.currentLng], {
          icon: makeCircleDivIcon(bg, '#E0F2FE', 'VH'),
        });
        marker.bindPopup(
          `<div>
            <strong>${escapeHtml(veh.vehicleCode)} — ${escapeHtml(veh.name)}</strong><br/>
            ${escapeHtml(veh.vehicleType)} · Cap: ${veh.capacityUnits} units<br/>
            Status: ${escapeHtml(veh.deliveryStatus)}<br/>
            <span style="color:#B45309;font-size:11px;font-weight:600;">SIMULATED POSITION (not live hardware GPS)</span>
          </div>`
        );
        marker.addTo(group);
        boundsPoints.push([veh.currentLat, veh.currentLng]);
      }
    }

    if (!hasFittedBounds.current && boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 12 });
      hasFittedBounds.current = true;
    }
  }, [reliefCenters, suppliers, vehicles, orders, hazards, extraRoutes, layers]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white/90 border-t border-slate-200/70 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
            Relief Center (RC)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            Supplier (SP)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-600 inline-block" />
            Vehicle — Simulated GPS (VH)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
            Road Hazard Zone
          </span>
        </div>
        <span className="font-mono text-[11px] text-amber-700">
          Vehicle movement &amp; hazard overlays are simulated; routes are candidate OSM paths only.
        </span>
      </div>
    </div>
  );
}
