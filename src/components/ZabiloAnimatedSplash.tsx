import React, { useEffect, useState } from 'react';

interface ZabiloAnimatedSplashProps {
  readyToExit: boolean;
  onExitStart?: () => void;
  onComplete: () => void;
}

export const ZabiloAnimatedSplash: React.FC<ZabiloAnimatedSplashProps> = ({
  readyToExit,
  onExitStart,
  onComplete,
}) => {
  const [minDurationDone, setMinDurationDone] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = reducedMotion ? 150 : 1200;
    const timer = window.setTimeout(() => {
      setMinDurationDone(true);
    }, minMs);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!minDurationDone || !readyToExit || isExiting) return;
    setIsExiting(true);
    onExitStart?.();
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 320);
    return () => window.clearTimeout(doneTimer);
  }, [isExiting, minDurationDone, onComplete, onExitStart, readyToExit]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="در حال آماده‌سازی فروشگاه زبیلو"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 select-none text-white transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #22B30E 0%, #189708 56%, #0F6A05 100%)',
      }}
    >
      <div className="h-8" aria-hidden="true" />

      <div className="flex flex-col items-center">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute w-48 h-48 rounded-full bg-white/15 blur-2xl"
          />

          <svg
            viewBox="0 0 220 170"
            className="relative w-44 h-36 sm:w-52 sm:h-40 drop-shadow-[0_12px_28px_rgba(0,0,0,0.16)]"
            aria-hidden="true"
          >
            {/* Tilted Basket Handle */}
            <path
              d="M84 82 L94 34 C97 22 108 16 121 18 L142 22 C154 25 161 36 158 49 L144 95"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="zabilo-splash-handle"
            />

            {/* Grocery Items popping into basket */}
            <g className="zabilo-splash-item-1">
              <ellipse
                cx="78"
                cy="68"
                rx="16"
                ry="32"
                transform="rotate(-24 78 68)"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
              />
              <path
                d="M66 56 L77 61 M71 67 L82 72 M76 78 L87 83"
                stroke="#189708"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </g>

            <g className="zabilo-splash-item-2">
              <rect
                x="97"
                y="43"
                width="26"
                height="48"
                rx="8"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
              />
              <rect
                x="101"
                y="36"
                width="18"
                height="8"
                rx="3"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3"
              />
            </g>

            <g className="zabilo-splash-item-3">
              <path
                d="M126 78 C126 50, 152 46, 155 72 C164 60, 178 68, 171 84 L126 88 Z"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <circle
                cx="132"
                cy="79"
                r="14"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
              />
              <path
                d="M132 63 L135 56"
                stroke="#189708"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            {/* Basket Body & Rim */}
            <g className="zabilo-splash-basket">
              <path
                d="M46 86 H174 L161 138 C158 147 151 152 142 152 H78 C69 152 62 147 59 138 L46 86 Z"
                fill="#FFFFFF"
              />
              <rect
                x="40"
                y="78"
                width="140"
                height="13"
                rx="6.5"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
              />
              {/* Handle Pivot Ring */}
              <circle
                cx="144"
                cy="89"
                r="7.5"
                fill="#FFFFFF"
                stroke="#189708"
                strokeWidth="3.5"
              />
              <circle cx="144" cy="89" r="3" fill="#189708" />

              {/* Iconic Animated Smile */}
              <path
                d="M78 112 C92 132, 128 132, 142 112"
                fill="none"
                stroke="#189708"
                strokeWidth="6.5"
                strokeLinecap="round"
                className="zabilo-splash-smile"
              />
              <circle cx="77" cy="111" r="4.8" fill="#189708" className="zabilo-splash-dot" />
              <circle cx="143" cy="111" r="4.8" fill="#189708" className="zabilo-splash-dot" />
            </g>
          </svg>
        </div>

        <h1 className="zabilo-splash-wordmark text-5xl sm:text-6xl font-black tracking-tight text-white -mt-1">
          زبیلو
        </h1>

        <div className="zabilo-splash-tagline flex items-center gap-3 mt-3 text-xs sm:text-sm font-medium text-white/90">
          <span className="h-[1.5px] w-7 bg-white/55 rounded-full" />
          <span>خرید آسان، تازه و سریع</span>
          <span className="h-[1.5px] w-7 bg-white/55 rounded-full" />
        </div>
      </div>

      <div className="flex flex-col items-center gap-2.5 pb-[calc(var(--zabilo-safe-bottom)+8px)]">
        <div
          aria-hidden="true"
          className="w-28 h-1 rounded-full bg-white/25 overflow-hidden relative"
        >
          <div className="zabilo-splash-sweep absolute inset-y-0 w-12 rounded-full bg-white/90" />
        </div>
      </div>
    </div>
  );
};
