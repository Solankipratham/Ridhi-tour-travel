import { useSearchParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { BookingWidget } from '@/components/BookingWidget';
import { SectionHeader } from '@/components/home/SectionHeader';
import { BOOKING_TYPES, type BookingType } from '@/lib/booking';
import { DEMO_VEHICLES_BY_SLUG } from '@/data/demoVehicles';
import { canonicalCategorySlug, isUuid } from '@/lib/fleet';
import { CheckCircle2, Clock3, ShieldCheck, ClipboardList } from 'lucide-react';
import { useSiteContent } from '@/hooks/useSiteContent';

const DEFAULT_BOOKING_COPY = {
  eyebrow: 'Booking desk',
  title: "Tell us where you're going. We'll handle the rest.",
  description: 'Choose from our available travel services. Submit an enquiry and our team will confirm availability and the final fare — no advance payment required at this step.',
  seoTitle: 'Book a Taxi, Cab or Tour Package',
  seoDescription: 'Book one-way taxis, round trips, airport transfers, local rentals and corporate transport in Ahmedabad. No payment needed to enquire.',
  stepsEyebrow: 'Simple by design',
  stepsTitle: 'From enquiry to doorstep',
  stepsDescription: 'A clear process with a real person reviewing every request.',
};

const STEPS = [
  { icon: ClipboardList, title: 'Share your journey', text: 'Pick the service, route, date and vehicle preference.' },
  { icon: CheckCircle2, title: 'We review & quote', text: 'Our team checks availability and shares a transparent final fare.' },
  { icon: ShieldCheck, title: 'Confirm & travel', text: 'Confirm the booking, meet your driver and enjoy the ride.' },
];

export default function Booking() {
  const [params] = useSearchParams();
  const { data: copy } = useSiteContent('booking-section', DEFAULT_BOOKING_COPY);
  const requested = params.get('type') as BookingType | null;
  const initialType = BOOKING_TYPES.some((t) => t.value === requested) ? requested! : 'one_way';

  const vehicleParam = params.get('vehicle') ?? '';
  const demoVehicle = DEMO_VEHICLES_BY_SLUG.get(vehicleParam);
  const initialCategorySlug = canonicalCategorySlug(params.get('category')) ?? demoVehicle?.categorySlug ?? '';
  const initialVehicleId = !demoVehicle && isUuid(vehicleParam) ? vehicleParam : '';
  const seatsParam = Number(params.get('seats'));
  const initialPassengers = Number.isFinite(seatsParam) && seatsParam >= 1 && seatsParam <= 60
    ? String(Math.round(seatsParam))
    : '1';

  return (
    <>
      <Seo
        title={copy.seoTitle}
        description={copy.seoDescription}
        path="/book"
      />

      <section className="surface-dark relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(201,169,110,0.16),transparent_45%)]" aria-hidden />
        <div className="container-site relative py-14 lg:py-20">
          <p className="section-eyebrow-inverse">{copy.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-tight text-white sm:text-5xl">{copy.title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-navy-300">{copy.description}</p>
        </div>
      </section>

      <section className="container-site -mt-8 relative z-10 pb-16 lg:-mt-12 lg:pb-24">
        <BookingWidget
          initialType={initialType}
          initialVehicleId={initialVehicleId}
          initialCategorySlug={initialCategorySlug}
          initialVehicleParam={demoVehicle ? vehicleParam : ''}
          initialVehicleLabel={demoVehicle?.name ?? ''}
          initialPassengers={initialPassengers}
        />
      </section>

      <section className="border-y border-line bg-white py-14 lg:py-20">
        <div className="container-site">
          <SectionHeader
            eyebrow={copy.stepsEyebrow}
            title={copy.stepsTitle}
            description={copy.stepsDescription}
          />
          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.title} className="card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
                    <step.icon size={20} aria-hidden />
                  </span>
                  <span className="font-display text-2xl font-semibold text-navy-200">0{i + 1}</span>
                </div>
                <h3 className="mb-2 font-display text-lg font-semibold text-navy-950">{step.title}</h3>
                <p className="text-sm leading-relaxed text-navy-600">{step.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-semibold text-navy-500">
            <span className="inline-flex items-center gap-2"><Clock3 size={15} className="text-gold-500" aria-hidden /> Enquiries reviewed promptly</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-gold-500" aria-hidden /> No payment to enquire</span>
            <span className="inline-flex items-center gap-2"><CheckCircle2 size={15} className="text-gold-500" aria-hidden /> Fare confirmed before travel</span>
          </div>
        </div>
      </section>
    </>
  );
}
