import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Seo } from '@/components/Seo';
import { Vehicle404Visual } from '@/components/notFound/Vehicle404Visual';

const EASE = [0.22, 1, 0.36, 1] as const;

const buttonBase =
  'inline-flex min-h-[48px] items-center justify-center rounded-full px-7 text-sm font-semibold leading-tight transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2A12A] focus-visible:ring-offset-2 active:translate-y-0';

/** Minimal, vehicle-led 404 page for any unknown route. */
export default function NotFound() {
  const reduceMotion = useReducedMotion();

  const fadeUp = (delay = 0, y = 16) => reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.7, delay, ease: EASE },
      };

  return (
    <>
      <Seo
        title="404 — Page Not Found"
        description="The page you're looking for couldn't be found. Let's get you back on the right road."
        path="/404"
        noindex
      />

      <section className="flex min-h-[calc(100vh-80px)] w-full items-center justify-center bg-white px-5 py-14 text-center sm:px-8 sm:py-20">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center">
          <motion.div {...fadeUp(0, 12)} className="w-full max-w-[1000px]">
            <Vehicle404Visual reduceMotion={reduceMotion} />
          </motion.div>

          <motion.div {...fadeUp(0.42)} className="mt-6 flex w-full flex-col items-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#183153] sm:text-xs">
              ERROR 404 <span className="text-[#F2A12A]">— PAGE NOT FOUND</span>
            </p>

            <p className="mt-5 max-w-[560px] text-[15px] leading-7 text-[#6C7F91]">
              The page you&apos;re looking for couldn&apos;t be found. Let&apos;s get you back on the right road.
            </p>

            <div className="mt-9 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to="/"
                className={`${buttonBase} bg-[#F2A12A] text-white shadow-[0_12px_26px_-14px_rgba(242,161,42,0.9)] hover:-translate-y-0.5 hover:bg-[#E6911F]`}
              >
                Back to Home
              </Link>

              <Link
                to="/fleet"
                className={`${buttonBase} border border-[#183153]/25 bg-white text-[#183153] hover:-translate-y-0.5 hover:border-[#183153] hover:bg-[#FAFBFC]`}
              >
                Explore Our Fleet
              </Link>

              <Link
                to="/contact"
                className={`${buttonBase} border border-transparent text-[#183153] underline decoration-[#D6E1E7] underline-offset-4 hover:decoration-[#F2A12A]`}
              >
                Contact Us
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}
