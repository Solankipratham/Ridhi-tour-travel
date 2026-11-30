import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOME_FARES_COPY,
  DEMO_HOME_FARE_VEHICLES,
  HOME_FARE_FILTERS,
  homeFareBookingHref,
  homeFareWhatsappMessage,
  type HomeFareVehicle,
} from '../../src/data/homeFares';
import { DEMO_VEHICLES } from '../../src/data/demoVehicles';
import { formatHomeFarePrice, normalizeHomeFareVehicle } from '../../src/lib/homeFares';

const EXPECTED_NAMES = [
  'Dzire',
  'Hyundai Aura',
  'Ertiga',
  'Innova',
  'Innova Crysta',
  'Tempo Traveller',
  'Urbania',
  'Mini Bus',
  'Sedan Car',
];

function fare(name: string): HomeFareVehicle {
  const vehicle = DEMO_HOME_FARE_VEHICLES.find((item) => item.name === name);
  if (!vehicle) throw new Error(`Missing fare card: ${name}`);
  return vehicle;
}

describe('Home fares demo data', () => {
  it('uses the exact required copy', () => {
    expect(DEFAULT_HOME_FARES_COPY).toMatchObject({
      eyebrow: 'OUR FARES',
      title: 'Tempo Traveller & Cab Rental Prices in Ahmedabad',
      description: 'Explore our comfortable vehicles for local travel, airport transfers, family trips, group journeys and outstation tours from Ahmedabad.',
      supportingText: 'The per-km rates shown below are confirmed for the listed vehicles. Your final fare is confirmed for your route and dates before booking.',
      bookLabel: 'Book This Vehicle',
      quoteLabel: 'Get a Quote',
      whatsappLabel: 'WhatsApp Enquiry',
      loadMoreLabel: 'Explore More Vehicles',
    });
  });

  it('contains the nine requested vehicles with unique local images', () => {
    expect(DEMO_HOME_FARE_VEHICLES.map((vehicle) => vehicle.name)).toEqual(EXPECTED_NAMES);
    expect(new Set(DEMO_HOME_FARE_VEHICLES.map((vehicle) => vehicle.imageUrl)).size).toBe(9);
    expect(DEMO_HOME_FARE_VEHICLES.every((vehicle) =>
      vehicle.ac && vehicle.seats > 0 && vehicle.imageUrl.startsWith('/images/vehicles/demo/'),
    )).toBe(true);
  });

  it('has one fare card per central vehicle record', () => {
    expect(DEMO_HOME_FARE_VEHICLES.map((vehicle) => vehicle.bookingSlug)).toEqual(
      DEMO_VEHICLES.map((vehicle) => vehicle.slug),
    );
    expect(DEMO_HOME_FARE_VEHICLES.map((vehicle) => vehicle.name)).toEqual(
      DEMO_VEHICLES.map((vehicle) => vehicle.name),
    );
  });

  it('exposes the category filters including Sedan', () => {
    expect(HOME_FARE_FILTERS.map((filter) => filter.label)).toEqual([
      'All Vehicles', 'Sedan', 'SUV', 'Urbania', 'Tempo Traveller', 'Mini Bus', 'Luxury Bus', 'Sleeper Bus',
    ]);
  });

  it('builds the exact vehicle WhatsApp enquiry template', () => {
    expect(homeFareWhatsappMessage(fare('Innova Crysta'))).toBe(
      'Hello Riddhi Tour & Travels,\n\n'
      + 'I would like to enquire about booking the following vehicle:\n\n'
      + 'Vehicle: Innova Crysta\n'
      + 'Trip Type: Outstation\n'
      + 'Pickup Location: [Pickup location]\n'
      + 'Destination: [Destination]\n'
      + 'Travel Date: [Date]\n'
      + 'Passengers: [Number]\n\n'
      + 'Please share availability and the final quotation.\n\n'
      + 'Thank you.',
    );
  });

  it('includes known journey details in the vehicle enquiry', () => {
    expect(homeFareWhatsappMessage(fare('Dzire'), {
      tripType: 'One Way',
      pickupLocation: 'Ahmedabad',
      destination: 'Goa',
      travelDate: '2026-12-15',
      passengers: 4,
    })).toBe(
      'Hello Riddhi Tour & Travels,\n\n'
      + 'I would like to enquire about booking the following vehicle:\n\n'
      + 'Vehicle: Dzire\n'
      + 'Trip Type: One Way\n'
      + 'Pickup Location: Ahmedabad\n'
      + 'Destination: Goa\n'
      + 'Travel Date: 2026-12-15\n'
      + 'Passengers: 4\n\n'
      + 'Please share availability and the final quotation.\n\n'
      + 'Thank you.',
    );
  });

  it('preselects category, vehicle and seats on the existing booking route', () => {
    expect(homeFareBookingHref(fare('Dzire'))).toBe(
      '/book?category=sedan&vehicle=demo-dzire&seats=4',
    );
    expect(homeFareBookingHref(fare('Innova Crysta'))).toBe(
      '/book?category=suv&vehicle=demo-innova-crysta&seats=7',
    );
    expect(homeFareBookingHref(fare('Tempo Traveller'))).toBe(
      '/book?category=tempo-traveller&vehicle=demo-tempo-traveller&seats=12',
    );
  });
});

describe('confirmed pricing and quote-only vehicles', () => {
  it('uses only the supplied per-km rates', () => {
    expect(fare('Dzire').startingFare).toBe(12);
    expect(fare('Hyundai Aura').startingFare).toBe(12);
    expect(fare('Sedan Car').startingFare).toBe(12);
    expect(fare('Ertiga').startingFare).toBe(14);
    expect(fare('Innova Crysta').startingFare).toBe(20);

    for (const name of ['Innova', 'Tempo Traveller', 'Urbania', 'Mini Bus']) {
      const vehicle = fare(name);
      expect(vehicle.pricingType).toBe('custom_quote');
      expect(vehicle.startingFare).toBeNull();
      expect(vehicle.customPriceLabel).toBe('Price on Request');
    }
  });

  it('formats confirmed rates from data and never invents a quote-only price', () => {
    expect(formatHomeFarePrice(fare('Dzire'))).toEqual({
      kicker: 'Starting from', amount: '₹12', unit: '/km', isQuote: false,
    });
    expect(formatHomeFarePrice(fare('Ertiga'))).toEqual({
      kicker: 'Starting from', amount: '₹14', unit: '/km', isQuote: false,
    });
    expect(formatHomeFarePrice(fare('Innova Crysta'))).toEqual({
      kicker: 'Starting from', amount: '₹20', unit: '/km', isQuote: false,
    });
    expect(formatHomeFarePrice(fare('Mini Bus'))).toEqual({
      kicker: 'Fare on request', amount: 'Price on Request', unit: '', isQuote: true,
    });
  });

  it('supports every admin pricing type', () => {
    const withPricing = (overrides: Partial<HomeFareVehicle>): HomeFareVehicle => ({
      ...fare('Dzire'),
      ...overrides,
    });
    expect(formatHomeFarePrice(withPricing({ pricingType: 'per_day', startingFare: 3500, pricingUnit: '' })).unit).toBe('/day');
    expect(formatHomeFarePrice(withPricing({ pricingType: 'local_package', startingFare: 3500, pricingUnit: '' }))).toMatchObject({ kicker: 'Local package from', unit: '/package' });
    expect(formatHomeFarePrice(withPricing({ pricingType: 'airport_transfer', startingFare: 899, pricingUnit: '' }))).toMatchObject({ kicker: 'Airport transfer from', unit: '/transfer' });
    expect(formatHomeFarePrice(withPricing({ pricingType: 'outstation', startingFare: 26, pricingUnit: '' }))).toMatchObject({ kicker: 'Outstation from', unit: '/km' });
    expect(formatHomeFarePrice(withPricing({ pricingType: 'per_hour', startingFare: 199, pricingUnit: '/hour' })).amount).toBe('₹199');
  });
});

describe('Supabase row mapping', () => {
  it('normalises numeric strings, aliases and feature lists', () => {
    const row = normalizeHomeFareVehicle({
      id: '11111111-1111-1111-1111-111111111111',
      slug: 'fare-urbania',
      booking_slug: 'demo-urbania',
      name: 'Urbania',
      category_slug: 'force-urbania',
      category_label: '',
      seats: '9',
      ac: true,
      luggage: 'Separate luggage space',
      features: 'Pushback seats, Automatic AC',
      description: 'Group travel',
      image_url: 'https://example.com/urbania.jpg',
      pricing_type: 'custom_quote',
      starting_fare: null,
      pricing_unit: '',
      custom_price_label: 'Price on Request',
      sort_order: '3',
      featured: true,
      published: true,
      source: 'admin',
    });

    expect(row.categorySlug).toBe('urbania');
    expect(row.categoryLabel).toBe('Urbania');
    expect(row.features).toEqual(['Pushback seats', 'Automatic AC']);
    expect(row.imageUrl).toBe('https://example.com/urbania.jpg');
    expect(row.seats).toBe(9);
    expect(row.source).toBe('admin');
  });

  it('falls back to a custom quote for unmapped or missing prices', () => {
    const row = normalizeHomeFareVehicle({
      id: 'row-2', slug: 'row-2', name: 'Coach', category_slug: 'luxury-coach',
      seats: 35, pricing_type: 'unknown', starting_fare: null,
    });
    expect(row.categorySlug).toBe('luxury-bus');
    expect(row.pricingType).toBe('custom_quote');
    expect(formatHomeFarePrice(row).isQuote).toBe(true);
    expect(formatHomeFarePrice(row).amount).toBe('Price on Request');
  });
});
