import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { CONTACTS } from '@/lib/constants';
import { formatWhatsAppNumber, teamContactLink, TEAM_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export interface WhatsAppPopupProps {
  open: boolean;
  onClose: () => void;
  /**
   * Optional pre-filled message. Defaults to the generic team greeting; the
   * enquiry forms pass a summary of what the customer just submitted.
   */
  message?: string;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .slice(0, 2)
    .join('');
}

/**
 * Premium "Chat with our travel team" modal.
 *
 * Shows the centrally configured team contacts (`CONTACTS`) as selectable
 * cards; each opens a real wa.me link in a new tab with the message already
 * written. Closes via the close button, an outside click, or Escape, and
 * traps focus while open so keyboard users stay inside the dialog.
 */
export function WhatsAppPopup({ open, onClose, message }: WhatsAppPopupProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    previousFocus.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    const panel = panelRef.current;
    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    panel?.focus({ preventScroll: true });

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      const inside = active instanceof Node && panel?.contains(active) === true;
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      const previous = previousFocus.current;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  const text = message?.trim() || TEAM_WHATSAPP_MESSAGE;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:items-center sm:p-6 print:hidden">
          <motion.div
            initial={{ opacity: 0.55 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            data-testid="whatsapp-popup-backdrop"
            className="absolute inset-0 bg-navy-950/65 backdrop-blur-[4px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            initial={{ opacity: 1, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 1, y: 6, scale: 0.995 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="wa-popup-title"
            tabIndex={-1}
            className="relative flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-[24px] border border-gold-300/40 bg-navy-950 text-white shadow-[0_24px_80px_rgba(2,8,23,0.42)] focus:outline-none sm:max-h-[82dvh]"
          >
            <div className="relative shrink-0 overflow-hidden border-b border-white/10 bg-gradient-to-br from-navy-900 to-navy-950 px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gold-500/20 blur-2xl"
              />
              <div className="relative flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-gold-300/40 bg-gold-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-gold-300">
                    <WhatsAppIcon size={11} /> WhatsApp
                  </p>
                  <h2
                    id="wa-popup-title"
                    className="font-display text-lg font-semibold tracking-tight text-white sm:text-2xl"
                  >
                    Chat with our travel team
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-white/60 sm:text-sm">
                    Choose a team member — your message is ready to send.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close WhatsApp contacts"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>
            </div>

            <ul className="min-h-0 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-3 sm:space-y-3 sm:px-6 sm:py-5">
              {CONTACTS.map((contact) => (
                <li
                  key={contact.phone}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 transition-colors hover:border-gold-300/40 hover:bg-white/[0.07] sm:p-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-400 to-gold-600 font-display text-sm font-bold text-navy-950"
                    >
                      {initialsOf(contact.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{contact.name}</p>
                      <p className="truncate font-mono text-sm text-white/60">
                        {formatWhatsAppNumber(contact.phone)}
                      </p>
                    </div>
                    <WhatsAppIcon size={22} className="ml-auto shrink-0 text-[#25D366]" />
                  </div>

                  <a
                    href={teamContactLink(text, contact.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Chat with ${contact.name} on WhatsApp`}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1fbe5b] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
                  >
                    <WhatsAppIcon size={16} /> Chat on WhatsApp
                  </a>
                </li>
              ))}
            </ul>

            <div className="shrink-0 border-t border-white/10 px-4 py-3 sm:px-6 sm:py-4">
              <p className="text-[11px] leading-relaxed text-white/50">
                Opens WhatsApp in a new tab with your message already written. Prefer to talk?
                Call us from the Contact page.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export default WhatsAppPopup;
