// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import { ServicesSection } from '../../src/components/home/PremiumSections';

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
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('title', 'WhatsApp enquiries coming soon');
    }
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
  });
});
