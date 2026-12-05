import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { isValidCoordinatePair, toPersianDigits } from '../lib/storeLogic';

interface AddressMapPickerProps {
  lat?: number;
  lng?: number;
  onChangeLocation: (coords: { lat: number; lng: number }) => void;
  onAddressSuggested?: (suggestion: { city?: string; addressLine?: string }) => void;
}

const DEFAULT_CENTER: [number, number] = [35.6892, 51.389];

function createZabiloPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'zabilo-map-pin-wrapper',
    html: `<div style="width:36px;height:44px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 6px rgba(15,123,51,0.35));">
      <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 0C7.611 0 0 7.611 0 17C0 29.75 17 42 17 42C17 42 34 29.75 34 17C34 7.611 26.389 0 17 0Z" fill="#0F7B33"/>
        <circle cx="17" cy="17" r="7" fill="white"/>
        <circle cx="17" cy="17" r="3.5" fill="#0F7B33"/>
      </svg>
    </div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 42],
  });
}

export const AddressMapPicker: React.FC<AddressMapPickerProps> = ({
  lat,
  lng,
  onChangeLocation,
  onAddressSuggested,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChangeLocation);
  const onSuggestRef = useRef(onAddressSuggested);

  onChangeRef.current = onChangeLocation;
  onSuggestRef.current = onAddressSuggested;

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [mapNotice, setMapNotice] = useState(
    'نقطه تحویل را روی نقشه لمس کنید یا نشانگر را جابه‌جا نمایید.'
  );

  const reverseGeocode = async (nextLat: number, nextLng: number) => {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${nextLat}&lon=${nextLng}&accept-language=fa`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );
      window.clearTimeout(timeout);
      if (!res.ok) return;
      const data = (await res.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          county?: string;
          state?: string;
          suburb?: string;
          neighbourhood?: string;
          road?: string;
        };
      };
      const addr = data.address;
      if (!addr) return;
      const city = addr.city || addr.town || addr.village || addr.county || addr.state || '';
      const parts = [addr.suburb || addr.neighbourhood, addr.road].filter(Boolean);
      const addressLine = parts.join('، ');
      if (city || addressLine) {
        onSuggestRef.current?.({
          city: city || undefined,
          addressLine: addressLine || undefined,
        });
      }
    } catch {
      // Optional reverse geocode; coordinates remain exact
    }
  };

  const moveMarkerTo = (nextLat: number, nextLng: number, zoom = 16, suggest = true) => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (map && marker) {
      marker.setLatLng([nextLat, nextLng]);
      map.setView([nextLat, nextLng], Math.max(map.getZoom(), zoom), { animate: true });
    }
    onChangeRef.current({ lat: nextLat, lng: nextLng });
    if (suggest) {
      void reverseGeocode(nextLat, nextLng);
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const hasInitial = isValidCoordinatePair(lat, lng);
    const startCenter: [number, number] = hasInitial
      ? [Number(lat), Number(lng)]
      : DEFAULT_CENTER;

    const map = L.map(el, {
      center: startCenter,
      zoom: hasInitial ? 16 : 13,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    const marker = L.marker(startCenter, {
      draggable: true,
      icon: createZabiloPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current({ lat: pos.lat, lng: pos.lng });
      setMapNotice('موقعیت دقیق تحویل روی نقشه ثبت شد.');
      void reverseGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      setMapNotice('موقعیت دقیق تحویل روی نقشه ثبت شد.');
      void reverseGeocode(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once per modal mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUseCurrentLocation = () => {
    const nativeBridge = (
      window as unknown as {
        ZabiloNativeSms?: { requestLocationPermission?: () => void };
      }
    ).ZabiloNativeSms;
    try {
      nativeBridge?.requestLocationPermission?.();
    } catch {
      // Ignore optional native permission helper
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapNotice('موقعیت‌یاب دستگاه در دسترس نیست؛ نقطه را مستقیم روی نقشه لمس کنید.');
      return;
    }

    setIsLocating(true);
    setMapNotice('در حال دریافت موقعیت فعلی شما...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        moveMarkerTo(pos.coords.latitude, pos.coords.longitude, 17, true);
        setMapNotice('موقعیت فعلی شما روی نقشه ثبت شد.');
      },
      () => {
        setIsLocating(false);
        setMapNotice('دسترسی به موقعیت‌یاب فعال نیست؛ می‌توانید نقطه دقیق را روی نقشه انتخاب کنید.');
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 }
    );
  };

  const handleSearchArea = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&countrycodes=ir&accept-language=fa&limit=1`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );
      window.clearTimeout(timeout);
      if (!res.ok) {
        setMapNotice('جستجوی محدوده با خطا روبه‌رو شد؛ نقشه را به صورت دستی جابه‌جا کنید.');
        return;
      }
      const list = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = list?.[0];
      const nextLat = Number(first?.lat);
      const nextLng = Number(first?.lon);
      if (isValidCoordinatePair(nextLat, nextLng)) {
        moveMarkerTo(nextLat, nextLng, 15, true);
        setMapNotice('نقشه به محدوده انتخابی منتقل شد. جای دقیق پلاک را لمس کنید.');
      } else {
        setMapNotice('محدوده موردنظر یافت نشد؛ نام شهر یا خیابان دیگری بنویسید.');
      }
    } catch {
      setMapNotice('اتصال اینترنت برای جستجوی نقشه برقرار نیست؛ می‌توانید دستی روی نقشه انتخاب کنید.');
    } finally {
      setIsSearching(false);
    }
  };

  const hasSelected = isValidCoordinatePair(lat, lng);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearchArea();
              }
            }}
            placeholder="جستجوی شهر، محله یا خیابان..."
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 focus:outline-none focus:border-[#0F7B33] focus:bg-white"
          />
          <button
            type="button"
            disabled={isSearching}
            onClick={() => void handleSearchArea()}
            aria-label="جستجوی موقعیت روی نقشه"
            className="absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#0F7B33] hover:bg-[#E9F5EC]"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={isLocating}
          onClick={handleUseCurrentLocation}
          className="h-10 px-3 rounded-xl bg-[#EBF7EE] text-[#0F7B33] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 hover:bg-[#DCEFE2] disabled:opacity-60 transition"
        >
          <LocateFixed className={`w-4 h-4 ${isLocating ? 'animate-pulse' : ''}`} />
          <span>موقعیت فعلی</span>
        </button>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#EFF7F1]">
        <div
          ref={containerRef}
          aria-label="نقشه انتخاب موقعیت تحویل"
          className="w-full h-52 sm:h-56"
        />
        <div className="bg-white/95 backdrop-blur-xs border-t border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0 text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-[#0F7B33] shrink-0" />
            <span className="truncate">{mapNotice}</span>
          </div>
          {hasSelected && (
            <span
              dir="ltr"
              className="text-[10px] font-bold text-[#0F7B33] tabular-nums shrink-0"
            >
              {toPersianDigits(Number(lat).toFixed(4))},{' '}
              {toPersianDigits(Number(lng).toFixed(4))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
