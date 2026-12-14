// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

vi.mock('../../src/context/SettingsContext', () => ({
  useBusiness: () => ({ whatsapp: '9876543210' }),
  useOptionalBusiness: () => ({ whatsapp: '9876543210' }),
}));

import { HomeFaresSection } from '../../src/components/home/HomeFaresSection';

function renderSection() {
  return render(
    <MemoryRouter>
      <HomeFaresSection />
    </MemoryRouter>,
  );
}

describe('HomeFaresSection', () => {
  it('renders the exact section copy and eight category filters', async () => {
    renderSection();

    expect(await screen.findByRole('heading', {
      level: 2,
      name: 'Tempo Traveller & Cab Rental Prices in Ahmedabad',
    })).toBeInTheDocument();
    expect(screen.getByText('OUR FARES')).toBeInTheDocument();
    expect(screen.getByText('Explore our comfortable vehicles for local travel, airport transfers, family trips, group journeys and outstation tours from Ahmedabad.')).toBeInTheDocument();
    expect(screen.getByText('The per-km rates shown below are confirmed for the listed vehicles. Your final fare is confirmed for your route and dates before booking.')).toBeInTheDocument();

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'All Vehicles', 'Sedan', 'SUV', 'Urbania', 'Tempo Traveller', 'Mini Bus', 'Luxury Bus', 'Sleeper Bus',
    ]);
  });

  it('shows six cards initially and a truthful Load More count', async () => {
    renderSection();

    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(6);
    expect(screen.getByText('3 more vehicles available')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Explore More Vehicles/ }));

    await waitFor(() => {
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(9);
    });
    expect(screen.queryByText(/more vehicles available/)).not.toBeInTheDocument();
  });

  it('filters by category and keeps the responsive grid populated', async () => {
    renderSection();

    fireEvent.click(screen.getByRole('tab', { name: 'Urbania' }));

    await waitFor(() => {
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    });
    expect(screen.getByRole('heading', { level: 3, name: 'Urbania' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Explore More Vehicles/ })).not.toBeInTheDocument();
  });

  it('uses Admin-published copy and fare rows instead of the local demo list', async () => {
    fakeSupabase.on('site_content', () => ({
      data: {
        data: {
          eyebrow: 'LIVE FARES',
          title: 'Admin-managed fare heading',
          description: 'Admin description',
          supportingText: 'Admin supporting text',
          bookLabel: 'Reserve',
          quoteLabel: 'Ask for quote',
          whatsappLabel: 'Ask on WhatsApp',
          loadMoreLabel: 'More Vehicles',
          showDemoFares: false,
        },
      },
    }));
    fakeSupabase.on('home_fare_vehicles', () => ({
      data: [{
        id: '22222222-2222-2222-2222-222222222222',
        slug: 'fare-minibus',
        booking_slug: 'demo-mini-bus',
        name: 'Admin Mini Bus',
        category_slug: 'minibus',
        category_label: 'Mini Bus',
        seats: 25,
        ac: true,
        luggage: 'Large luggage bay',
        features: ['Group transfers'],
        description: 'Admin-created card',
        image_url: '',
        pricing_type: 'custom_quote',
        starting_fare: null,
        pricing_unit: '',
        custom_price_label: 'Price on Request',
        sort_order: 1,
        featured: true,
        published: true,
        source: 'admin',
      }],
    }));

    renderSection();

    expect(await screen.findByRole('heading', {
      level: 2,
      name: 'Admin-managed fare heading',
    })).toBeInTheDocument();
    expect(screen.getByText('LIVE FARES')).toBeInTheDocument();
    expect(screen.getByText('Admin supporting text')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3, name: 'Admin Mini Bus' })).toBeInTheDocument();
    expect(screen.getByText('Price on Request')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ask for quote/ })).toHaveAttribute(
      'href',
      '/book?category=minibus&vehicle=demo-mini-bus&seats=25',
    );
    expect(screen.queryByRole('link', { name: /Get a Quote/ })).not.toBeInTheDocument();
  });

  it('preselects a quote-only vehicle and builds the exact WhatsApp message', async () => {
    renderSection();

    const quoteLinks = await screen.findAllByRole('link', { name: /Get a Quote/ });
    expect(quoteLinks[0]).toHaveAttribute('href', '/book?category=suv&vehicle=demo-innova&seats=7');

    const whatsapp = screen.getByRole('button', { name: 'WhatsApp Enquiry for Dzire' });
    expect(whatsapp).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(whatsapp);

    const dialog = screen.getByRole('dialog', { name: /chat with our travel team/i });
    const link = within(dialog).getByRole('link', { name: 'Chat with Anshul Tiwari on WhatsApp' });
    const href = link.getAttribute('href') ?? '';
    expect(href.startsWith('https://wa.me/919106453735?text=')).toBe(true);
    expect(decodeURIComponent(href.split('?text=')[1] ?? '')).toBe(
      'Hello Riddhi Tour & Travels,\n\n'
      + 'I would like to enquire about booking the following vehicle:\n\n'
      + 'Vehicle: Dzire\n'
      + 'Trip Type: Outstation\n'
      + 'Pickup Location: [Pickup location]\n'
      + 'Destination: [Destination]\n'
      + 'Travel Date: [Date]\n'
      + 'Passengers: [Number]\n\n'
      + 'Please share availability and the final quotation.\n\n'
      + 'Thank you.',
    );
  });
});
