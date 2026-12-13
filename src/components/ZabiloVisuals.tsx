import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { sanitizeAvatarValue, toPersianDigits } from '../lib/storeLogic';

export const ZabiloLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex flex-col items-center select-none">
      <svg
        viewBox="0 0 180 120"
        className={compact ? 'w-28 h-20' : 'w-40 h-28'}
        aria-label="لوگوی زبیلو"
      >
        {/* Handle */}
        <path
          d="M52 58 C52 24, 128 24, 128 58"
          fill="none"
          stroke="#0F7B33"
          strokeWidth="9"
          strokeLinecap="round"
        />
        {/* Baguette */}
        <ellipse
          cx="65"
          cy="44"
          rx="12"
          ry="24"
          transform="rotate(-22 65 44)"
          fill="#FFFFFF"
          stroke="#0F7B33"
          strokeWidth="4"
        />
        <path d="M56 36 L66 40 M60 46 L70 50" stroke="#0F7B33" strokeWidth="3" strokeLinecap="round" />
        {/* Milk Bottle */}
        <rect
          x="79"
          y="26"
          width="22"
          height="38"
          rx="6"
          fill="#FFFFFF"
          stroke="#0F7B33"
          strokeWidth="4"
        />
        <rect x="83" y="21" width="14" height="7" rx="2" fill="#0F7B33" />
        {/* Greens & Tomato */}
        <path
          d="M104 42 C104 26, 124 26, 122 48"
          fill="#E8F5EC"
          stroke="#0F7B33"
          strokeWidth="3.5"
        />
        <circle cx="107" cy="52" r="11" fill="#FFFFFF" stroke="#0F7B33" strokeWidth="3.5" />
        {/* Basket Body */}
        <path
          d="M36 58 H144 L133 102 C131 109 125 113 118 113 H62 C55 113 49 109 47 102 L36 58 Z"
          fill="#0F7B33"
        />
        <rect x="31" y="53" width="118" height="9" rx="4.5" fill="#0F7B33" />
        {/* Smile */}
        <path
          d="M66 78 C76 94, 104 94, 114 78"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="65" cy="77" r="3.5" fill="#FFFFFF" />
        <circle cx="115" cy="77" r="3.5" fill="#FFFFFF" />
      </svg>

      <div className="flex items-center gap-1 -mt-1">
        <span
          className={`font-extrabold tracking-tight text-[#0F7B33] ${
            compact ? 'text-3xl' : 'text-4xl'
          }`}
        >
          زبیلو
        </span>
      </div>
      <div className="flex items-center gap-2.5 mt-1 text-xs font-medium text-[#186A34]">
        <span className="h-[1.5px] w-6 bg-[#0F7B33]/50 rounded-full" />
        <span>خرید آسان، تازه و سریع</span>
        <span className="h-[1.5px] w-6 bg-[#0F7B33]/50 rounded-full" />
      </div>
    </div>
  );
};

export const ZabiloBasketBadgeIcon: React.FC<{
  count: number;
  onClick?: () => void;
  ariaLabel?: string;
}> = ({ count, onClick, ariaLabel = 'باز کردن زنبیل خرید' }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="relative inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-slate-200/80 text-[#0F7B33] hover:bg-[#EFF7F1] hover:border-[#0F7B33]/40 active:scale-95 transition"
    >
      <svg viewBox="0 0 36 36" className="w-6 h-6" aria-hidden="true">
        <path
          d="M10 15 C10 8, 26 8, 26 15"
          fill="none"
          stroke="#0F7B33"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M5 15 H31 L28 28 C27.5 30 26 31 24 31 H12 C10 31 8.5 30 8 28 L5 15 Z"
          fill="#0F7B33"
        />
        <path
          d="M13 20 V26 M18 20 V26 M23 20 V26"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {count > 0 && (
        <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F7B33] text-white text-[9px] font-black flex items-center justify-center tabular-nums shadow-xs">
          {toPersianDigits(count)}
        </span>
      )}
    </button>
  );
};

export const UserAvatarGraphic: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  avatar?: string;
  alt?: string;
}> = ({ size = 'sm', avatar, alt = 'تصویر پروفایل کاربر' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeAvatar = sanitizeAvatarValue(avatar);

  useEffect(() => {
    setImgFailed(false);
  }, [safeAvatar]);

  const dim =
    size === 'lg' ? 'w-20 h-20' : size === 'md' ? 'w-14 h-14' : 'w-11 h-11';

  const isCustomPhoto =
    safeAvatar !== '' && !safeAvatar.startsWith('preset:') && !imgFailed;

  if (isCustomPhoto) {
    return (
      <div
        className={`${dim} rounded-full bg-[#E3F2E7] border-2 border-white shadow-sm overflow-hidden shrink-0`}
      >
        <img
          src={safeAvatar}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const preset = safeAvatar.startsWith('preset:') ? safeAvatar : 'preset:emerald';

  return (
    <div
      className={`${dim} rounded-full border-2 border-white shadow-sm flex items-center justify-center overflow-hidden shrink-0`}
    >
      {preset === 'preset:basket' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E8F5EC" />
          <path d="M22 30 C22 18, 42 18, 42 30" fill="none" stroke="#0F7B33" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M16 30 H48 L44 48 C43.5 50 41.5 51 39 51 H25 C22.5 51 20.5 50 20 48 L16 30 Z" fill="#0F7B33" />
          <path d="M25 38 C28 43, 36 43, 39 38" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      ) : preset === 'preset:farmer' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          <circle cx="32" cy="27" r="10.5" fill="#F2C6A0" />
          <ellipse cx="32" cy="18" rx="17" ry="4" fill="#D97706" />
          <path d="M22 17 C23 10, 41 10, 42 17 Z" fill="#F59E0B" />
          <path d="M15 58 C17 44, 47 44, 49 58 Z" fill="#15803D" />
        </svg>
      ) : preset === 'preset:chef' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <circle cx="32" cy="29" r="10" fill="#F5CBA7" />
          <path d="M21 21 C18 15, 25 10, 32 12 C39 10, 46 15, 43 21 Z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
          <rect x="23" y="20" width="18" height="4" rx="2" fill="#FFFFFF" />
          <path d="M15 58 C17 44, 47 44, 49 58 Z" fill="#0369A1" />
        </svg>
      ) : preset === 'preset:olive' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#ECFDF5" />
          <circle cx="32" cy="24" r="11" fill="#E6B89C" />
          <path d="M20 23 C20 12, 44 12, 44 25 C41 19, 23 19, 20 23 Z" fill="#1E293B" />
          <path d="M14 58 C15 43, 49 43, 50 58 Z" fill="#047857" />
          <circle cx="32" cy="49" r="3" fill="#A7F3D0" />
        </svg>
      ) : preset === 'preset:leaf' ? (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#DCFCE7" />
          <path d="M18 44 C18 24, 34 16, 48 16 C48 32, 40 46, 22 46 Z" fill="#16A34A" />
          <path d="M20 46 C28 36, 36 28, 46 18" fill="none" stroke="#DCFCE7" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E3F2E7" />
          <circle cx="32" cy="24" r="11" fill="#F2C6A0" />
          <path
            d="M21 22 C21 13, 43 13, 43 22 C41 17, 23 17, 21 22 Z"
            fill="#2B2F2C"
          />
          <path d="M14 58 C15 43, 49 43, 50 58 Z" fill="#2A6D43" />
        </svg>
      )}
    </div>
  );
};

export const ProductVisual: React.FC<{
  image?: string;
  visualKey: string;
  name: string;
  className?: string;
}> = ({ image, visualKey, name, className = 'w-full h-full' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  if (image && !imgFailed) {
    return (
      <img
        src={image}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain p-1`}
        loading="lazy"
      />
    );
  }

  // Crisp bespoke SVG illustrations for products without external photography
  return (
    <div
      className={`${className} flex items-center justify-center bg-[#F9FCFA] rounded-xl p-2`}
      role="img"
      aria-label={name}
    >
      {visualKey === 'bread' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <ellipse cx="40" cy="42" rx="30" ry="18" fill="#E5A24B" stroke="#B77526" strokeWidth="2.5" />
          <path d="M22 36 Q40 30 58 36 M20 44 Q40 38 60 44" stroke="#B77526" strokeWidth="2.2" fill="none" />
          <circle cx="32" cy="33" r="1.4" fill="#FFF3D6" />
          <circle cx="44" cy="39" r="1.4" fill="#FFF3D6" />
          <circle cx="50" cy="33" r="1.4" fill="#FFF3D6" />
        </svg>
      ) : visualKey === 'yogurt' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <path d="M20 26 H60 L54 62 H26 Z" fill="#F4F8FB" stroke="#2D74B3" strokeWidth="2.5" />
          <rect x="17" y="19" width="46" height="8" rx="4" fill="#2D74B3" />
          <rect x="27" y="34" width="26" height="16" rx="4" fill="#DCEBFB" />
        </svg>
      ) : visualKey === 'potato' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <ellipse cx="32" cy="46" rx="18" ry="13" fill="#DDB26C" stroke="#AE823E" strokeWidth="2" />
          <ellipse cx="48" cy="38" rx="16" ry="12" fill="#E7BE7A" stroke="#AE823E" strokeWidth="2" />
          <circle cx="28" cy="45" r="1.5" fill="#8D642B" />
          <circle cx="51" cy="36" r="1.5" fill="#8D642B" />
        </svg>
      ) : visualKey === 'banana' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <path
            d="M18 52 C32 62, 58 50, 62 22 C54 34, 34 44, 18 52 Z"
            fill="#F7D038"
            stroke="#C59C15"
            strokeWidth="2.5"
          />
          <path
            d="M24 44 C36 52, 54 42, 58 20"
            fill="none"
            stroke="#DFB31D"
            strokeWidth="3"
          />
        </svg>
      ) : visualKey === 'milk_carton' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <path d="M25 25 L40 14 L55 25 V66 H25 Z" fill="#FFFFFF" stroke="#235AA6" strokeWidth="2.5" />
          <rect x="25" y="34" width="30" height="20" fill="#235AA6" />
          <circle cx="40" cy="44" r="6" fill="#FFFFFF" />
        </svg>
      ) : visualKey === 'tomato_paste' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <rect x="23" y="18" width="34" height="46" rx="4" fill="#D93B2B" stroke="#9B2115" strokeWidth="2.5" />
          <rect x="23" y="28" width="34" height="22" fill="#FBEAEA" />
          <circle cx="40" cy="39" r="7" fill="#D93B2B" />
        </svg>
      ) : visualKey === 'detergent' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <rect x="24" y="24" width="32" height="42" rx="8" fill="#1E88E5" stroke="#1565C0" strokeWidth="2.5" />
          <rect x="33" y="14" width="14" height="10" rx="2" fill="#E53935" />
          <circle cx="40" cy="45" r="9" fill="#FFFFFF" opacity="0.9" />
        </svg>
      ) : visualKey === 'juice' ? (
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <rect x="25" y="22" width="30" height="44" rx="5" fill="#FF9800" stroke="#E65100" strokeWidth="2.5" />
          <circle cx="40" cy="44" r="8" fill="#FFE082" />
          <rect x="34" y="14" width="12" height="8" rx="2" fill="#2E7D32" />
        </svg>
      ) : (
        <Package className="w-10 h-10 text-[#0F7B33]/60" />
      )}
    </div>
  );
};

export const CategoryVisual: React.FC<{
  visualKey: string;
  image?: string;
  name?: string;
  size?: 'sm' | 'md';
}> = ({ visualKey, image, name, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  if (image && !imgFailed) {
    const imgCls = size === 'sm' ? 'w-11 h-11' : 'w-12 h-12';
    return (
      <img
        src={image}
        alt={name || visualKey}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${imgCls} rounded-xl object-cover`}
        loading="lazy"
      />
    );
  }

  const cls = size === 'sm' ? 'w-9 h-9' : 'w-12 h-12';
  switch (visualKey) {
    case 'dairy':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="13" y="10" width="14" height="28" rx="4" fill="#F0F7FF" stroke="#3B82F6" strokeWidth="2" />
          <rect x="16" y="7" width="8" height="4" rx="1.5" fill="#3B82F6" />
          <path d="M24 27 L38 22 L38 36 L24 36 Z" fill="#FCD34D" stroke="#D97706" strokeWidth="1.8" />
        </svg>
      );
    case 'fruits':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="27" r="12" fill="#EF4444" />
          <path d="M24 15 C24 10, 30 9, 32 12 C28 15, 25 15, 24 15 Z" fill="#16A34A" />
          <circle cx="20" cy="23" r="2.5" fill="#FCA5A5" opacity="0.6" />
        </svg>
      );
    case 'protein':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <ellipse cx="24" cy="25" rx="14" ry="10" fill="#DC2626" />
          <ellipse cx="24" cy="24" rx="11" ry="7" fill="#F87171" />
          <circle cx="19" cy="24" r="3" fill="#FEF2F2" />
        </svg>
      );
    case 'beverages':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="19" y="10" width="12" height="28" rx="4" fill="#F59E0B" />
          <rect x="21" y="7" width="8" height="4" rx="1.5" fill="#0F7B33" />
          <rect x="13" y="21" width="10" height="17" rx="2" fill="#0284C7" />
        </svg>
      );
    case 'bread':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <ellipse cx="24" cy="25" rx="16" ry="9" fill="#D97706" />
          <path d="M14 23 L19 27 M22 22 L27 26 M30 23 L35 27" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'snacks':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="21" cy="26" r="10" fill="#D97706" />
          <circle cx="30" cy="22" r="8" fill="#F59E0B" />
          <circle cx="18" cy="24" r="1.5" fill="#78350F" />
          <circle cx="23" cy="29" r="1.5" fill="#78350F" />
          <circle cx="31" cy="21" r="1.5" fill="#78350F" />
        </svg>
      );
    case 'personal':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="15" y="14" width="10" height="24" rx="3" fill="#A78BFA" />
          <rect x="26" y="18" width="9" height="20" rx="3" fill="#C4B5FD" />
        </svg>
      );
    case 'cleaning':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path d="M20 16 H28 L31 38 H17 Z" fill="#38BDF8" />
          <rect x="19" y="10" width="10" height="5" rx="2" fill="#0F7B33" />
          <rect x="27" y="28" width="10" height="8" rx="2" fill="#FACC15" />
        </svg>
      );
    case 'canned':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="13" y="15" width="22" height="22" rx="4" fill="#DC2626" />
          <rect x="13" y="21" width="22" height="10" fill="#FEF2F2" />
          <ellipse cx="24" cy="15" rx="11" ry="3" fill="#D1D5DB" />
        </svg>
      );
    case 'baby':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="18" y="17" width="12" height="21" rx="4" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
          <path d="M21 17 L24 10 L27 17 Z" fill="#F59E0B" />
        </svg>
      );
    case 'nuts':
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <ellipse cx="20" cy="26" rx="8" ry="6" fill="#B45309" />
          <ellipse cx="29" cy="24" rx="8" ry="6" fill="#D97706" />
          <ellipse cx="24" cy="31" rx="7" ry="5" fill="#92400E" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="14" y="12" width="20" height="24" rx="4" fill="#F59E0B" />
          <circle cx="24" cy="23" r="5" fill="#FEF3C7" />
        </svg>
      );
  }
};

export const DeliveryScooterGraphic: React.FC = () => (
  <svg viewBox="0 0 120 80" className="w-28 h-20 shrink-0" aria-hidden="true">
    <circle cx="30" cy="62" r="10" fill="#1F2937" />
    <circle cx="30" cy="62" r="5" fill="#E5E7EB" />
    <circle cx="88" cy="62" r="10" fill="#1F2937" />
    <circle cx="88" cy="62" r="5" fill="#E5E7EB" />
    <path
      d="M25 56 H68 L78 36 H88 L94 58 H74"
      fill="none"
      stroke="#0F7B33"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="18" y="24" width="26" height="20" rx="4" fill="#0F7B33" />
    <text x="31" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="bold">
      زبیلو
    </text>
    <circle cx="63" cy="22" r="7" fill="#13843A" />
    <path d="M56 32 L68 32 L64 49 H54 Z" fill="#13843A" />
  </svg>
);
