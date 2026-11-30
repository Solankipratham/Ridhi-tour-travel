// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WhatsAppContactLinks } from '../../src/components/whatsapp/WhatsAppContactLinks';
import { WhatsAppLink } from '../../src/components/whatsapp/WhatsAppLink';
import { WHATSAPP_UNAVAILABLE_LABEL } from '../../src/lib/whatsapp';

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

describe('WhatsApp controls while the business number is blank', () => {
  it('renders a visible disabled control instead of a personal-number link', () => {
    const { container } = render(
      <WhatsAppLink message="Hello" ariaLabel="WhatsApp enquiry for Dzire">
        WhatsApp enquiry
      </WhatsAppLink>,
    );

    const button = screen.getByRole('button', {
      name: `WhatsApp enquiry for Dzire — ${WHATSAPP_UNAVAILABLE_LABEL}`,
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', WHATSAPP_UNAVAILABLE_LABEL);
    expect(button).toHaveTextContent('WhatsApp enquiry');
    expect(container.querySelector('a[href^="https://wa.me/"]')).toBeNull();
  });

  it('keeps the shared CTA visible and disabled with the coming-soon label', () => {
    const { container } = render(
      <WhatsAppContactLinks message="Hello" label="WhatsApp enquiry" ariaContext="Dzire" compact />,
    );

    expect(screen.getByRole('button', { name: new RegExp(WHATSAPP_UNAVAILABLE_LABEL) })).toBeDisabled();
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
  });
});
