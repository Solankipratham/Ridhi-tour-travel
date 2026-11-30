import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowLeftRight, Plane, PlaneLanding, Clock, BriefcaseBusiness,
  Luggage, Users, CalendarDays, MapPin, Loader2, ShieldCheck, PackageOpen,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import {
  BOOKING_TYPES, bookingTypeLabel, submitTripBooking, saveReceipt, todayISO,
  validateTripBooking, type BookingType, type TripBookingInput,
} from '@/lib/booking';
import { useBusiness } from '@/context/SettingsContext';
import { VehicleImage } from '@/components/VehicleImage';
import {
  DEMO_VEHICLES, DEMO_VEHICLES_BY_SLUG, demoVehicleImagePath,
} from '@/data/demoVehicles';
import {
  FLEET_CATEGORY_ROUTES, canonicalCategorySlug, categoryMatchesRoute, isUuid,
} from '@/lib/fleet';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import {
  bookingEnquiryMessage,
  genericEnquiryMessage,
  isWhatsappLink,
  whatsappLink,
  WHATSAPP_UNAVAILABLE_LABEL,
} from '@/lib/whatsapp';
import { useBookingServices } from '@/hooks/useSiteContent';

const TAB_ICONS: Record<BookingType, typeof ArrowRight> = {
  one_way: ArrowRight,
  round_trip: ArrowLeftRight,
  airport_pickup: Plane,
  airport_drop: PlaneLanding,
  local_rental: Clock,
  tour_package: PackageOpen,
  corporate: BriefcaseBusiness,
};

const TAB_ICONS_BY_NAME: Record<string, typeof ArrowRight> = {
  ArrowRight, ArrowLeftRight, Plane, PlaneLanding, Clock, PackageOpen, BriefcaseBusiness,
  Repeat2: ArrowLeftRight, MapPin, Building2: BriefcaseBusiness,
};

const LOCATIONS = [
  'Ahmedabad', 'New Ranip', 'Sardar Vallabhbhai Patel International Airport, Ahmedabad',
  'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot', 'Jamnagar', 'Udaipur', 'Jaipur',
  'Jodhpur', 'Jaisalmer', 'Mount Abu', 'Goa', 'Mumbai', 'Pune', 'Delhi',
];

const AIRPORTS = [
  'Sardar Vallabhbhai Patel International Airport, Ahmedabad (AMD)',
  'Chhatrapati Shivaji Maharaj International Airport, Mumbai (BOM)',
  'Indira Gandhi International Airport, Delhi (DEL)',
  'Kempegowda International Airport, Bengaluru (BLR)',
  'Jaipur International Airport (JAI)',
  'Goa International Airport, Dabolim (GOI)',
];

const DURATIONS = [
  { value: '4', label: '4 hours' },
  { value: '8', label: '8 hours' },
  { value: '12', label: '12 hours' },
  { value: '24', label: 'Full day (24 hours)' },
  { value: 'custom', label: 'Custom duration' },
];

interface VehicleCategoryRow { id: string; name: string; slug: string | null; capacity_min: number; capacity_max: number }
interface VehicleRow { id: string; name: string; seating_capacity: number; category_id: string | null; rate_per_km: number; local_rental_price: number; airport_price: number; images: string[] | null }
interface PackageRow { id: string; title: string }

const EMPTY_FORM: TripBookingInput = {
  bookingType: 'one_way',
  customerName: '', phone: '', email: '',
  pickupLocation: '', dropLocation: '', airport: '', flightNumber: '', airline: '',
  travelDate: '', travelTime: '', returnDate: '', returnTime: '', durationHours: '',
  passengers: '1', luggage: '',
  vehicleCategoryId: '', vehicleCategoryLabel: '',
  preferredVehicleId: '', preferredVehicleLabel: '',
  packageId: '', companyName: '', gstin: '', notes: '',
};

const DEMO_PREFIX = 'demo:';
const CATEGORY_PREFIX = 'category:';

function clampPassengers(value: string): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '1';
  return String(Math.max(1, Math.min(60, Math.round(parsed))));
}

function categoryValueForSlug(slug: string, categories: VehicleCategoryRow[]): string {
  const canonical = canonicalCategorySlug(slug);
  if (!canonical) return '';
  const match = categories.find((category) => categoryMatchesRoute(category, canonical));
  return match?.id ?? `${CATEGORY_PREFIX}${canonical}`;
}

function categoryLabelForValue(value: string, categories: VehicleCategoryRow[]): string {
  if (!value) return '';
  if (isUuid(value)) return categories.find((category) => category.id === value)?.name ?? '';
  const slug = canonicalCategorySlug(value.replace(CATEGORY_PREFIX, ''));
  return FLEET_CATEGORY_ROUTES.find((route) => route.slug === slug)?.label ?? '';
}

function vehicleLabelForValue(value: string, vehicles: VehicleRow[]): string {
  if (!value) return '';
  if (value.startsWith(DEMO_PREFIX)) {
    return DEMO_VEHICLES_BY_SLUG.get(value.slice(DEMO_PREFIX.length))?.name ?? '';
  }
  return vehicles.find((vehicle) => vehicle.id === value)?.name ?? '';
}

export function BookingWidget({
  initialType = 'one_way',
  initialVehicleId = '',
  initialCategorySlug = '',
  initialVehicleParam = '',
  initialVehicleLabel = '',
  initialPassengers = '1',
  compact = false,
}: {
  initialType?: BookingType;
  initialVehicleId?: string;
  initialCategorySlug?: string;
  initialVehicleParam?: string;
  initialVehicleLabel?: string;
  initialPassengers?: string;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const business = useBusiness();
  const { services: dbServices } = useBookingServices();
  const [form, setForm] = useState<TripBookingInput>({
    ...EMPTY_FORM,
    bookingType: initialType,
    vehicleCategoryId: initialCategorySlug ? `${CATEGORY_PREFIX}${canonicalCategorySlug(initialCategorySlug) ?? initialCategorySlug}` : '',
    vehicleCategoryLabel: initialCategorySlug
      ? FLEET_CATEGORY_ROUTES.find((route) => route.slug === canonicalCategorySlug(initialCategorySlug))?.label ?? ''
      : '',
    preferredVehicleId: initialVehicleParam ? `${DEMO_PREFIX}${initialVehicleParam}` : initialVehicleId,
    preferredVehicleLabel: initialVehicleLabel || DEMO_VEHICLES_BY_SLUG.get(initialVehicleParam)?.name || '',
    passengers: clampPassengers(initialPassengers),
  });
  const [categories, setCategories] = useState<VehicleCategoryRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [customDuration, setCustomDuration] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    setForm((f) => ({ ...f, bookingType: initialType }));
  }, [initialType]);

  // Keeps preselection correct when users navigate between vehicle pages
  // without a full reload (e.g. /book?vehicle=A -> /book?vehicle=B).
  useEffect(() => {
    setForm((f) => ({
      ...f,
      preferredVehicleId: initialVehicleParam ? `${DEMO_PREFIX}${initialVehicleParam}` : initialVehicleId,
      preferredVehicleLabel: initialVehicleLabel || DEMO_VEHICLES_BY_SLUG.get(initialVehicleParam)?.name || '',
      passengers: clampPassengers(initialPassengers),
    }));
  }, [initialVehicleParam, initialVehicleId, initialVehicleLabel, initialPassengers]);

  // Once DB categories load, replace a slug-only value with the real UUID when
  // one exists; otherwise the readable label is carried in the enquiry notes.
  useEffect(() => {
    if (!initialCategorySlug) return;
    setForm((f) => ({
      ...f,
      vehicleCategoryId: categoryValueForSlug(initialCategorySlug, categories),
      vehicleCategoryLabel: categoryLabelForValue(
        categoryValueForSlug(initialCategorySlug, categories), categories,
      ),
    }));
  }, [initialCategorySlug, categories]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('vehicle_categories').select('id, name, slug, capacity_min, capacity_max').eq('active', true).order('sort_order'),
      supabase.from('vehicles').select('id, name, seating_capacity, category_id, rate_per_km, local_rental_price, airport_price, images').eq('active', true).order('sort_order'),
      supabase.from('packages').select('id, title').eq('active', true).order('sort_order').limit(60),
    ]).then(([cats, vcls, pkgs]) => {
      if (cancelled) return;
      setCategories((cats.data as VehicleCategoryRow[]) ?? []);
      setVehicles((vcls.data as VehicleRow[]) ?? []);
      setPackages((pkgs.data as PackageRow[]) ?? []);
      setOptionsError(Boolean(cats.error || vcls.error || pkgs.error));
      setOptionsLoading(false);
    }).catch(() => {
      if (cancelled) return;
      setOptionsError(true);
      setOptionsLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const set = <K extends keyof TripBookingInput>(key: K, value: TripBookingInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const selectedCategory = isUuid(form.vehicleCategoryId)
    ? categories.find((category) => category.id === form.vehicleCategoryId)
    : null;
  const selectedCategorySlug = selectedCategory
    ? canonicalCategorySlug(selectedCategory.slug ?? selectedCategory.name)
    : form.vehicleCategoryId.startsWith(CATEGORY_PREFIX)
      ? canonicalCategorySlug(form.vehicleCategoryId.slice(CATEGORY_PREFIX.length))
      : null;

  const visibleVehicles = useMemo(
    () => selectedCategory
      ? vehicles.filter((vehicle) => vehicle.category_id === selectedCategory.id)
      : vehicles,
    [vehicles, selectedCategory],
  );

  const visibleDemoVehicles = useMemo(
    () => selectedCategorySlug
      ? DEMO_VEHICLES.filter((vehicle) => vehicle.categorySlug === selectedCategorySlug)
      : DEMO_VEHICLES,
    [selectedCategorySlug],
  );

  const selectedDemoVehicle = form.preferredVehicleId.startsWith(DEMO_PREFIX)
    ? DEMO_VEHICLES_BY_SLUG.get(form.preferredVehicleId.slice(DEMO_PREFIX.length))
    : undefined;
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === form.preferredVehicleId);
  const selectedVehicleName = form.preferredVehicleLabel
    || selectedDemoVehicle?.name
    || selectedVehicle?.name
    || 'Vehicle';
  // Central demo image for demo selections; the DB image for configured vehicles.
  const selectedVehicleImage = selectedDemoVehicle
    ? demoVehicleImagePath(selectedDemoVehicle.slug ?? selectedDemoVehicle.id)
    : selectedVehicle?.images?.find(Boolean) ?? null;

  const categoryOptions = useMemo(() => {
    const fixed = FLEET_CATEGORY_ROUTES.filter((route) => route.slug !== 'all').map((route) => {
      const match = categories.find((category) => categoryMatchesRoute(category, route.slug));
      return { value: match?.id ?? `${CATEGORY_PREFIX}${route.slug}`, label: route.label };
    });
    const extras = categories
      .filter((category) => !FLEET_CATEGORY_ROUTES.some((route) => categoryMatchesRoute(category, route.slug)))
      .map((category) => ({ value: category.id, label: category.name }));
    return [...fixed, ...extras];
  }, [categories]);

  const changeCategory = (value: string) => {
    setForm((f) => ({
      ...f,
      vehicleCategoryId: value,
      vehicleCategoryLabel: categoryLabelForValue(value, categories),
      preferredVehicleId: '',
      preferredVehicleLabel: '',
    }));
    setError('');
  };

  const changeVehicle = (value: string) => {
    setForm((f) => ({
      ...f,
      preferredVehicleId: value,
      preferredVehicleLabel: vehicleLabelForValue(value, vehicles),
    }));
  };

  const today = todayISO();
  const type = form.bookingType;
  const isAirport = type === 'airport_pickup' || type === 'airport_drop';
  const serviceTabs = dbServices.length
    ? dbServices.map((service) => ({
        value: service.code as BookingType,
        label: service.title,
        short: service.short_description || service.title,
        description: service.description,
        icon: TAB_ICONS_BY_NAME[service.icon] ?? TAB_ICONS[service.code as BookingType] ?? ArrowRight,
      }))
    : BOOKING_TYPES.map((item) => ({ ...item, description: '', icon: TAB_ICONS[item.value] }));
  const activeService = serviceTabs.find((item) => item.value === type);

  useEffect(() => {
    const first = dbServices[0];
    if (!first || dbServices.some((service) => service.code === type)) return;
    setForm((f) => ({ ...f, bookingType: first.code as BookingType }));
  }, [dbServices, type]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const payload: TripBookingInput = form.bookingType === 'local_rental' && form.durationHours === 'custom'
      ? { ...form, durationHours: customDuration.trim() ? `custom:${customDuration.trim()}` : '' }
      : form;

    const validationError = validateTripBooking(payload);
    if (validationError) {
      setSubmitting(false);
      setError(validationError);
      return;
    }

    // Hand off to WhatsApp only when a business number has been configured.
    // The database save is independent and never claimed as successful unless
    // the RPC actually succeeds.
    const message = bookingEnquiryMessage({
      bookingType: payload.bookingType,
      name: payload.customerName,
      phone: payload.phone,
      email: payload.email,
      pickupLocation: isAirport && payload.bookingType === 'airport_pickup'
        ? payload.airport
        : payload.pickupLocation || payload.companyName,
      destination: payload.dropLocation,
      travelDate: payload.travelDate,
      returnDate: payload.returnDate,
      passengers: payload.passengers,
      vehiclePreference: payload.preferredVehicleLabel
        || selectedDemoVehicle?.name
        || selectedVehicle?.name
        || payload.vehicleCategoryLabel
        || 'Any available vehicle',
      tripType: bookingTypeLabel(payload.bookingType),
      additionalMessage: payload.notes,
      airport: payload.airport,
      companyName: payload.companyName,
      gstin: payload.gstin,
      notes: payload.notes,
    });
    const waHref = whatsappLink(message, business.whatsapp);
    if (isWhatsappLink(waHref)) {
      window.open(waHref, '_blank', 'noopener,noreferrer');
    }

    const result = await submitTripBooking(payload);
    setSubmitting(false);
    if (!result.ok) {
      setError(isWhatsappLink(waHref)
        ? `${result.error} Your WhatsApp enquiry is ready — please send the prefilled message there.`
        : result.error);
      return;
    }
    saveReceipt(result.receipt);
    if (payload.email.trim()) {
      void supabase
        .rpc('trip_booking_id_for_email', {
          p_ref: result.receipt.bookingRef,
          p_email: payload.email.trim(),
        })
        .then(({ data: bookingId }) => {
          if (bookingId) {
            void requestEmail('send-booking-email', {
              bookingId,
              bookingSource: 'trip',
              eventType: 'booking_request_received',
            });
          }
        });
    }
    setDone(true);
    window.setTimeout(() => navigate('/booking/confirmation'), 450);
  };

  if (done) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-10 text-center">
        <CheckCircle2 size={44} className="mx-auto mb-4 text-emerald-600" aria-hidden />
        <h2 className="font-display text-2xl font-semibold text-navy-950">Enquiry saved</h2>
        <p className="mt-2 text-sm text-navy-600">Opening your confirmation…</p>
      </div>
    );
  }

  return (
    <div className={cn('min-w-0 overflow-hidden rounded-3xl border border-line bg-white shadow-card-hover', compact && 'shadow-card')}>
      {/* Booking type tabs */}
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line bg-navy-50/60 px-2 py-2 sm:px-3" role="tablist" aria-label="Booking type">
        {serviceTabs.map((item) => {
          const Icon = item.icon;
          const active = item.value === type;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setForm((f) => ({ ...f, bookingType: item.value }));
                setError('');
              }}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-sm',
                active ? 'bg-navy-950 text-white shadow-sm' : 'text-navy-600 hover:bg-white hover:text-navy-950',
              )}
            >
              <Icon size={15} aria-hidden />
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{item.short}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={onSubmit} noValidate className="p-5 sm:p-7 lg:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="section-eyebrow">Step 1 · Journey details</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-navy-950 sm:text-2xl">
              {activeService?.label ?? bookingTypeLabel(type)} booking
            </h2>
            {activeService?.description && (
              <p className="mt-1 max-w-lg text-xs leading-relaxed text-navy-600">{activeService.description}</p>
            )}
          </div>
          <span className="badge border border-gold-200 bg-gold-50 text-gold-700">
            <ShieldCheck size={12} aria-hidden /> No payment needed to enquire
          </span>
        </div>

        {error && (
          <div className="mb-5">
            <Alert type="error">{error}</Alert>
          </div>
        )}
        {optionsError && (
          <div className="mb-5">
            <Alert type="info">Some live options could not load. You can still type locations and submit an enquiry.</Alert>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Pickup / airport */}
          {isAirport ? (
            <Field label={type === 'airport_pickup' ? 'Arrival airport' : 'Departure airport'}>
              <input list="airport-list" className="input" value={form.airport} onChange={(e) => set('airport', e.target.value)} placeholder="Select or type an airport" required />
              <datalist id="airport-list">
                {AIRPORTS.map((a) => <option key={a} value={a} />)}
              </datalist>
            </Field>
          ) : type !== 'corporate' ? (
            <Field label="Pickup location">
              <input list="location-list" className="input" value={form.pickupLocation} onChange={(e) => set('pickupLocation', e.target.value)} placeholder="City, area or address" required />
            </Field>
          ) : (
            <Field label="Company name">
              <input className="input" value={form.companyName} onChange={(e) => set('companyName', e.target.value)} placeholder="Registered company name" required />
            </Field>
          )}

          {/* Drop / hotel / GST */}
          {type === 'one_way' || type === 'round_trip' || type === 'airport_drop' ? (
            <Field label={type === 'airport_drop' ? 'Drop destination / hotel' : 'Destination'}>
              <input list="location-list" className="input" value={form.dropLocation} onChange={(e) => set('dropLocation', e.target.value)} placeholder="Where do you want to go?" required />
            </Field>
          ) : type === 'airport_pickup' ? (
            <Field label="Drop destination / hotel" optional>
              <input list="location-list" className="input" value={form.dropLocation} onChange={(e) => set('dropLocation', e.target.value)} placeholder="Hotel or address in the city" />
            </Field>
          ) : type === 'corporate' ? (
            <Field label="Vehicles needed" optional>
              <input type="number" min={1} max={500} className="input" value={form.passengers} onChange={(e) => set('passengers', e.target.value)} />
            </Field>
          ) : (
            <div />
          )}

          <datalist id="location-list">
            {LOCATIONS.map((l) => <option key={l} value={l} />)}
          </datalist>

          {/* Flight details */}
          {isAirport && (
            <>
              <Field label="Flight number" optional>
                <input className="input" value={form.flightNumber} onChange={(e) => set('flightNumber', e.target.value.toUpperCase())} placeholder="e.g. AI 808" maxLength={30} />
              </Field>
              <Field label="Airline" optional>
                <input className="input" value={form.airline} onChange={(e) => set('airline', e.target.value)} placeholder="e.g. Air India" maxLength={80} />
              </Field>
            </>
          )}

          {/* Dates */}
          <Field label={type === 'airport_pickup' ? 'Arrival date' : 'Travel date'}>
            <input type="date" min={today} className="input" value={form.travelDate} onChange={(e) => set('travelDate', e.target.value)} required />
          </Field>
          <Field label={type === 'airport_pickup' ? 'Arrival time' : 'Pickup time'} optional>
            <input type="time" className="input" value={form.travelTime} onChange={(e) => set('travelTime', e.target.value)} />
          </Field>

          {type === 'round_trip' && (
            <>
              <Field label="Return date">
                <input type="date" min={form.travelDate || today} className="input" value={form.returnDate} onChange={(e) => set('returnDate', e.target.value)} required />
              </Field>
              <Field label="Return time" optional>
                <input type="time" className="input" value={form.returnTime} onChange={(e) => set('returnTime', e.target.value)} />
              </Field>
            </>
          )}

          {type === 'local_rental' && (
            <>
              <Field label="Rental duration">
                <select className="input" value={form.durationHours} onChange={(e) => set('durationHours', e.target.value)} required>
                  <option value="">Choose duration</option>
                  {DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </Field>
              {form.durationHours === 'custom' && (
                <Field label="Custom hours">
                  <input
                    type="number"
                    min={1}
                    max={720}
                    className="input"
                    value={customDuration}
                    onChange={(e) => setCustomDuration(e.target.value)}
                    placeholder="e.g. 6"
                    required
                  />
                </Field>
              )}
            </>
          )}

          {type === 'tour_package' && (
            <Field label="Tour package">
              <select className="input" value={form.packageId} onChange={(e) => set('packageId', e.target.value)} required disabled={optionsLoading}>
                <option value="">{optionsLoading ? 'Loading packages…' : 'Choose a package'}</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </Field>
          )}

          {type !== 'corporate' && (
            <>
              <Field label="Passengers">
                <div className="relative">
                  <Users size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
                  <input type="number" min={1} max={60} className="input !pl-10" value={form.passengers} onChange={(e) => set('passengers', e.target.value)} />
                </div>
              </Field>
              <Field label="Luggage" optional>
                <div className="relative">
                  <Luggage size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
                  <input className="input !pl-10" value={form.luggage} onChange={(e) => set('luggage', e.target.value)} placeholder="e.g. 2 suitcases" maxLength={120} />
                </div>
              </Field>
            </>
          )}

          {type !== 'corporate' && (
            <>
              <Field label="Vehicle Category" optional>
                <select className="input" value={form.vehicleCategoryId} onChange={(e) => changeCategory(e.target.value)}>
                  <option value="">All Vehicles / No Preference</option>
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Preferred vehicle" optional>
                <select
                  className="input"
                  value={form.preferredVehicleId}
                  onChange={(e) => changeVehicle(e.target.value)}
                  disabled={visibleVehicles.length === 0 && visibleDemoVehicles.length === 0}
                >
                  <option value="">Any available vehicle</option>
                  {visibleVehicles.length > 0 && (
                    <optgroup label="Configured fleet">
                      {visibleVehicles.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.seating_capacity} seats</option>)}
                    </optgroup>
                  )}
                  {visibleDemoVehicles.length > 0 && (
                    <optgroup label="Demo vehicles (illustrative)">
                      {visibleDemoVehicles.map((v) => (
                        <option key={v.id} value={`${DEMO_PREFIX}${v.slug ?? v.id}`}>{v.name} · {v.seating_capacity} seats</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </Field>

              {(selectedDemoVehicle || selectedVehicle) && (
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-xs text-gold-900">
                  <div className="flex min-w-0 items-center gap-3">
                    <VehicleImage
                      src={selectedVehicleImage ?? ''}
                      alt={`${selectedVehicleName} vehicle`}
                      aspect="aspect-square"
                      className="h-12 w-16 shrink-0 rounded-lg border border-gold-200 bg-white"
                    />
                    <span className="min-w-0">
                      {selectedDemoVehicle ? 'Demo vehicle selected:' : 'Vehicle selected:'}{' '}
                      <strong>{selectedVehicleName}</strong>
                      {selectedDemoVehicle && ' — illustrative only; our team will confirm the final vehicle.'}
                    </span>
                  </div>
                  <button type="button" onClick={() => changeVehicle('')} className="font-semibold underline">Clear selection</button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="my-7 flex items-center gap-3">
          <span className="hairline" />
          <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.16em] text-navy-500">Your details</span>
          <span className="hairline" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === 'corporate' ? 'Contact person' : 'Full name'}>
            <input className="input" autoComplete="name" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} placeholder="Your name" required />
          </Field>
          <Field label="Mobile number">
            <input className="input" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="98765 43210" required />
          </Field>
          <Field label="Email" optional>
            <input type="email" className="input" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder={type === 'corporate' ? 'work@company.com' : 'you@example.com'} />
          </Field>
          {type === 'corporate' ? (
            <Field label="GSTIN" optional>
              <input className="input" value={form.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} placeholder="Optional" maxLength={20} />
            </Field>
          ) : (
            <Field label="Contact preference" optional>
              <div className="flex h-[46px] items-center gap-2 rounded-xl border border-line bg-navy-50 px-4 text-xs text-navy-600">
                <MapPin size={14} className="text-gold-500" aria-hidden /> We'll call you to confirm
              </div>
            </Field>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">
            WhatsApp enquiry
          </p>
          <p className="text-[11px] leading-relaxed text-emerald-800/80">
            {business.whatsapp
              ? 'Submitting opens WhatsApp with your complete enquiry. It is also saved here only after our system confirms it.'
              : `${WHATSAPP_UNAVAILABLE_LABEL}. Please use this form — we'll confirm your enquiry by phone.`}
          </p>
        </div>

        <div className="mt-4">
          <Field label={type === 'corporate' ? 'Service & vehicle requirements' : 'Special instructions'} optional>
            <textarea
              className="input min-h-[96px] resize-y"
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder={type === 'corporate' ? 'Daily/weekly/monthly service, routes, number of vehicles, billing needs…' : 'Pickup landmarks, luggage, child seat, accessibility needs…'}
              maxLength={2000}
            />
          </Field>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-navy-500">
            <CalendarDays size={13} className="mr-1 inline text-gold-500" aria-hidden />
            Final fare and availability are confirmed by our team after review.
          </p>
          <button type="submit" disabled={submitting} className="btn-gold w-full sm:w-auto sm:px-8">
            {submitting ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Saving…</> : <>Submit enquiry <ArrowRight size={16} aria-hidden /></>}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-navy-500">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-600" aria-hidden /> Your details are used only to process this enquiry.</span>
          <WhatsAppLink
            message={genericEnquiryMessage('a booking')}
            number={business.whatsapp}
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
          >
            Prefer WhatsApp? Chat with us
          </WhatsAppLink>
        </div>
      </form>
    </div>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">
        {label} {optional && <span className="font-normal normal-case tracking-normal text-navy-500">(optional)</span>}
      </span>
      {children}
    </label>
  );
}
