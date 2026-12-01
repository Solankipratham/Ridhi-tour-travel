
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Phone, MessageCircle } from 'lucide-react';
import { SiWhatsapp } from 'react-icons/si';

const WHATSAPP_CONTACTS = [
  {
    name: 'Anshul Tiwari',
    number: '9106453735',
    phone: '919106453735',
  },
  {
    name: 'Dhirendra Solanki',
    number: '9685380100',
    phone: '919685380100',
  },
];

const DEFAULT_MESSAGE =
  'Hello, I would like to enquire about travel services from Riddhi Tour & Travels.';

export function WhatsAppContactPopup({
  open,
  onClose,
  message = DEFAULT_MESSAGE,
}) {
  useEffect(() => {
    if (!open) return;

    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open, onClose]);

  const openWhatsApp = (phone) => {
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-navy-950/55 px-4 py-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="whatsapp-popup-title"
            className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl"
            initial={{ opacity: 0, y: 25, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.97 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {/* Header */}
            <div className="relative overflow-hidden bg-navy-950 px-6 py-6 text-white">
              <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full border border-gold-400/20" />
              <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full border border-gold-400/20" />

              <button
                type="button"
                onClick={onClose}
                aria-label="Close WhatsApp contact popup"
                className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-gold-400"
              >
                <X size={18} />
              </button>

              <div className="relative">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-lg">
                  <SiWhatsapp size={25} />
                </div>

                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-gold-400">
                  Riddhi Tour & Travels
                </p>

                <h2
                  id="whatsapp-popup-title"
                  className="text-xl font-semibold tracking-tight sm:text-2xl"
                >
                  Chat with our travel team
                </h2>

                <p className="mt-2 text-sm leading-6 text-white/65">
                  Choose a contact to discuss your journey, booking or travel
                  enquiry.
                </p>
              </div>
            </div>

            {/* Contacts */}
            <div className="space-y-3 p-5 sm:p-6">
              {WHATSAPP_CONTACTS.map((contact, index) => (
                <div
                  key={contact.phone}
                  className="group rounded-xl border border-gray-200 bg-white p-4 transition-all duration-200 hover:border-gold-400 hover:bg-gray-50 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-950 text-sm font-semibold text-gold-400">
                      {contact.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-navy-950">
                        {contact.name}
                      </p>

                      <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                        <Phone size={13} />
                        +{contact.phone}
                      </p>
                    </div>

                    <span className="hidden rounded-full bg-gold-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-gold-700 sm:inline-flex">
                      Contact {index + 1}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openWhatsApp(contact.phone)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1fbd59] focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
                  >
                    <SiWhatsapp size={18} />
                    Chat on WhatsApp
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-lg px-4 py-2.5 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-navy-950"
              >
                Cancel
              </button>
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 bg-gray-50 px-5 py-3 text-center">
              <p className="text-xs text-gray-500">
                We are happy to help plan your next journey.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
