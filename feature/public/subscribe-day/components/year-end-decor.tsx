
/**
 * @why Decorative year-end shapes for the Subscribe Day page. All are aria-hidden SVGs drawn here, so the page keeps its own look instead of reusing LG's artwork or logo.
 */
type DecorProps = { className?: string };

/**
 * @why Fixed positions keep server and client markup identical.
 */
const flakes = [
  [6, 12, 3], [18, 70, 2], [27, 28, 4], [38, 84, 2.5], [46, 10, 2], [55, 52, 3.5],
  [63, 22, 2], [71, 76, 3], [80, 38, 2.5], [88, 8, 3], [94, 62, 2], [12, 44, 2],
  [33, 58, 1.8], [59, 90, 2.2], [76, 56, 1.8], [90, 88, 2.6],
] as const;

export function Snowfall({ className }: DecorProps) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={className}>
      {flakes.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r / 4} fill="currentColor" />
      ))}
    </svg>
  );
}

export function Wave({ className }: DecorProps) {
  return (
    <svg viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={className}>
      <path d="M0 40 C240 80 480 0 720 36 C960 72 1200 10 1440 40 L1440 80 L0 80 Z" fill="currentColor" />
    </svg>
  );
}

/**
 * @why Snowy peaks and pines along the hero's horizon, echoing the December poster's winter scene.
 */
export function WinterHills({ className }: DecorProps) {
  return (
    <svg viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={className}>
      <path d="M0 150 L140 70 L230 120 L360 40 L470 115 L560 85 L650 140 L0 220 Z" fill="#a99bd6" />
      <path d="M140 70 L180 93 L160 98 L138 88 L118 98 L105 90 Z M360 40 L405 70 L380 74 L360 64 L335 78 L320 64 Z" fill="#ffffff" />
      <path d="M760 150 L900 60 L1000 118 L1120 50 L1240 120 L1330 80 L1440 130 L1440 220 L760 220 Z" fill="#b8a7dd" />
      <path d="M900 60 L940 86 L918 90 L900 80 L880 92 L862 84 Z M1120 50 L1162 78 L1140 82 L1120 72 L1098 84 L1082 74 Z" fill="#ffffff" />
      <path d="M0 175 C220 140 420 190 720 165 C1000 140 1220 185 1440 160 L1440 220 L0 220 Z" fill="#f4e9f7" />
      {[[90, 168], [210, 160], [1250, 158], [1360, 150]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 -46 L16 -14 L8 -14 L22 10 L-22 10 L-8 -14 L-16 -14 Z" fill="#2f6b4f" />
          <path d="M0 -46 L8 -30 L-8 -30 Z M-14 -10 L-6 -14 L6 -14 L14 -10 Z" fill="#ffffff" opacity="0.9" />
          <rect x="-3" y="10" width="6" height="8" fill="#7c4a2d" />
        </g>
      ))}
    </svg>
  );
}
