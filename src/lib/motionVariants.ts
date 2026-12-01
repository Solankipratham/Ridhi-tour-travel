import type { MotionProps, Transition, Variants } from 'framer-motion';

/**
 * Canonical Framer Motion animation system for the whole site.
 *
 * Every entrance/exit should reference these presets instead of hand-rolling
 * `initial`/`animate` objects, so durations, easing and travel distance stay
 * identical across pages. `MotionConfig reducedMotion="user"` (wired in
 * `App.tsx`) automatically strips the transform portion of these animations for
 * visitors with `prefers-reduced-motion`, leaving only opacity fades.
 */

/** Shared signature easing: quick start, long soft landing. Never bouncy. */
export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DURATION = {
  /** Hover / small state changes. */
  fast: 0.3,
  /** Default entrance for cards, forms and sections. */
  base: 0.5,
  /** Hero and page-level reveals. */
  slow: 0.7,
} as const;

/** Fade + rise. The default entrance for most content. */
export const fadeUp: MotionProps = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: DURATION.base, ease: EASE },
};

/** Same as `fadeUp` with a shorter travel distance — used inside dense UI. */
export const fadeUpSmall: MotionProps = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: DURATION.fast, ease: EASE },
};

/** Opacity only. Safe for elements where movement would shift layout. */
export const fadeIn: MotionProps = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: { duration: DURATION.base, ease: EASE },
};

/** Scroll-reveal variant of `fadeUp` — plays once when the element enters. */
export const fadeUpInView: MotionProps = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: DURATION.base, ease: EASE },
};

/**
 * Page transition: the new route settles in from the top of the viewport.
 * Entrance-only (no exit) so navigation is never delayed waiting on an
 * animation — back/forward, anchors and query updates stay instant.
 */
export const pageTransition: MotionProps = {
  initial: { opacity: 0, y: -12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, ease: EASE },
};

/** Modal / drawer surface. */
export const overlayFade: MotionProps = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.fast, ease: EASE },
};

/** Panel that sits on top of an overlay — subtle drop + settle. */
export const panelDrop: MotionProps = {
  initial: { opacity: 0, y: -16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -8, scale: 0.98 },
  transition: { duration: DURATION.fast, ease: EASE },
};

/** Container preset for staggered children (see `staggerChildren`). */
export function staggerContainer(delay = 0): Variants {
  return {
    hidden: {},
    show: {
      transition: { staggerChildren: 0.08, delayChildren: delay },
    },
  };
}

/** Child preset paired with `staggerContainer`. */
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE } },
};

/** Shared transition for hover/press feedback on interactive cards. */
export const hoverLift: Transition = { duration: DURATION.fast, ease: EASE };
