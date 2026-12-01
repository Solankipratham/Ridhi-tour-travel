// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import { ServicesSection } from '../../src/components/home/PremiumSections';
import { SERVICE_WHATSAPP_MESSAGES } from '../../src/lib/whatsapp';

describe('ServicesSection', () => {
  it('shows the four requested services with exact descriptions', async () => {
    const { container } = render(
      <MemoryRouter>
        <ServicesSection />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Travel services for every journey' })).toBeInTheDocument();
    expect(screen.getByText('Transportation for corporate meetings, employees, events and business travel.')).toBeInTheDocument();
    expect(screen.getByText('Long-distance journeys, holidays, family trips and group travel.')).toBeInTheDocument();
    expect(screen.getByText('Airport transfers, pickups and drop-offs.')).toBeInTheDocument();
    expect(screen.getByText('Local sightseeing, city exploration and customized local trips.')).toBeInTheDocument();

    expect(screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'Corporate Travel',
      'Outstation Travel',
      'Airport Pickup & Drop',
      'City Tours',
    ]);
    const enquireButtons = screen.getAllByRole('button', { name: /^Enquire for / });
    expect(enquireButtons).toHaveLength(4);
    for (const button of enquireButtons) {
      expect(button).toBeEnabled();
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    }
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);

    fireEvent.click(enquireButtons[0]!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const anshul = screen.getByRole('link', { name: 'Chat with Anshul Tiwari on WhatsApp' });
    expect(anshul).toHaveAttribute(
      'href',
      `https://wa.me/919106453735?text=${encodeURIComponent(SERVICE_WHATSAPP_MESSAGES.corporate!)}`,
    );
  });
});
