import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { pageTransition } from '@/lib/motionVariants';

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
  /**
   * Optional key source. Changing it replays the entrance, which is how a
   * route change triggers the transition (see `PublicLayout` in App.tsx).
   */
  id?: string;
}

/**
 * Standard wrapper for a routed page.
 *
 * Entrance-only animation — there is deliberately no `exit`, so the new page
 * is interactive immediately and browser back/forward is never delayed.
 * Under `prefers-reduced-motion` the transform is dropped and only the fade
 * remains (Framer Motion's `MotionConfig reducedMotion="user"` handles the
 * transform; `useReducedMotion` skips the initial offset entirely).
 */
export function PageTransition({ children, className, id }: PageTransitionProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      id={id}
      className={className}
      initial={reduced ? { opacity: 0 } : pageTransition.initial}
      animate={pageTransition.animate}
      transition={pageTransition.transition}
    >
      {children}
    </motion.div>
  );
}
