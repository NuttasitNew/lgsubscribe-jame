import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * @why Decorative winter shapes for the promotion page. All are aria-hidden and drawn here, so the page keeps its own look instead of reusing LG's artwork or logo.
 */
type DecorProps = { className?: string };

/**
 * [left %, top %, size px, opacity, blur px, drift delay s]
 * @why Fixed positions keep server and client markup identical. Sizes are in px so flakes stay round at any hero width.
 */
const flakes = [
  [4, 8, 6, 0.9, 0, 0], [11, 52, 3, 0.6, 0, 2.1], [16, 22, 4, 0.75, 0, 4.3], [22, 74, 8, 0.5, 2, 1.2],
  [28, 38, 3, 0.7, 0, 3.4], [33, 12, 5, 0.85, 0, 5.6], [39, 64, 4, 0.6, 0, 0.8], [44, 30, 10, 0.35, 3, 2.7],
  [49, 82, 3, 0.7, 0, 4.9], [53, 6, 4, 0.8, 0, 1.6], [57, 46, 6, 0.55, 1, 3.8], [61, 70, 3, 0.75, 0, 0.4],
  [65, 18, 5, 0.85, 0, 5.1], [69, 58, 9, 0.4, 2.5, 2.3], [73, 34, 3, 0.7, 0, 4.1], [77, 86, 5, 0.65, 0, 1.9],
  [81, 10, 4, 0.8, 0, 3.2], [85, 50, 7, 0.5, 1.5, 0.6], [89, 26, 3, 0.75, 0, 4.6], [93, 66, 5, 0.7, 0, 2.9],
  [97, 14, 4, 0.8, 0, 5.4], [8, 34, 4, 0.7, 0, 3.6], [19, 92, 3, 0.6, 0, 1.1], [36, 88, 5, 0.55, 0, 4.4],
  [47, 54, 3, 0.65, 0, 0.2], [59, 92, 4, 0.6, 0, 2.5], [71, 4, 3, 0.85, 0, 3.9], [83, 74, 3, 0.6, 0, 5.8],
  [2, 70, 5, 0.6, 1, 4.8], [25, 4, 3, 0.8, 0, 0.9], [42, 76, 3, 0.6, 0, 3.1], [95, 40, 6, 0.5, 1.5, 1.4],
] as const;

/** [left %, top %, size px, rotate deg] six-point crystals like the poster's. */
const crystals = [
  [2, 3, 18, 10], [44, 4, 14, -15], [54, 24, 20, 20], [97, 4, 24, 0], [56, 58, 14, 30], [52, 86, 16, -20],
] as const;

/** [left %, top %, size px] small gold twinkles. */
const sparkles = [
  [24, 16, 10], [48, 10, 8], [62, 36, 12], [86, 8, 9], [38, 46, 7], [97, 56, 8],
] as const;

/**
 * Round snowflakes in three depths, drifting down gently (still under prefers-reduced-motion).
 * Colour follows `currentColor`.
 */
export function Snowfall({ className, crystal = false }: DecorProps & { crystal?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none overflow-hidden", className)}>
      {flakes.map(([x, y, size, opacity, blur, delay]) => (
        <span
          key={`${x}-${y}`}
          className="snow-drift absolute rounded-full bg-current"
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              width: size,
              height: size,
              opacity,
              filter: blur ? `blur(${blur}px)` : undefined,
              animationDelay: `-${delay}s`,
              animationDuration: `${7 + (size % 4) * 1.5}s`,
            } as CSSProperties
          }
        />
      ))}
      {crystal &&
        crystals.map(([x, y, size, rotate]) => (
          <SnowCrystal
            key={`c-${x}-${y}`}
            className="absolute text-white/70"
            style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, transform: `rotate(${rotate}deg)` }}
          />
        ))}
      {crystal &&
        sparkles.map(([x, y, size]) => (
          <svg
            key={`s-${x}-${y}`}
            viewBox="0 0 20 20"
            className="snow-twinkle absolute text-amber-200"
            style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDelay: `-${x % 5}s` }}
          >
            <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill="currentColor" />
          </svg>
        ))}
    </div>
  );
}

function SnowCrystal({ className, style }: DecorProps & { style?: CSSProperties }) {
  return (
    <svg viewBox="-12 -12 24 24" className={className} style={style} focusable="false">
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none">
        {[0, 60, 120].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 -11 V11" />
            <path d="M0 -7 L-3 -10 M0 -7 L3 -10 M0 7 L-3 10 M0 7 L3 10" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** [x, ground y, scale] */
const pines = [
  [70, 196, 1], [118, 204, 0.7], [190, 192, 0.85], [1230, 190, 0.9], [1290, 200, 0.65], [1365, 186, 1.05],
] as const;

/**
 * @why Snowy peaks, a soft horizon glow, snow-laden pines and drifts along the hero's bottom edge, echoing the December poster's winter scene.
 */
export function WinterHills({ className }: DecorProps) {
  return (
    <svg viewBox="0 0 1440 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id="hill-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c3b3e6" />
          <stop offset="1" stopColor="#e6d4ef" />
        </linearGradient>
        <linearGradient id="hill-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9d8bd2" />
          <stop offset="1" stopColor="#cdb9e6" />
        </linearGradient>
        <linearGradient id="snow-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fdf2f4" />
        </linearGradient>
        <radialGradient id="horizon-glow" cx="0.5" cy="1" r="0.6">
          <stop offset="0" stopColor="#ffe3ef" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffe3ef" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="40" width="1440" height="200" fill="url(#horizon-glow)" />

      <path d="M300 170 L420 92 L500 140 L600 80 L720 150 L840 96 L940 150 L1080 104 L1180 170 Z" fill="url(#hill-far)" opacity="0.8" />
      <path d="M600 80 L630 100 L616 104 L600 96 L584 106 L572 98 Z M840 96 L866 113 L852 116 L840 110 L826 118 L816 111 Z" fill="#ffffff" opacity="0.85" />

      <path d="M0 170 L130 82 L210 130 L350 48 L480 128 L560 100 L680 180 L0 240 Z" fill="url(#hill-near)" />
      <path d="M350 48 L480 128 L420 132 L370 90 Z M130 82 L210 130 L170 128 L140 100 Z" fill="#7f6cc0" opacity="0.35" />
      <path d="M130 82 L160 102 L148 108 L134 98 L120 108 L108 102 L104 100 Z" fill="#ffffff" />
      <path d="M350 48 L390 74 L376 80 L362 70 L348 82 L334 72 L318 68 Z" fill="#ffffff" />

      <path d="M760 180 L900 74 L990 130 L1120 56 L1250 132 L1330 96 L1440 140 L1440 240 L760 240 Z" fill="url(#hill-near)" />
      <path d="M1120 56 L1250 132 L1190 134 L1140 92 Z M900 74 L990 130 L950 132 L912 100 Z" fill="#7f6cc0" opacity="0.35" />
      <path d="M900 74 L928 94 L916 100 L902 90 L888 100 L876 94 L872 92 Z" fill="#ffffff" />
      <path d="M1120 56 L1158 82 L1144 88 L1130 78 L1116 90 L1102 80 L1088 76 Z" fill="#ffffff" />

      <path d="M0 196 C200 168 380 210 640 190 C900 170 1160 212 1440 184 L1440 240 L0 240 Z" fill="url(#snow-ground)" />
      <path d="M0 214 C260 198 520 226 820 210 C1080 196 1260 222 1440 206 L1440 240 L0 240 Z" fill="#fdf2f4" />
      <path d="M180 200 C260 192 330 196 380 202" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.9" />
      <path d="M980 196 C1060 188 1130 192 1190 198" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.9" />

      {pines.map(([x, y, scale]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <ellipse cx="0" cy="2" rx="26" ry="5" fill="#d9cdee" opacity="0.6" />
          <rect x="-3.5" y="-10" width="7" height="12" fill="#6b4130" />
          <path d="M0 -70 L18 -40 L9 -40 L24 -16 L12 -16 L28 6 L-28 6 L-12 -16 L-24 -16 L-9 -40 L-18 -40 Z" fill="#2c6a4e" />
          <path d="M0 -70 L18 -40 L9 -40 L24 -16 L12 -16 L28 6 L0 6 Z" fill="#1f5640" />
          <path d="M0 -70 L9 -54 L4 -51 L0 -55 L-4 -51 L-9 -54 Z" fill="#ffffff" />
          <path d="M-18 -40 L-9 -40 L-4 -36 L2 -40 L18 -40 L13 -35 L4 -33 L-6 -33 L-14 -35 Z" fill="#ffffff" opacity="0.95" />
          <path d="M-24 -16 L24 -16 L18 -11 L6 -9 L-6 -9 L-18 -11 Z" fill="#ffffff" opacity="0.95" />
          <path d="M-28 6 L28 6 L22 9 L-22 9 Z" fill="#ffffff" />
        </g>
      ))}
    </svg>
  );
}
