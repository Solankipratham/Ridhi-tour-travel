import { Link } from 'react-router-dom';
import { CalendarCheck2 } from 'lucide-react';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { genericEnquiryMessage } from '@/lib/whatsapp';

/** Mobile-only booking bar. The floating WhatsApp button sits above it. */
export function MobileStickyCta() {
  return (
    <nav
      aria-label="Quick booking actions"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-lg md:hidden print:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-2">
        <Link to="/book" className="btn-gold flex-1 !min-h-[46px] !px-3 !text-sm">
          <CalendarCheck2 size={16} aria-hidden /> Book a Ride
        </Link>
        <WhatsAppContactLinks
          message={genericEnquiryMessage('a booking')}
          label="WhatsApp"
          compact
          className="shrink-0"
          primaryClassName="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 transition-colors hover:bg-[#25D366] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
        />
      </div>
    </nav>
  );
}
