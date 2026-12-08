import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * @why Decorative winter shapes for the promotion page. All are aria-hidden and drawn here, so the page keeps its own look instead of reusing LG's artwork or logo.
 */
type DecorProps = { className?: string };

/**
 * [left %, start top %, size px, opacity, blur px, fall seconds]
 * @why Fixed values keep server and client markup identical. Sizes are in px so flakes stay round at any hero width.
 * @why Bigger, blurred flakes fall faster: they read as closer to the viewer.
 */
const flakes = [
  [4, 8, 6, 0.9, 0, 13], [11, 52, 3, 0.6, 0, 19], [16, 22, 4, 0.75, 0, 16], [22, 74, 8, 0.5, 2, 10],
  [28, 38, 3, 0.7, 0, 20], [33, 12, 5, 0.85, 0, 14], [39, 64, 4, 0.6, 0, 17], [44, 30, 10, 0.35, 3, 9],
  [49, 82, 3, 0.7, 0, 21], [53, 6, 4, 0.8, 0, 15], [57, 46, 6, 0.55, 1, 12], [61, 70, 3, 0.75, 0, 18],
  [65, 18, 5, 0.85, 0, 14], [69, 58, 9, 0.4, 2.5, 10], [73, 34, 3, 0.7, 0, 19], [77, 86, 5, 0.65, 0, 15],
  [81, 10, 4, 0.8, 0, 17], [85, 50, 7, 0.5, 1.5, 11], [89, 26, 3, 0.75, 0, 20], [93, 66, 5, 0.7, 0, 13],
  [97, 14, 4, 0.8, 0, 16], [8, 34, 4, 0.7, 0, 18], [19, 92, 3, 0.6, 0, 21], [36, 88, 5, 0.55, 0, 14],
  [47, 54, 3, 0.65, 0, 19], [59, 92, 4, 0.6, 0, 16], [71, 4, 3, 0.85, 0, 20], [83, 74, 3, 0.6, 0, 22],
  [2, 70, 5, 0.6, 1, 12], [25, 4, 3, 0.8, 0, 18], [42, 76, 3, 0.6, 0, 20], [95, 40, 6, 0.5, 1.5, 11],
  [7, 90, 4, 0.7, 0, 17], [30, 60, 6, 0.6, 1, 13], [63, 42, 4, 0.7, 0, 18], [91, 84, 4, 0.7, 0, 16],
] as const;

/** [left %, start top %, size px, rotate deg, fall seconds] six-point crystals like the poster's. */
const crystals = [
  [2, 3, 18, 10, 24], [44, 4, 14, -15, 28], [54, 24, 20, 20, 22], [97, 4, 24, 0, 26], [56, 58, 14, 30, 30], [52, 86, 16, -20, 25],
] as const;

/** [left %, top %, size px] small gold twinkles. */
const sparkles = [
  [24, 16, 10], [48, 10, 8], [62, 36, 12], [86, 8, 9], [38, 46, 7], [97, 56, 8],
] as const;

const fallStyle = (x: number, y: number, seconds: number) =>
  ({
    left: `${x}%`,
    animationDuration: `${seconds}s`,
    animationDelay: `-${((y / 100) * seconds).toFixed(2)}s`,
    "--y": `${y}%`,
  }) as CSSProperties;

/**
 * Snow falling from the top of the box to the bottom, swaying, on a loop.
 * @why Each flake rides a full-height column moved by its own height, so it crosses the whole box at any size; the negative delay starts it part-way, at its listed top %.
 * @invariant Under prefers-reduced-motion the flakes stay still at that top % (see `app/globals.css`). Colour follows `currentColor`.
 */
export function Snowfall({ className, crystal = false }: DecorProps & { crystal?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none overflow-hidden", className)}>
      {flakes.map(([x, y, size, opacity, blur, seconds]) => (
        <span key={`${x}-${y}`} className="snow-column absolute inset-y-0" style={fallStyle(x, y, seconds)}>
          <span
            className="snow-flake absolute block rounded-full bg-current"
            style={{
              width: size,
              height: size,
              opacity,
              filter: blur ? `blur(${blur}px)` : undefined,
              animationDuration: `${2.5 + (size % 3)}s`,
              animationDelay: `-${x % 4}s`,
            }}
          />
        </span>
      ))}
      {crystal &&
        crystals.map(([x, y, size, rotate, seconds]) => (
          <span key={`c-${x}-${y}`} className="snow-column absolute inset-y-0" style={fallStyle(x, y, seconds)}>
            <span className="snow-flake snow-spin absolute block" style={{ width: size, height: size }}>
              <SnowCrystal className="size-full text-white/75" style={{ transform: `rotate(${rotate}deg)` }} />
            </span>
          </span>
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

const BASE = 260;

/** [centre x, peak y, half width] */
type Mountain = readonly [number, number, number];

const farMountains: Mountain[] = [
  [170, 92, 170], [450, 70, 190], [740, 98, 170], [1000, 64, 200], [1280, 86, 180],
];
const midMountains: Mountain[] = [
  [40, 132, 150], [300, 108, 170], [600, 140, 150], [880, 118, 170], [1170, 102, 180], [1430, 130, 150],
];
const nearMountains: Mountain[] = [[190, 162, 160], [720, 188, 150], [1250, 150, 175]];

/** A soft bell-shaped mountain with a rounded top, closed down to the bottom edge so it never floats. */
function mountainPath([cx, top, w]: Mountain) {
  const shoulder = BASE - (BASE - top) * 0.55;
  return `M${cx - w} ${BASE} C${cx - w * 0.45} ${shoulder} ${cx - w * 0.2} ${top} ${cx} ${top} C${cx + w * 0.2} ${top} ${cx + w * 0.45} ${shoulder} ${cx + w} ${BASE} Z`;
}

/** Icing-style snowcap: everything above a row of round drips, clipped to the mountain by the caller. */
function icingPath([cx, top, w]: Mountain) {
  const y = top + (BASE - top) * 0.3;
  const drips = 6;
  const step = (w * 0.9) / drips;
  let d = `M${cx - w} ${top - 10} L${cx + w} ${top - 10} L${cx + w * 0.45} ${y}`;
  for (let i = 0; i < drips; i++) {
    const x = cx + w * 0.45 - step * (i + 1);
    const drop = i % 2 === 0 ? 14 : 8;
    d += ` Q${x + step / 2} ${y + drop} ${x} ${y}`;
  }
  return `${d} Z`;
}

function MountainRange({ mountains, fill, shade, layer }: { mountains: Mountain[]; fill: string; shade: string; layer: string }) {
  const light = `${layer}-light`;
  return (
    <g>
      <defs>
        <linearGradient id={light} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="0.42" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.55" stopColor={shade} stopOpacity="0" />
          <stop offset="0.75" stopColor={shade} stopOpacity="0.85" />
          <stop offset="1" stopColor={shade} stopOpacity="1" />
        </linearGradient>
      </defs>
      {mountains.map((m) => {
        const id = `${layer}-${m[0]}`;
        const [cx, top, w] = m;
        return (
          <g key={id}>
            <clipPath id={id}>
              <path d={mountainPath(m)} />
            </clipPath>
            <path d={mountainPath(m)} fill={fill} />
            <g clipPath={`url(#${id})`}>
              <path d={icingPath(m)} fill="#ffffff" />
              <rect x={cx - w} y={top - 10} width={w * 2} height={BASE - top + 10} fill={`url(#${light})`} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Height of the snow field's surface at x.
 * @why Pines and the snowman are placed with this, so they always stand on the snow wherever the field rises or dips.
 */
const groundY = (x: number) => 230 + 5 * Math.sin(x / 95) + 3 * Math.sin(x / 41 + 1.3);

const groundPath = () => {
  const points = Array.from({ length: 145 }, (_, i) => `${i * 10} ${groundY(i * 10).toFixed(1)}`);
  return `M${points.join(" L")} L1440 ${BASE} L0 ${BASE} Z`;
};

/** [x, scale] — middle ones stay in view on narrow screens, where only the centre of the scene shows. */
const pines = [
  [56, 1], [108, 0.72], [176, 0.86], [560, 0.6], [604, 0.45], [880, 0.62], [1300, 0.7], [1364, 1.04],
] as const;

/** A chubby pine: three rounded tiers with snow resting on each. */
function Pine({ x, y, scale }: { x: number; y: number; scale: number }) {
  const tiers = [
    [-70, -44, 16],
    [-50, -20, 22],
    [-28, 6, 28],
  ] as const;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="9" rx="30" ry="5" fill="#c9bbea" opacity="0.6" />
      <rect x="-4" y="-2" width="8" height="10" rx="2" fill="#8a5a3c" />
      <ellipse cx="0" cy="8" rx="16" ry="5" fill="#ffffff" />
      {tiers.map(([tip, base, half]) => (
        <g key={tip} strokeLinejoin="round">
          <path d={`M0 ${tip} L${half} ${base} L${-half} ${base} Z`} fill="#3f9a72" stroke="#3f9a72" strokeWidth="8" />
          <path d={`M0 ${tip} L${half} ${base} L0 ${base} Z`} fill="#2f8160" stroke="#2f8160" strokeWidth="8" />
          <path
            d={`M${-half * 0.62} ${base - 2} Q${-half * 0.3} ${base + 6} 0 ${base - 1} Q${half * 0.3} ${base + 6} ${half * 0.62} ${base - 2}`}
            stroke="#ffffff"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      ))}
      <circle cx="0" cy="-74" r="6" fill="#ffffff" />
    </g>
  );
}

/** A small snowman in the poster's red, for a friendly year-end touch. */
function Snowman({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="5" rx="30" ry="5" fill="#c9bbea" opacity="0.6" />
      <circle cx="0" cy="-16" r="22" fill="#ffffff" />
      <path d="M8 -36 A22 22 0 0 1 8 4 A26 26 0 0 0 8 -36 Z" fill="#e6defa" />
      <ellipse cx="0" cy="4" rx="24" ry="6" fill="#ffffff" />
      <circle cx="0" cy="-50" r="15" fill="#ffffff" />
      <circle cx="-5" cy="-53" r="2" fill="#2d2440" />
      <circle cx="5" cy="-53" r="2" fill="#2d2440" />
      <path d="M0 -48 L12 -45 L0 -44 Z" fill="#f08a2c" />
      <path d="M-5 -43 Q0 -40 5 -43" stroke="#2d2440" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <circle cx="-9" cy="-46" r="2.5" fill="#f8a5b8" />
      <circle cx="9" cy="-46" r="2.5" fill="#f8a5b8" />
      <path d="M-14 -38 Q0 -32 14 -38 L14 -33 Q0 -27 -14 -33 Z" fill="#c8102e" />
      <path d="M8 -34 L12 -20 L6 -20 L4 -33 Z" fill="#c8102e" />
      <circle cx="0" cy="-22" r="2" fill="#2d2440" />
      <circle cx="0" cy="-13" r="2" fill="#2d2440" />
      <path d="M-15 -66 H15 V-63 H-15 Z M-10 -63 H10 V-80 H-10 Z" fill="#c8102e" />
      <path d="M-15 -66 H15 V-62 H-15 Z" fill="#f5c542" />
    </g>
  );
}

/**
 * @why Cute, rounded winter scene for the hero's bottom edge: three pastel mountain ranges with icing snowcaps, a horizon glow, chubby snowy pines, a red-scarf snowman and a bumpy snow field, echoing the December poster.
 */
export function WinterHills({ className }: DecorProps) {
  return (
    <svg viewBox={`0 0 1440 ${BASE}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id="snow-field" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fdf2f4" />
        </linearGradient>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6ecf8" stopOpacity="0" />
          <stop offset="1" stopColor="#f6ecf8" stopOpacity="0.5" />
        </linearGradient>
        <radialGradient id="horizon-glow" cx="0.5" cy="1" r="0.7">
          <stop offset="0" stopColor="#ffe3ef" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffe3ef" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1440" height={BASE} fill="url(#horizon-glow)" />

      <MountainRange layer="far" mountains={farMountains} fill="#ddd2f4" shade="#cfc2ee" />
      <rect x="0" y="80" width="1440" height="180" fill="url(#haze)" />
      <MountainRange layer="mid" mountains={midMountains} fill="#bcaee9" shade="#a998e0" />
      <MountainRange layer="near" mountains={nearMountains} fill="#9d8ddc" shade="#8a78d2" />

      <path d={groundPath()} fill="url(#snow-field)" />
      <path d="M0 252 Q180 244 360 250 T720 249 T1080 250 T1440 247 V260 H0 Z" fill="#fdf2f4" />

      {pines.map(([x, scale]) => (
        <Pine key={x} x={x} y={groundY(x) - 2 * scale} scale={scale} />
      ))}
      <Snowman x={252} y={groundY(252) + 1} />
    </svg>
  );
}
