/**
 * Shared FAQ content shape and fallback copy.
 *
 * `site_content.faqs` is the single admin-editable source of truth. The wider
 * set of keys supports both the full FAQ page and the shorter homepage FAQ
 * section without either view overwriting fields managed by the other.
 */
export interface FaqItem {
  question: string;
  answer: string;
}

export interface FaqContent {
  eyebrow: string;
  title: string;
  description: string;
  heroTitle: string;
  heroDescription: string;
  sectionEyebrow: string;
  sectionTitle: string;
  sectionDescription: string;
  linkLabel: string;
  faqs: FaqItem[];
}

export const DEFAULT_FAQ_CONTENT: FaqContent = {
  eyebrow: 'Good to know',
  title: 'Frequently asked questions',
  description: "Can't find what you're looking for? Our team is happy to help.",
  heroTitle: 'Questions? Answered.',
  heroDescription: 'Everything you need to know about enquiring, confirming and travelling with us.',
  sectionEyebrow: 'Good to know',
  sectionTitle: 'Frequently asked questions',
  sectionDescription: "Can't find what you're looking for? Our team is one message away.",
  linkLabel: 'More questions',
  faqs: [
    {
      question: 'How do I book a cab or tour package?',
      answer: 'Use the booking form for your service, or call/WhatsApp us with your route and dates. Our team confirms availability and shares a clear quotation before you commit.',
    },
    {
      question: 'Do I need to pay when I submit an enquiry?',
      answer: 'No. Enquiries are free. We review the route, confirm availability and agree the fare with you before any payment is discussed.',
    },
    {
      question: 'How do I know my booking is confirmed?',
      answer: 'You receive a booking reference when you enquire. Track Booking shows the current status; a booking is only confirmed once our team updates it to confirmed.',
    },
    {
      question: 'Can I change my pickup location or travel date?',
      answer: 'Yes. Contact us with your booking reference and we will update the details, subject to availability and any fare difference.',
    },
    {
      question: 'Are toll, parking and driver allowance included?',
      answer: 'These vary by route. Your quotation explains exactly what is included before confirmation.',
    },
    {
      question: 'Which travel services can I enquire about?',
      answer: 'One-way journeys, round trips, airport pickups and drops, local rentals, tour packages and corporate travel are all available through the booking form.',
    },
    {
      question: 'Can I customise a tour itinerary?',
      answer: 'Yes. Share your dates, group size, preferred pace and budget. We will prepare a personalised itinerary and quotation for your review.',
    },
    {
      question: 'What details help you quote fastest?',
      answer: 'Pickup and drop locations, travel date and time, passenger count, luggage and any vehicle preference. Airport enquiries should also include the flight number.',
    },
  ],
};

/** Accepts both the current `{question, answer}` shape and legacy `{q, a}` rows. */
export function normalizeFaqItems(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row): FaqItem => {
      if (!row || typeof row !== 'object') return { question: '', answer: '' };
      const item = row as Record<string, unknown>;
      return {
        question: String(item.question ?? item.q ?? '').trim(),
        answer: String(item.answer ?? item.a ?? '').trim(),
      };
    })
    .filter((item) => item.question && item.answer);
}
