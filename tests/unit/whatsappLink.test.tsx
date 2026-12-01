// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { WhatsAppContactLinks } from '../../src/components/whatsapp/WhatsAppContactLinks';
import { WhatsAppLink } from '../../src/components/whatsapp/WhatsAppLink';

vi.mock('../../src/context/SettingsContext', () => {
  const business = () => ({
    phone: '',
    email: '',
    whatsapp: '',
    address: '',
    hours: '',
    whatsappFloatingEnabled: true,
    get: () => undefined,
    ready: true,
  });
  return { useBusiness: business, useOptionalBusiness: business };
});

const MESSAGE = 'Hello Riddhi Tour & Travels, I would like a Dzire.';

describe('WhatsApp CTAs open the premium contact popup', () => {
  it('opens with the caller message prefilled even when no business number exists', () => {
    const { container } = render(
      <WhatsAppLink message={MESSAGE} ariaLabel="WhatsApp enquiry for Dzire">
        WhatsApp enquiry
      </WhatsAppLink>,
    );

    const button = screen.getByRole('button', { name: 'WhatsApp enquiry for Dzire' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);

    fireEvent.click(button);

    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const anshul = screen.getByRole('link', { name: 'Chat with Anshul Tiwari on WhatsApp' });
    expect(anshul).toHaveAttribute('href', `https://wa.me/919106453735?text=${encodeURIComponent(MESSAGE)}`);
    expect(anshul).toHaveAttribute('target', '_blank');

    const dhirendra = screen.getByRole('link', { name: 'Chat with Dhirendra Solanki on WhatsApp' });
    expect(dhirendra).toHaveAttribute('href', `https://wa.me/919685380100?text=${encodeURIComponent(MESSAGE)}`);
    expect(dhirendra).toHaveAttribute('target', '_blank');
  });

  it('keeps the shared card CTA active and uses the team popup', () => {
    const { container } = render(
      <WhatsAppContactLinks message={MESSAGE} label="WhatsApp enquiry" ariaContext="Dzire" compact />,
    );

    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp enquiry for Dzire' }));

    expect(screen.getByRole('heading', { name: 'Chat with our travel team' })).toBeInTheDocument();
    expect(screen.getByText('Anshul Tiwari')).toBeInTheDocument();
    expect(screen.getByText('Dhirendra Solanki')).toBeInTheDocument();
  });
});
