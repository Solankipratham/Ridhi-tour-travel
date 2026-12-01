import { useState, type ReactNode } from 'react';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WhatsAppPopup } from './WhatsAppPopup';

interface WhatsAppLinkProps {
  /** Message prefilled into the popup's wa.me links. */
  message: string;
  /** Retained for API compatibility; the popup always uses the team contacts. */
  number?: string;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  showIcon?: boolean;
  iconSize?: number;
}

/**
 * Single reusable WhatsApp control.
 *
 * Every CTA now opens the premium contact popup instead of linking straight to
 * a wa.me URL. The popup lets the customer choose Anshul or Dhirendra and
 * prefills `message` for either conversation. It therefore works even before a
 * WhatsApp Business number has been configured, and the published personal
 * call numbers are never turned into direct business CTA links.
 */
export function WhatsAppLink({
  message,
  children,
  className = '',
  ariaLabel,
  showIcon = true,
  iconSize = 16,
}: WhatsAppLinkProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={className}
      >
        {showIcon && <WhatsAppIcon size={iconSize} />}
        {children}
      </button>

      <WhatsAppPopup open={open} onClose={() => setOpen(false)} message={message} />
    </>
  );
}
