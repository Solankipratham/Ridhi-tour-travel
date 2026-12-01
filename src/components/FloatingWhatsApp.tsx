import { useState } from 'react';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { WhatsAppIcon } from '@/components/whatsapp/WhatsAppIcon';
import { WhatsAppPopup } from '@/components/whatsapp/WhatsAppPopup';

/**
 * Floating click-to-chat button. Admins can hide it from Business settings;
 * on mobile it sits above the sticky booking bar so it never overlaps it.
 *
 * Clicking it opens the contact popup (two team members) rather than jumping
 * straight to a single number, so it always works — even before a WhatsApp
 * Business number has been configured.
 */
export function FloatingWhatsApp() {
  const business = useOptionalBusiness();
  const [hint, setHint] = useState(false);
  const [open, setOpen] = useState(false);
  const enabled = business?.whatsappFloatingEnabled ?? true;
  if (!enabled) return null;

  return (
    <>
      <div
        className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2 print:hidden md:bottom-5 md:right-5"
        onMouseEnter={() => setHint(true)}
        onMouseLeave={() => setHint(false)}
      >
        {hint && (
          <div className="max-w-[240px] rounded-xl border border-line bg-white p-3 text-xs leading-relaxed text-navy-700 shadow-card-hover">
            Questions about your trip? Chat with our team.
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label="Chat with our travel team on WhatsApp"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-float transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
        >
          <WhatsAppIcon size={25} />
        </button>
      </div>

      <WhatsAppPopup open={open} onClose={() => setOpen(false)} />
    </>
  );
}
