import { WhatsAppLink } from './WhatsAppLink';

interface WhatsAppContactLinksProps {
  message: string;
  /** Retained for API compatibility; ignored because the popup uses team contacts. */
  number?: string;
  /** Main button text. */
  label?: string;
  /** Optional context used in accessible names, e.g. a vehicle name. */
  ariaContext?: string;
  /** Keeps the wrapper layout unchanged in compact slots such as cards. */
  compact?: boolean;
  className?: string;
  primaryClassName?: string;
  /** Retained for API compatibility; no secondary representative is used. */
  secondaryClassName?: string;
}

/**
 * Renders one WhatsApp CTA that opens the premium contact popup.
 *
 * The popup shows both published team members (Anshul and Dhirendra) and
 * prefills `message` in their wa.me links. No business number is required, so
 * the button is never disabled as "coming soon".
 */
export function WhatsAppContactLinks({
  message,
  label = 'WhatsApp enquiry',
  ariaContext,
  compact = false,
  className = '',
  primaryClassName = '',
}: WhatsAppContactLinksProps) {
  const primaryClass = primaryClassName || (compact
    ? 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-[#25D366] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] sm:text-sm'
    : 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1ebe5d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]');
  const ariaLabel = ariaContext ? `${label} for ${ariaContext}` : `${label} with Riddhi Tour & Travels`;

  return (
    <div className={compact ? className : `flex flex-wrap gap-2 ${className}`}>
      <WhatsAppLink
        message={message}
        ariaLabel={ariaLabel}
        className={primaryClass}
      >
        {label}
      </WhatsAppLink>
    </div>
  );
}
