import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, LocateFixed, MapPin, Navigation, RefreshCw } from 'lucide-react';
import {
  calculateDistanceMeters,
  estimateCourierEtaMinutes,
  formatCourierEtaLabelFa,
  formatDistanceLabelFa,
  formatTrackingAgeLabelFa,
  isValidCoordinatePair,
  type OrderTrackingSnapshot,
} from '../lib/storeLogic';
import { fetchOrderLiveTracking } from '../lib/zabiloApi';

interface LiveCourierTrackingCardProps {
  orderId: string;
  wpOrderId?: number;
  fallbackCourierName?: string;
}

const DEFAULT_FALLBACK_CENTER: [number, number] = [35.6892, 51.389];

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'zabilo-track-dest-icon',
    html: `<div style="width:32px;height:40px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(15,123,51,0.35));">
      <svg width="30" height="38" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 0C7.611 0 0 7.611 0 17C0 29.75 17 42 17 42C17 42 34 29.75 34 17C34 7.611 26.389 0 17 0Z" fill="#0F7B33"/>
        <circle cx="17" cy="17" r="7" fill="white"/>
        <circle cx="17" cy="17" r="3.5" fill="#0F7B33"/>
      </svg>
    </div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 38],
  });
}

function createCourierIcon(heading?: number | null, stale = false): L.DivIcon {
  const rotation = typeof heading === 'number' && Number.isFinite(heading) ? heading : 0;
  const bg = stale ? '#D97706' : '#1D63B8';
  const ring = stale ? 'rgba(217,119,6,0.22)' : 'rgba(29,99,184,0.24)';
  return L.divIcon({
    className: 'zabilo-track-courier-icon',
    html: `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;inset:0;border-radius:9999px;background:${ring};"></div>
      <div style="width:28px;height:28px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;transform:rotate(${rotation}deg);transition:transform 0.35s ease;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
        </svg>
      </div>
    </div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

export const LiveCourierTrackingCard: React.FC<LiveCourierTrackingCardProps> = ({
  orderId,
  wpOrderId,
  fallbackCourierName,
}) => {
  const [snapshot, setSnapshot] = useState<OrderTrackingSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const courierMarkerRef = useRef<L.Marker | null>(null);
  const didInitialFitRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);

  const loadTracking = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      try {
        const next = await fetchOrderLiveTracking({ orderId, wpOrderId });
        setSnapshot(next);
        if (next.ok && !next.active) {
          stoppedRef.current = true;
        }
      } finally {
        setIsLoading(false);
        if (manual) setIsRefreshing(false);
      }
    },
    [orderId, wpOrderId]
  );

  useEffect(() => {
    stoppedRef.current = false;
    didInitialFitRef.current = false;
    void loadTracking(false);

    const scheduleNext = () => {
      if (stoppedRef.current) return;
      const delay = Math.max(5000, Math.min(15000, snapshot?.pollIntervalMs || 6000));
      pollTimerRef.current = window.setTimeout(async () => {
        if (document.visibilityState === 'visible' && !stoppedRef.current) {
          await loadTracking(false);
        }
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !stoppedRef.current) {
        void loadTracking(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stoppedRef.current = true;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadTracking]);

  const hasDest = Boolean(
    snapshot?.destination &&
      isValidCoordinatePair(snapshot.destination.lat, snapshot.destination.lng)
  );
  const hasCourierLoc = Boolean(
    snapshot?.location &&
      isValidCoordinatePair(snapshot.location.lat, snapshot.location.lng)
  );

  const distanceMeters = useMemo(() => {
    if (!hasDest || !hasCourierLoc || !snapshot?.destination || !snapshot?.location) return null;
    return calculateDistanceMeters(snapshot.location, snapshot.destination);
  }, [hasDest, hasCourierLoc, snapshot?.destination, snapshot?.location]);

  const distanceLabel = useMemo(
    () => (distanceMeters !== null ? formatDistanceLabelFa(distanceMeters) : ''),
    [distanceMeters]
  );

  const etaLabel = useMemo(() => {
    if (distanceMeters === null || !snapshot?.active) return '';
    const mins = estimateCourierEtaMinutes(distanceMeters, snapshot.location?.speed ?? null);
    return formatCourierEtaLabelFa(mins, distanceMeters);
  }, [distanceMeters, snapshot?.active, snapshot?.location?.speed]);

  const fitMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const pts: L.LatLngExpression[] = [];
    if (hasDest && snapshot?.destination) {
      pts.push([snapshot.destination.lat, snapshot.destination.lng]);
    }
    if (hasCourierLoc && snapshot?.location) {
      pts.push([snapshot.location.lat, snapshot.location.lng]);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: true });
    }
  }, [hasDest, hasCourierLoc, snapshot?.destination, snapshot?.location]);

  // Initialize Leaflet map lazily once we have at least one valid coordinate
  useEffect(() => {
    if (!containerRef.current) return;
    if (!hasDest && !hasCourierLoc) return;

    if (!mapRef.current) {
      const initialCenter: [number, number] =
        hasCourierLoc && snapshot?.location
          ? [snapshot.location.lat, snapshot.location.lng]
          : hasDest && snapshot?.destination
            ? [snapshot.destination.lat, snapshot.destination.lng]
            : DEFAULT_FALLBACK_CENTER;

      const map = L.map(containerRef.current, {
        center: initialCenter,
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      mapRef.current = map;
      window.setTimeout(() => map.invalidateSize(), 120);
    }

    const map = mapRef.current;
    if (hasDest && snapshot?.destination) {
      const ll: [number, number] = [snapshot.destination.lat, snapshot.destination.lng];
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker(ll, { icon: createDestinationIcon() }).addTo(map);
      } else {
        destMarkerRef.current.setLatLng(ll);
      }
    }

    if (hasCourierLoc && snapshot?.location) {
      const ll: [number, number] = [snapshot.location.lat, snapshot.location.lng];
      const icon = createCourierIcon(snapshot.location.heading, snapshot.location.stale);
      if (!courierMarkerRef.current) {
        courierMarkerRef.current = L.marker(ll, { icon }).addTo(map);
      } else {
        courierMarkerRef.current.setLatLng(ll);
        courierMarkerRef.current.setIcon(icon);
      }
    }

    if (!didInitialFitRef.current && (hasDest || hasCourierLoc)) {
      didInitialFitRef.current = true;
      fitMarkers();
    }
  }, [hasDest, hasCourierLoc, snapshot?.destination, snapshot?.location, fitMarkers]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        destMarkerRef.current = null;
        courierMarkerRef.current = null;
      }
    };
  }, []);

  const courierName = snapshot?.courier?.name || fallbackCourierName || 'پیک زبیلو';
  const loc = snapshot?.location;
  const statusInfo = (() => {
    if (isLoading) {
      return { text: 'در حال دریافت موقعیت پیک...', dot: 'bg-slate-400 animate-pulse', badge: 'text-slate-600 bg-slate-100' };
    }
    if (snapshot && !snapshot.ok) {
      return {
        text: snapshot.message || 'موقعیت زنده فعلاً در دسترس نیست.',
        dot: 'bg-amber-500',
        badge: 'text-amber-800 bg-amber-50',
      };
    }
    if (snapshot?.ok && !snapshot.active) {
      return { text: 'وضعیت ارسال به‌روز شد.', dot: 'bg-[#0F7B33]', badge: 'text-[#0F7B33] bg-[#E9F5EC]' };
    }
    if (loc && !loc.stale) {
      return {
        text: `موقعیت زنده • ${formatTrackingAgeLabelFa(loc.ageSeconds)}`,
        dot: 'bg-[#0F7B33] animate-pulse',
        badge: 'text-[#0F7B33] bg-[#E9F5EC]',
      };
    }
    if (loc && loc.stale) {
      return {
        text: `آخرین موقعیت • ${formatTrackingAgeLabelFa(loc.ageSeconds)}`,
        dot: 'bg-amber-500',
        badge: 'text-amber-800 bg-amber-50',
      };
    }
    return {
      text: `${courierName} حرکت کرده • در انتظار ارسال لوکیشن زنده`,
      dot: 'bg-[#1D63B8] animate-pulse',
      badge: 'text-[#1D4E89] bg-[#EBF4FF]',
    };
  })();

  return (
    <div
      data-testid="live-courier-tracking-card"
      data-no-swipe-back="true"
      className="rounded-2xl border border-[#C6DCF9] bg-[#F5F9FF] p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold min-w-0 truncate ${statusInfo.badge}`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`} />
          <span className="truncate">{statusInfo.text}</span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {(hasDest || hasCourierLoc) && (
            <button
              type="button"
              onClick={fitMarkers}
              aria-label="تنظیم نمای نقشه"
              className="w-7 h-7 rounded-lg bg-white border border-[#D4E4FC] text-[#1D63B8] flex items-center justify-center hover:bg-[#EBF4FF] transition"
            >
              <LocateFixed className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadTracking(true)}
            disabled={isRefreshing}
            aria-label="به‌روزرسانی موقعیت پیک"
            className="w-7 h-7 rounded-lg bg-white border border-[#D4E4FC] text-[#1D63B8] flex items-center justify-center hover:bg-[#EBF4FF] disabled:opacity-60 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {snapshot?.active && (etaLabel || distanceLabel) && (
        <div
          data-testid="live-courier-eta-strip"
          className="grid grid-cols-2 gap-1.5"
        >
          {etaLabel && (
            <div
              className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 min-w-0 ${
                loc?.stale
                  ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                  : 'bg-white border-[#D4E4FC] text-[#143D6B]'
              }`}
            >
              <Clock
                className={`w-4 h-4 shrink-0 ${loc?.stale ? 'text-amber-600' : 'text-[#0F7B33]'}`}
              />
              <div className="min-w-0 leading-tight">
                <p className="text-[10px] font-medium text-slate-500 truncate">
                  {loc?.stale ? 'آخرین برآورد رسیدن' : 'زمان تقریبی رسیدن'}
                </p>
                <p className="text-[12px] font-extrabold tabular-nums truncate mt-0.5">
                  {etaLabel}
                </p>
              </div>
            </div>
          )}
          {distanceLabel && (
            <div className="rounded-xl border border-[#D4E4FC] bg-white px-2.5 py-2 flex items-center gap-2 min-w-0 text-[#143D6B]">
              <Navigation className="w-4 h-4 shrink-0 text-[#1D63B8]" />
              <div className="min-w-0 leading-tight">
                <p className="text-[10px] font-medium text-slate-500 truncate">
                  {loc?.stale ? 'آخرین فاصله' : 'فاصله تا شما'}
                </p>
                <p className="text-[12px] font-extrabold tabular-nums truncate mt-0.5">
                  {distanceLabel}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {hasDest || hasCourierLoc ? (
        <div className="relative h-48 rounded-xl overflow-hidden border border-[#D4E4FC] bg-slate-100">
          <div ref={containerRef} className="w-full h-full z-0" />
          <div className="pointer-events-none absolute bottom-2 right-2 z-10 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/95 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-[#0F7B33] shadow-2xs">
              <MapPin className="w-3 h-3" />
              مقصد شما
            </span>
            {hasCourierLoc && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/95 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-[#1D63B8] shadow-2xs">
                <Navigation className="w-3 h-3" />
                پیک
              </span>
            )}
          </div>
        </div>
      ) : (
        !isLoading && (
          <div className="rounded-xl bg-white/80 border border-[#D4E4FC] px-3 py-3 text-[11px] text-slate-600 text-center">
            به محض دریافت اولین مختصات از گوشی پیک، موقعیت او روی نقشه نمایش داده می‌شود.
          </div>
        )
      )}

      <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] text-slate-500">
        <span>{etaLabel ? 'برآورد تقریبی بدون احتساب ترافیک' : ''}</span>
        <span dir="ltr">© OpenStreetMap</span>
      </div>
    </div>
  );
};
