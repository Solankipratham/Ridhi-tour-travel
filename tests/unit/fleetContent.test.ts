import { describe, expect, it } from 'vitest';
import { DEMO_VEHICLE_IMAGE_SOURCES, DEMO_VEHICLES } from '../../src/data/demoVehicles';
import { primaryPrice, vehicleBookingHref } from '../../src/lib/fleet';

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

function vehicle(name: string) {
  const found = DEMO_VEHICLES.find((item) => item.name === name);
  if (!found) throw new Error(`Missing vehicle: ${name}`);
  return found;
}

describe('requested vehicle fleet', () => {
  it('contains the nine vehicles once each', () => {
    expect(DEMO_VEHICLES.map((item) => item.name)).toEqual(EXPECTED_NAMES);
    expect(new Set(DEMO_VEHICLES.map((item) => item.slug)).size).toBe(9);
  });

  it('uses the supplied local photos with recorded provenance', () => {
    expect(DEMO_VEHICLES.every((item) => item.imagePath.startsWith('/images/vehicles/demo/'))).toBe(true);
    expect(DEMO_VEHICLES.every((item) => item.imagePath.endsWith('.jpg'))).toBe(true);
    expect(new Set(DEMO_VEHICLES.map((item) => item.imagePath)).size).toBe(9);
    expect(Object.keys(DEMO_VEHICLE_IMAGE_SOURCES).sort()).toEqual(
      DEMO_VEHICLES.map((item) => item.slug ?? item.id).sort(),
    );
    expect(
      DEMO_VEHICLES.every((item) => {
        const source = DEMO_VEHICLE_IMAGE_SOURCES[item.slug ?? item.id];
        return Boolean(source && (source.startsWith('https://') || source.startsWith('./vehicles/demo/')));
      }),
    ).toBe(true);
  });

  it('shows confirmed per-km rates only where supplied', () => {
    expect(primaryPrice(vehicle('Dzire'))).toMatchObject({ amount: '₹12', unit: '/km', isQuote: false });
    expect(primaryPrice(vehicle('Hyundai Aura'))).toMatchObject({ amount: '₹12', unit: '/km', isQuote: false });
    expect(primaryPrice(vehicle('Sedan Car'))).toMatchObject({ amount: '₹12', unit: '/km', isQuote: false });
    expect(primaryPrice(vehicle('Ertiga'))).toMatchObject({ amount: '₹14', unit: '/km', isQuote: false });
    expect(primaryPrice(vehicle('Innova Crysta'))).toMatchObject({ amount: '₹20', unit: '/km', isQuote: false });

    for (const name of ['Innova', 'Tempo Traveller', 'Urbania', 'Mini Bus']) {
      expect(primaryPrice(vehicle(name))).toMatchObject({ amount: 'Price on Request', isQuote: true });
      expect(vehicle(name).rate_per_km).toBeNull();
    }
  });

  it('routes sedan bookings through the new category route', () => {
    expect(vehicleBookingHref(vehicle('Dzire'))).toBe('/book?category=sedan&vehicle=demo-dzire&seats=4');
    expect(vehicleBookingHref(vehicle('Hyundai Aura'))).toBe('/book?category=sedan&vehicle=demo-hyundai-aura&seats=4');
  });
});
