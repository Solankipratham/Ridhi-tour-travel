import { motion } from 'framer-motion';

interface Vehicle404VisualProps {
  reduceMotion: boolean | null;
}

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Oversized 404 with a white travel SUV integrated into the numbers.
 * A single thin road curve ties the vehicle to the typography.
 */
export function Vehicle404Visual({ reduceMotion }: Vehicle404VisualProps) {
  const numberMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.75, ease: EASE },
      };

  const roadMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 1.1, delay: 0.08, ease: EASE },
      };

  const vehicleMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, x: 46 },
        animate: { opacity: 1, x: 0 },
        transition: { duration: 0.9, delay: 0.24, ease: EASE },
      };

  return (
    <svg
      viewBox="0 0 1000 440"
      role="img"
      aria-labelledby="nf-404-title nf-404-desc"
      className="h-auto w-full"
    >
      <title id="nf-404-title">404 with a white travel SUV driving through the numbers</title>
      <desc id="nf-404-desc">
        A large soft blue-grey 404 with a slim road curve and a premium white SUV crossing the lower half of the digits.
      </desc>

      <defs>
        <linearGradient id="nf-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EFF3F6" />
        </linearGradient>
        <linearGradient id="nf-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#416687" />
          <stop offset="100%" stopColor="#183153" />
        </linearGradient>
        <filter id="nf-soft-shadow" x="-30%" y="-80%" width="160%" height="260%">
          <feDropShadow dx="0" dy="12" stdDeviation="11" floodColor="#183153" floodOpacity="0.13" />
        </filter>
      </defs>

      {/* Oversized number — the focal point. */}
      <motion.g {...numberMotion}>
        <text
          x="500"
          y="318"
          textAnchor="middle"
          fontFamily='"Plus Jakarta Sans", Inter, system-ui, sans-serif'
          fontWeight={800}
          fontSize="340"
          letterSpacing="-24"
          fill="#A8C3CE"
        >
          404
        </text>
      </motion.g>

      {/* Minimal road/path, drawn through the numbers. */}
      <motion.path
        {...roadMotion}
        d="M146 354 C282 314 404 358 526 344 C666 328 792 366 906 314"
        fill="none"
        stroke="#A8C3CE"
        strokeOpacity="0.5"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <motion.path
        {...roadMotion}
        d="M608 340 C708 332 810 352 894 320"
        fill="none"
        stroke="#F2A12A"
        strokeOpacity="0.55"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="9 16"
      />

      {/* White travel SUV, crossing the lower half of the digits. */}
      <motion.g {...vehicleMotion}>
        <g transform="translate(345 230)" filter="url(#nf-soft-shadow)">
          <ellipse cx="156" cy="114" rx="142" ry="9" fill="#183153" opacity="0.07" />

          <path
            d="M12 70 C17 51 32 40 54 38 L84 17 C93 10 106 6 120 6 H226 C243 6 256 13 266 26 L287 49 C297 54 302 64 302 77 V88 C302 99 294 106 283 106 H28 C17 106 10 98 10 87 Z"
            fill="url(#nf-body)"
            stroke="#DCE5EA"
            strokeWidth="2"
          />

          <path d="M88 38 L109 19 C116 12 124 10 135 10 H191 V38 Z" fill="url(#nf-glass)" />
          <path d="M201 10 H226 C238 10 248 15 257 27 L271 43 H201 Z" fill="url(#nf-glass)" />
          <path d="M196 10 V38" stroke="#FFFFFF" strokeWidth="4" opacity="0.9" />

          <path d="M28 62 H92" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          <path d="M196 43 V94" stroke="#DDE6EC" strokeWidth="2" />
          <path d="M28 80 H282" stroke="#E7EDF1" strokeWidth="2" />
          <rect x="282" y="58" width="18" height="9" rx="4.5" fill="#F2A12A" />
          <rect x="10" y="62" width="8" height="8" rx="3" fill="#D9E2E8" />

          <circle cx="78" cy="106" r="24" fill="#183153" />
          <circle cx="78" cy="106" r="10" fill="#DDE6EC" />
          <circle cx="78" cy="106" r="4" fill="#9BAFBE" />
          <circle cx="238" cy="106" r="24" fill="#183153" />
          <circle cx="238" cy="106" r="10" fill="#DDE6EC" />
          <circle cx="238" cy="106" r="4" fill="#9BAFBE" />
        </g>
      </motion.g>
    </svg>
  );
}
