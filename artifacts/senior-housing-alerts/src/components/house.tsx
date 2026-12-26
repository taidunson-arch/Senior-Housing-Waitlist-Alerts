import type { Stage } from '@/lib/housing';

const INK = 'hsl(var(--primary))';
const LAMP = 'hsl(var(--lamp))';
const PAPER = 'hsl(var(--card))';
const DIM = 'hsl(213 32% 40%)';

const WINDOWS = [
  [13, 24],
  [27, 24],
  [13, 36],
  [27, 36],
];

/**
 * The house fills in as a home gets closer: dashed outline when planned,
 * solid outline when funded, first lights when opening soon, all lit when open.
 */
export function StageHouse({
  stage,
  className = 'size-14',
}: {
  stage: Stage;
  className?: string;
}) {
  const built = stage !== 'planned' && stage !== 'funded';
  // "ask" draws a built house with no lights on.
  const lit = stage === 'open' ? 4 : stage === 'opening_soon' ? 1 : 0;
  return (
    <svg viewBox="0 0 48 52" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M5 20 24 4l19 16v29H5z"
        fill={built ? (stage === 'waitlist_closed' ? DIM : INK) : PAPER}
        stroke={stage === 'waitlist_closed' ? DIM : INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeDasharray={stage === 'planned' ? '4 4' : undefined}
      />
      {stage !== 'planned' &&
        WINDOWS.map(([x, y], i) => (
          <rect
            key={i}
            x={x}
            y={y}
            width="8"
            height="8"
            className={i < lit ? 'lamp-on' : undefined}
            fill={i < lit ? LAMP : built ? 'hsl(214 38% 32%)' : 'none'}
            stroke={built ? 'none' : INK}
            strokeWidth="2"
          />
        ))}
      {stage === 'waitlist_closed' && (
        <path d="M10 46 38 22" stroke={PAPER} strokeWidth="3" />
      )}
    </svg>
  );
}

const SHAPES = [
  'M10 34 40 14l30 20v46H10z',
  'M16 26h48v54H16z M12 26h56',
  'M8 46 34 28l26 18h12v34H8z',
  'M18 22 62 34v46H18z',
];

/** One county's house on the street. Lights are on when something is open there. */
export function CountyHouse({ index, lit }: { index: number; lit: boolean }) {
  const glass = lit ? LAMP : 'hsl(213 34% 42%)';
  return (
    <svg viewBox="0 0 80 80" className="house-lift h-16 w-full" aria-hidden="true">
      <path
        d={SHAPES[index % SHAPES.length]}
        fill={INK}
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <g fill={glass}>
        <rect x="23" y="46" width="11" height="12" />
        <rect x="46" y="46" width="11" height="12" />
        <rect x="35" y="64" width="10" height="16" />
      </g>
    </svg>
  );
}

export function BrandMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-11 shrink-0" aria-hidden="true">
      <path d="M4 22 24 5l20 17v22H4z" fill={INK} />
      <path d="M16 23h16v15H16z" fill={LAMP} />
      <path d="M24 23v15M16 30.500h16" stroke={INK} strokeWidth="2.500" />
    </svg>
  );
}
