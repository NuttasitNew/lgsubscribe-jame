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

type Point = readonly [number, number];
const BASE = 260;

/** Ridge lines, left to right. Every range is closed down to the bottom edge, so none floats above the snow field. */
const farRidge: Point[] = [
  [0, 150], [70, 124], [130, 140], [220, 98], [300, 132], [380, 112], [450, 136], [550, 88], [640, 128],
  [720, 110], [800, 134], [890, 90], [970, 126], [1050, 104], [1130, 136], [1210, 96], [1300, 128], [1380, 108], [1440, 122],
];
const midRidge: Point[] = [
  [0, 192], [120, 122], [190, 156], [290, 96], [380, 154], [450, 134], [540, 178], [650, 140], [720, 112],
  [800, 160], [880, 176], [970, 150], [1060, 118], [1150, 158], [1240, 100], [1330, 150], [1440, 126],
];
const nearRidge: Point[] = [
  [0, 214], [80, 160], [140, 184], [230, 132], [320, 196], [420, 224], [560, 232], [700, 226], [840, 232],
  [980, 222], [1080, 196], [1160, 136], [1240, 182], [1310, 152], [1380, 178], [1440, 198],
];

const ridgePath = (ridge: Point[]) => `M${ridge.map(([x, y]) => `${x} ${y}`).join(" L")} L1440 ${BASE} L0 ${BASE} Z`;

type Peak = { prev: Point; peak: Point; next: Point };

/** Points higher than both neighbours, up to `maxY` (lower bumps stay bare). */
function peaks(ridge: Point[], maxY: number): Peak[] {
  return ridge.flatMap((peak, i) => {
    const prev = ridge[i - 1];
    const next = ridge[i + 1];
    if (!prev || !next || peak[1] > maxY || peak[1] > prev[1] || peak[1] > next[1]) return [];
    return [{ prev, peak, next }];
  });
}

/** x on the segment a→b at height y. */
const xAt = (a: Point, b: Point, y: number) => a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);

/** The shaded right face: peak → right valley → a point below the peak. */
function shadePath({ peak, next }: Peak) {
  const foot: Point = [peak[0] + (next[0] - peak[0]) * 0.3, next[1] + 24];
  return `M${peak[0]} ${peak[1]} L${next[0]} ${next[1]} L${foot[0]} ${foot[1]} Z`;
}

/** A snowcap following both slopes with a ragged lower edge, split into lit and shaded halves. */
function capPaths({ prev, peak, next }: Peak, depth: number) {
  const y = peak[1] + depth;
  const left = xAt(peak, prev, y);
  const right = xAt(peak, next, y);
  const w = right - left;
  const mid = y + depth * 0.5;
  const lit = `M${peak[0]} ${peak[1]} L${peak[0]} ${mid} L${left + w * 0.3} ${y - depth * 0.15} L${left + w * 0.15} ${y + depth * 0.35} L${left} ${y} Z`;
  const shade = `M${peak[0]} ${peak[1]} L${right} ${y} L${right - w * 0.18} ${y + depth * 0.3} L${right - w * 0.32} ${y - depth * 0.1} L${peak[0]} ${mid} Z`;
  return { lit, shade };
}

function Range({
  ridge,
  fill,
  shade,
  capDepth,
  maxPeakY,
  capShade,
}: {
  ridge: Point[];
  fill: string;
  shade: string;
  capDepth: number;
  maxPeakY: number;
  capShade: string;
}) {
  const tops = peaks(ridge, maxPeakY);
  return (
    <g>
      <path d={ridgePath(ridge)} fill={fill} stroke={fill} strokeWidth="8" strokeLinejoin="round" />
      {tops.map((p) => (
        <path key={`s${p.peak[0]}`} d={shadePath(p)} fill={shade} />
      ))}
      {tops.map((p) => {
        const cap = capPaths(p, capDepth);
        return (
          <g key={`c${p.peak[0]}`} strokeLinejoin="round">
            <path d={cap.lit} fill="#ffffff" stroke="#ffffff" strokeWidth="3" />
            <path d={cap.shade} fill={capShade} stroke={capShade} strokeWidth="3" />
          </g>
        );
      })}
    </g>
  );
}

/** [x, ground y, scale] */
const pines = [
  [60, 238, 1], [112, 244, 0.7], [180, 236, 0.85], [1250, 234, 0.9], [1306, 242, 0.65], [1380, 232, 1.05],
] as const;

/**
 * @why Three mountain ranges fading into the distance, snowcaps, a horizon glow, snow-laden pines and a snow field along the hero's bottom edge, echoing the December poster's winter scene.
 */
export function WinterHills({ className }: DecorProps) {
  return (
    <svg viewBox={`0 0 1440 ${BASE}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id="range-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9cbef" />
          <stop offset="0.6" stopColor="#efe3f6" />
        </linearGradient>
        <linearGradient id="range-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b5a3e0" />
          <stop offset="0.7" stopColor="#ddd0f1" />
        </linearGradient>
        <linearGradient id="range-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f7ccc" />
          <stop offset="0.75" stopColor="#c6b6e8" />
        </linearGradient>
        <linearGradient id="snow-field" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fdf2f4" />
        </linearGradient>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6ecf8" stopOpacity="0" />
          <stop offset="1" stopColor="#f6ecf8" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id="horizon-glow" cx="0.5" cy="1" r="0.7">
          <stop offset="0" stopColor="#ffe3ef" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffe3ef" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1440" height={BASE} fill="url(#horizon-glow)" />

      <Range ridge={farRidge} fill="url(#range-far)" shade="#c7b8e8" capDepth={10} maxPeakY={100} capShade="#ece6fa" />
      <rect x="0" y="80" width="1440" height="180" fill="url(#haze)" />
      <Range ridge={midRidge} fill="url(#range-mid)" shade="#9c89d4" capDepth={16} maxPeakY={124} capShade="#e3dbf7" />
      <Range ridge={nearRidge} fill="url(#range-near)" shade="#7461bb" capDepth={20} maxPeakY={162} capShade="#ddd3f5" />

      <path d="M0 236 C200 214 420 246 700 230 C980 214 1220 248 1440 228 L1440 260 L0 260 Z" fill="url(#snow-field)" />
      <path d="M0 250 C260 238 540 256 840 246 C1100 238 1280 254 1440 244 L1440 260 L0 260 Z" fill="#fdf2f4" />
      <path d="M260 232 C330 224 400 226 460 232 M920 226 C990 218 1060 220 1130 228" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />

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
