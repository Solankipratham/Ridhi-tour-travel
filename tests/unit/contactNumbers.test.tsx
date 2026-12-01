// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from '../helpers';
import { TEAM_WHATSAPP_MESSAGE } from '../../src/lib/whatsapp';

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

  it('lists both numbers in the footer and keeps WhatsApp disabled while unconfigured', () => {
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /9106453735 \(Anshul Tiwari\)/ })).toHaveAttribute('href', 'tel:9106453735');
    expect(screen.getByRole('link', { name: /9685380100 \(Dhirendra Solanki\)/ })).toHaveAttribute('href', 'tel:9685380100');

    const whatsapp = screen.getByRole('button', { name: new RegExp(WHATSAPP_UNAVAILABLE_LABEL) });
    expect(whatsapp).toBeDisabled();
    expect(whatsapp).toHaveAttribute('title', WHATSAPP_UNAVAILABLE_LABEL);
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
  });
});
