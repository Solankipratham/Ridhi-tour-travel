import type { ReactNode } from 'react';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { isWhatsappLink, whatsappLink, WHATSAPP_UNAVAILABLE_LABEL } from '@/lib/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface WhatsAppLinkProps {
  message: string;
  number?: string;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  showIcon?: boolean;
  iconSize?: number;
}

/**
 * Single reusable WhatsApp control. It keeps its normal appearance, but while
 * the WhatsApp Business number is blank it renders as a disabled button with a
 * "coming soon" tooltip instead of an unusable or personal-number wa.me link.
 */
export function WhatsAppLink({
  message,
  number,
  children,
  className = '',
  ariaLabel,
  showIcon = true,
  iconSize = 16,
}: WhatsAppLinkProps) {
  const business = useOptionalBusiness();
  const href = whatsappLink(message, number ?? business?.whatsapp ?? '');

  if (!isWhatsappLink(href)) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={WHATSAPP_UNAVAILABLE_LABEL}
        aria-label={ariaLabel
          ? `${ariaLabel} — ${WHATSAPP_UNAVAILABLE_LABEL}`
          : WHATSAPP_UNAVAILABLE_LABEL}
        className={`${className} cursor-not-allowed opacity-60`}
      >
        {showIcon && <WhatsAppIcon size={iconSize} />}
        {children}
      </button>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      className={className}
    >
      {showIcon && <WhatsAppIcon size={iconSize} />}
      {children}
    </a>
  );
}
