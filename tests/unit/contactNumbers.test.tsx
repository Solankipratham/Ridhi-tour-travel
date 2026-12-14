// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from '../helpers';
import { CONTACTS } from '../../src/lib/constants';
import { genericEnquiryMessage, teamContactLink } from '../../src/lib/whatsapp';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

vi.mock('../../src/context/SettingsContext', () => {
  const business = () => ({
    phone: '',
    email: '',
    whatsapp: '',
    address: 'New Ranip, Ahmedabad, Gujarat, India',
    hours: 'Mon – Sat · 9:00 AM – 8:00 PM IST',
    whatsappFloatingEnabled: true,
    get: () => undefined,
    ready: true,
  });
  return { useBusiness: business, useOptionalBusiness: business };
});

import Contact from '../../src/pages/Contact';
import { Footer } from '../../src/components/Footer';

describe('published contact numbers', () => {
  it('lists both numbers with names and tel links on the contact page', () => {
    const { container } = render(
      <MemoryRouter>
        <Contact />
      </MemoryRouter>,
    );

    expect(screen.getByText('9106453735 (Anshul Tiwari)')).toBeInTheDocument();
    expect(screen.getByText('9685380100 (Dhirendra Solanki)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /9106453735 \(Anshul Tiwari\)/ })).toHaveAttribute('href', 'tel:9106453735');
    expect(screen.getByRole('link', { name: /9685380100 \(Dhirendra Solanki\)/ })).toHaveAttribute('href', 'tel:9685380100');
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
  });

  it('lists both footer numbers and opens the shared WhatsApp popup without a business number', () => {
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /9106453735 \(Anshul Tiwari\)/ })).toHaveAttribute('href', 'tel:9106453735');
    expect(screen.getByRole('link', { name: /9685380100 \(Dhirendra Solanki\)/ })).toHaveAttribute('href', 'tel:9685380100');
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);

    const whatsapp = screen.getByRole('button', { name: /WhatsApp with Riddhi Tour & Travels/i });
    expect(whatsapp).toBeEnabled();
    expect(whatsapp).toHaveAttribute('aria-haspopup', 'dialog');

    fireEvent.click(whatsapp);

    expect(screen.getByRole('dialog', { name: /chat with our travel team/i })).toBeInTheDocument();
    CONTACTS.forEach((contact) => {
      const link = screen.getByRole('link', { name: `Chat with ${contact.name} on WhatsApp` });
      expect(link).toHaveAttribute('href', teamContactLink(genericEnquiryMessage(), contact.phone));
    });
  });
});
