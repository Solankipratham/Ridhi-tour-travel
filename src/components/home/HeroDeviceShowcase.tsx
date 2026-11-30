import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Hero-only multi-device composition. Each screen loads the real site in a
 * same-origin iframe at a realistic viewport width, then scales that frame to
 * fit the device. No preview content is duplicated here.
 */

const KEYBOARD_ROWS = [12, 12, 11, 8];

interface DeviceViewport {
  width: number;
  height: number;
  label: string;
}

const VIEWPORTS: Record<'desktop' | 'laptop' | 'tablet', DeviceViewport> = {
  desktop: { width: 1440, height: 900, label: 'desktop website' },
  laptop: { width: 1280, height: 800, label: 'laptop website' },
  tablet: { width: 768, height: 1024, label: 'tablet website' },
};

function siteUrl(): string {
  return new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
}

function RealSiteFrame({ viewport }: { viewport: DeviceViewport }) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const update = () => {
      const next = shell.clientWidth / viewport.width;
      setScale((current) => (Math.abs(current - next) > 0.0005 ? next : current));
    };

    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [viewport.width]);

  return (
    <div ref={shellRef} className="real-site-frame-shell">
      {scale > 0 && (
        <iframe
          className="real-site-frame"
          src={siteUrl()}
          title={`Riddhi Tour & Travels — ${viewport.label}`}
          aria-hidden="true"
          tabIndex={-1}
          style={{
            width: viewport.width,
            height: viewport.height,
            transform: `scale(${scale})`,
          }}
        />
      )}
    </div>
  );
}

const desktopEntrance = {
  hidden: { opacity: 0, y: 16, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const tabletEntrance = {
  hidden: { opacity: 0, x: 18, y: 20, scale: 0.97 },
  visible: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: { duration: 0.6, delay: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const laptopEntrance = {
  hidden: { opacity: 0, y: 24, scale: 0.975 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.65, delay: 0.12, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function HeroDeviceShowcase({ allowMotion = false }: { allowMotion?: boolean }) {
  const motionProps = allowMotion
    ? { initial: 'hidden' as const, animate: 'visible' as const }
    : { initial: false as const, animate: undefined };

  const float = (delay: number) =>
    allowMotion
      ? {
          animate: { y: [0, -5, 0] },
          transition: { duration: 8, delay, repeat: Infinity, ease: 'easeInOut' as const },
        }
      : {};

  return (
    <div className="hero-device-showcase" aria-hidden="true">
      <motion.div
        className="device-layer device-desktop"
        variants={desktopEntrance}
        {...motionProps}
      >
        <motion.div className="device-float" {...float(0)}>
          <div className="device-desktop-frame">
            <div className="device-desktop-screen">
              <RealSiteFrame viewport={VIEWPORTS.desktop} />
            </div>
          </div>
          <div aria-hidden className="device-desktop-stand" />
        </motion.div>
      </motion.div>

      <motion.div
        className="device-layer device-laptop-layer"
        variants={laptopEntrance}
        {...motionProps}
      >
        <motion.div className="device-float" {...float(0.8)}>
          <div className="device-laptop">
            <div className="device-laptop-lid">
              <span aria-hidden className="device-laptop-camera" />
              <div className="device-laptop-screen">
                <RealSiteFrame viewport={VIEWPORTS.laptop} />
              </div>
            </div>
            <div aria-hidden className="device-laptop-base-wrap">
              <div className="device-laptop-base">
                <div className="device-laptop-keyboard">
                  {KEYBOARD_ROWS.map((keys, row) => (
                    <div className="device-laptop-key-row" key={row}>
                      {Array.from({ length: keys }).map((_, index) => (
                        <span className="device-laptop-key" key={index} />
                      ))}
                    </div>
                  ))}
                </div>
                <span className="device-laptop-trackpad" />
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      <motion.div
        className="device-layer device-tablet"
        variants={tabletEntrance}
        {...motionProps}
      >
        <motion.div className="device-float" {...float(2.2)}>
          <div className="device-tablet-frame">
            <span aria-hidden className="device-tablet-camera" />
            <div className="device-tablet-screen">
              <RealSiteFrame viewport={VIEWPORTS.tablet} />
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
