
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
