import { describe, expect, it } from 'vitest';
import {
  WHATSAPP_SETTINGS_KEYS,
  WHATSAPP_UNAVAILABLE_LABEL,
  TEAM_WHATSAPP_MESSAGE,
  bookingEnquiryMessage,
  destinationEnquiryMessage,
  enquiryFormMessage,
  enquirySummaryMessage,
  formatWhatsAppNumber,
  genericEnquiryMessage,
  isWhatsappLink,
  packageEnquiryMessage,
  resolveFloatingButton,
  resolveWhatsappNumber,
  serviceEnquiryMessage,
  teamContactLink,
  vehicleEnquiryMessage,
  whatsappDigits,
  whatsappLink,
} from '../../src/lib/whatsapp';

describe('WhatsApp business configuration', () => {
  it('normalises Indian numbers and never invents an international link', () => {
    expect(whatsappDigits('9685380100')).toBe('919685380100');
    expect(whatsappDigits('+91 91064 53735')).toBe('919106453735');
    expect(whatsappDigits('09685380100')).toBe('919685380100');
    expect(whatsappDigits('12345')).toBe('');
  });

  it('keeps every link blank until a business number is configured', () => {
    expect(WHATSAPP_UNAVAILABLE_LABEL).toBe('WhatsApp enquiries coming soon');
    expect(whatsappLink('Hello & welcome')).toBe('');
    expect(whatsappLink('Hello', '')).toBe('');
    expect(whatsappLink('Hello', '12345')).toBe('');
    expect(isWhatsappLink('')).toBe(false);
  });

  it('builds a prefilled link once the business number is configured', () => {
    const href = whatsappLink('Hello & welcome', '9876543210');
    expect(href).toBe('https://wa.me/919876543210?text=Hello%20%26%20welcome');
    expect(isWhatsappLink(href)).toBe(true);
  });

  it('never uses the published personal call numbers as WhatsApp destinations', () => {
    for (const personalNumber of ['9685380100', '9106453735']) {
      expect(whatsappLink('Hello', personalNumber)).toBe('');
    }
    expect(resolveWhatsappNumber({
      [WHATSAPP_SETTINGS_KEYS.businessNumber]: '9685380100',
      [WHATSAPP_SETTINGS_KEYS.legacyNumber]: '9106453735',
    }, '9685380100')).toBe('');
  });

  it('resolves CMS settings before the environment fallback', () => {
    expect(resolveWhatsappNumber()).toBe('');
    expect(resolveWhatsappNumber({}, '9876543210')).toBe('919876543210');
    expect(resolveWhatsappNumber({ [WHATSAPP_SETTINGS_KEYS.businessNumber]: '+91 98765 43210' }, '9123456789'))
      .toBe('919876543210');
    expect(resolveWhatsappNumber({
      get: (key) => (key === WHATSAPP_SETTINGS_KEYS.businessNumber ? '9876543210' : undefined),
    })).toBe('919876543210');
    expect(resolveWhatsappNumber({ [WHATSAPP_SETTINGS_KEYS.businessNumber]: '12345' }, '9876543210'))
      .toBe('919876543210');
  });

  it('keeps the floating button setting independent of the number', () => {
    expect(resolveFloatingButton()).toBe(true);
    expect(resolveFloatingButton({ [WHATSAPP_SETTINGS_KEYS.floatingButton]: '0' })).toBe(false);
    expect(resolveFloatingButton({ [WHATSAPP_SETTINGS_KEYS.floatingButton]: 'yes' })).toBe(true);
  });
});

describe('WhatsApp message builders', () => {
  it('uses the exact vehicle enquiry template with known journey details', () => {
    expect(vehicleEnquiryMessage({
      vehicle: 'Innova Crysta',
      tripType: 'Outstation',
      pickupLocation: 'Ahmedabad',
      destination: 'Udaipur',
      travelDate: '2026-12-15',
      passengers: 6,
    })).toBe(
      'Hello Riddhi Tour & Travels,\n\n'
      + 'I would like to enquire about booking the following vehicle:\n\n'
      + 'Vehicle: Innova Crysta\n'
      + 'Trip Type: Outstation\n'
      + 'Pickup Location: Ahmedabad\n'
      + 'Destination: Udaipur\n'
      + 'Travel Date: 2026-12-15\n'
      + 'Passengers: 6\n\n'
      + 'Please share availability and the final quotation.\n\n'
      + 'Thank you.',
    );
  });

  it('keeps the exact prompts for details that are not known yet', () => {
    const message = vehicleEnquiryMessage({ vehicle: 'Dzire' });
    expect(message).toContain('Vehicle: Dzire');
    expect(message).toContain('Trip Type: Outstation');
    expect(message).toContain('Pickup Location: [Pickup location]');
    expect(message).toContain('Destination: [Destination]');
    expect(message).toContain('Travel Date: [Date]');
    expect(message).toContain('Passengers: [Number]');
  });

  it('uses the exact service enquiry copy for the four published services', () => {
    expect(serviceEnquiryMessage('corporate')).toBe(
      'Hello, I would like to enquire about corporate travel services. Please share your packages and pricing.',
    );
    expect(serviceEnquiryMessage('round_trip')).toBe(
      'Hello, I am planning an outstation trip. Please help me with vehicle availability, pricing and booking.',
    );
    expect(serviceEnquiryMessage('airport_pickup')).toBe(
      'Hello, I need airport pickup/drop service. Please contact me regarding availability and pricing.',
    );
    expect(serviceEnquiryMessage('local_rental')).toBe(
      'Hello, I am interested in booking a city tour. Please share available options and pricing.',
    );
    expect(serviceEnquiryMessage('airport_drop')).toBe(serviceEnquiryMessage('airport_pickup'));
  });

  it('includes every enquiry form field in a structured message', () => {
    const message = enquiryFormMessage({
      name: 'Test Traveller',
      phone: '9876543210',
      email: 'traveller@example.com',
      pickupLocation: 'New Ranip',
      destination: 'Goa',
      travelDate: '2026-12-10',
      returnDate: '2026-12-15',
      passengers: 4,
      vehiclePreference: 'Ertiga',
      tripType: 'Outstation',
      additionalMessage: 'Need one child seat.',
    });

    for (const line of [
      'Name: Test Traveller',
      'Phone: 9876543210',
      'Email: traveller@example.com',
      'Pickup Location: New Ranip',
      'Destination: Goa',
      'Travel Date: 2026-12-10',
      'Return Date: 2026-12-15',
      'Passengers: 4',
      'Vehicle Preference: Ertiga',
      'Trip Type: Outstation',
      'Additional Message: Need one child seat.',
    ]) {
      expect(message).toContain(line);
    }
  });

  it('maps booking widget values into the same full enquiry format', () => {
    const message = bookingEnquiryMessage({
      bookingType: 'round_trip',
      name: 'Booking Traveller',
      phone: '9876543210',
      email: 'booking@example.com',
      pickupLocation: 'Ahmedabad',
      destination: 'Jaipur',
      travelDate: '2026-12-10',
      returnDate: '2026-12-14',
      passengers: 5,
      vehiclePreference: 'Innova Crysta',
      additionalMessage: 'Two senior citizens travelling.',
    });

    expect(message).toContain('Trip Type: Outstation / Round Trip');
    expect(message).toContain('Return Date: 2026-12-14');
    expect(message).toContain('Vehicle Preference: Innova Crysta');
    expect(message).toContain('Additional Message: Two senior citizens travelling.');
  });

  it('uses the airport field for pickups and adds corporate billing details', () => {
    const airport = bookingEnquiryMessage({
      bookingType: 'airport_pickup',
      name: 'Airport Traveller',
      phone: '9876543210',
      airport: 'Ahmedabad Airport (AMD)',
      travelDate: '2026-12-20',
      passengers: 2,
    });
    expect(airport).toContain('Pickup Location: Ahmedabad Airport (AMD)');
    expect(airport).toContain('Trip Type: Airport Pickup');

    const corporate = bookingEnquiryMessage({
      bookingType: 'corporate',
      name: 'Office Manager',
      phone: '9876543210',
      companyName: 'Acme Pvt Ltd',
      gstin: 'GSTIN-24ABCDE1234F1Z5',
      travelDate: '2026-12-21',
      passengers: 12,
    });
    expect(corporate).toContain('Company: Acme Pvt Ltd');
    expect(corporate).toContain('GSTIN: GSTIN-24ABCDE1234F1Z5');
  });

  it('builds package, destination and generic enquiry messages', () => {
    expect(packageEnquiryMessage('Goa Beach Escape')).toBe(
      "Hello Riddhi Tour & Travels, I'm interested in the package: Goa Beach Escape. Could you share more details?",
    );
    expect(destinationEnquiryMessage('Kerala')).toBe(
      'Hello Riddhi Tour & Travels, I would like to enquire about trips to Kerala. Please share available packages, vehicle options and pricing.',
    );
    expect(genericEnquiryMessage()).toBe('Hello Riddhi Tour & Travels, I have a travel enquiry.');
    expect(genericEnquiryMessage('a booking')).toBe(
      'Hello Riddhi Tour & Travels, I would like to enquire about a booking.',
    );
  });
});

describe('team contact popup links', () => {
  it('uses the exact required default greeting', () => {
    expect(TEAM_WHATSAPP_MESSAGE).toBe(
      'Hello, I would like to enquire about travel services from Riddhi Tour & Travels.',
    );
  });

  it('builds a real, encoded wa.me link for both configured team contacts', () => {
    const anshul = teamContactLink(TEAM_WHATSAPP_MESSAGE, '9106453735');
    const dhirendra = teamContactLink(TEAM_WHATSAPP_MESSAGE, '+91 96853 80100');

    expect(anshul).toBe(
      `https://wa.me/919106453735?text=${encodeURIComponent(TEAM_WHATSAPP_MESSAGE)}`,
    );
    expect(dhirendra).toBe(
      `https://wa.me/919685380100?text=${encodeURIComponent(TEAM_WHATSAPP_MESSAGE)}`,
    );
    expect(isWhatsappLink(anshul)).toBe(true);
    expect(anshul).toContain('%20');
    expect(anshul).not.toContain(' ');
  });

  it('refuses to build a link from a missing or malformed number', () => {
    expect(teamContactLink('Hello', '')).toBe('');
    expect(teamContactLink('Hello', null)).toBe('');
    expect(teamContactLink('Hello', '12345')).toBe('');
  });

  it('still blocks those same numbers for generic business CTAs', () => {
    // The popup-specific builder is the ONLY sanctioned use of the team
    // numbers; every other WhatsApp CTA keeps the business-number guard.
    expect(whatsappLink('Hello', '9106453735')).toBe('');
    expect(whatsappLink('Hello', '9685380100')).toBe('');
  });

  it('formats contact numbers for display without changing the digits', () => {
    expect(formatWhatsAppNumber('9106453735')).toBe('+91 91064 53735');
    expect(formatWhatsAppNumber('9685380100')).toBe('+91 96853 80100');
    expect(formatWhatsAppNumber('+91 98765 43210')).toBe('+91 98765 43210');
    expect(formatWhatsAppNumber('')).toBe('—');
    expect(formatWhatsAppNumber(null)).toBe('—');
  });

  it('builds a post-submit summary containing only the fields provided', () => {
    const message = enquirySummaryMessage({
      name: 'Test Traveller',
      phone: '+919876543210',
      email: 'traveller@example.com',
      destination: 'Goa',
      message: 'Family of four, December week.',
    });

    expect(message).toContain('Name: Test Traveller');
    expect(message).toContain('Phone: +919876543210');
    expect(message).toContain('Email: traveller@example.com');
    expect(message).toContain('Destination: Goa');
    expect(message).toContain('Message: Family of four, December week.');
    // Nothing the customer never typed.
    expect(message).not.toContain('Pickup Location');
    expect(message).not.toContain('Vehicle Preference');
    expect(message).not.toContain('—');
  });
});
