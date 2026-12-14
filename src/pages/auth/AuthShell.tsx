import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BrandLogo } from '@/components/BrandLogo';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { SITE } from '@/lib/constants';

/** Shared auth palette — only white, deep charcoal and premium gold. */
export const AUTH_INPUT_CLASS =
  'mt-1.5 w-full rounded-xl border border-[#202124]/15 bg-[#FFFFFF] px-4 py-3 text-sm text-[#202124] placeholder:text-[#202124]/40 transition-colors focus:border-[#B88A3B] focus:outline-none focus:ring-2 focus:ring-[#B88A3B]/20 disabled:bg-[#202124]/5';
export const AUTH_LABEL_CLASS =
  'mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#202124]/70';
export const AUTH_PRIMARY_BUTTON_CLASS =
  'flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#B88A3B] px-4 py-3 text-sm font-semibold text-[#FFFFFF] shadow-sm transition-all duration-200 hover:bg-[#B88A3B]/90 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B]/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';
export const AUTH_LINK_CLASS =
  'font-semibold text-[#B88A3B] underline-offset-4 transition hover:underline';
export const AUTH_SECONDARY_BUTTON_CLASS =
  'flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#202124]/15 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#202124] transition hover:border-[#B88A3B] hover:text-[#B88A3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B]/30 disabled:cursor-not-allowed disabled:opacity-60';

interface AuthShellProps {
  seoTitle: string;
  seoDescription: string;
  path: string;
  eyebrow: string;
  heading: string;
  intro: string;
  error?: string;
  info?: string;
  children: ReactNode;
  footer?: ReactNode;
}

function AuthNotice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-5 rounded-xl border px-4 py-3 text-sm leading-relaxed text-[#202124] ${
        tone === 'error'
          ? 'border-[#B88A3B]/45 bg-[#B88A3B]/5'
          : 'border-[#202124]/15 bg-[#202124]/5'
      }`}
    >
      {children}
    </div>
  );
}

export default function AuthShell({
  seoTitle,
  seoDescription,
  path,
  eyebrow,
  heading,
  intro,
  error,
  info,
  children,
  footer,
}: AuthShellProps) {
  const business = useOptionalBusiness();

  return (
    <>
      <Seo title={seoTitle} description={seoDescription} path={path} noindex />
      <div className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-4 py-8 sm:px-6 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="w-full max-w-md"
        >
          <div className="rounded-[28px] border border-[#202124]/10 bg-[#FFFFFF] px-5 py-7 shadow-[0_18px_60px_rgba(32,33,36,0.08)] sm:px-8 sm:py-9">
            <Link
              to="/"
              aria-label={`${SITE.name} home`}
              className="mb-7 flex items-center justify-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B88A3B]/30"
            >
              <BrandLogo
                size="lg"
                tone="light"
                className="h-11 max-w-none sm:h-12"
                fallbackClassName="!text-[#202124]"
                alt={SITE.name}
              />
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-display text-[15px] font-semibold tracking-tight text-[#202124] sm:text-base lg:text-lg">
                  Riddhi <span className="text-[#B88A3B]">Tour &amp; Travels</span>
                </span>
                <span className="mt-1 hidden text-[9px] font-semibold uppercase leading-none tracking-[0.18em] text-[#202124]/55 lg:block">
                  New Ranip · Ahmedabad
                </span>
              </span>
            </Link>

            <div className="mb-7 text-center">
              <p className="text-xs font-semibold tracking-[0.14em] text-[#B88A3B]">{eyebrow}</p>
              <h1 className="mt-2 font-display text-[28px] font-semibold tracking-tight text-[#202124] sm:text-3xl">
                {heading}
              </h1>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[#202124]/65">{intro}</p>
            </div>

            {error && <AuthNotice>{error}</AuthNotice>}
            {info && <AuthNotice tone="info">{info}</AuthNotice>}

            {children}

            <div className="mt-7 border-t border-[#202124]/10 pt-5 text-center text-xs leading-relaxed text-[#202124]/55">
              {footer ?? (
                <>
                  <p className="flex items-center justify-center gap-1.5 font-semibold text-[#202124]/70">
                    <ShieldCheck size={13} aria-hidden /> Protected by Supabase authentication
                  </p>
                  <p className="mt-2">
                    Need help?{' '}
                    <WhatsAppLink
                      message="Hello, I need help signing in to Riddhi Travels."
                      number={business?.whatsapp}
                      showIcon={false}
                      className="font-semibold text-[#B88A3B] underline-offset-4 hover:underline"
                    >
                      Chat with us
                    </WhatsAppLink>
                  </p>
                </>
              )}
            </div>
          </div>

          <p className="mt-5 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-[#202124]/45">
            {SITE.name} · Ahmedabad
          </p>
        </motion.div>
      </div>
    </>
  );
}
