// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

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

import { FloatingWhatsApp } from '../../src/components/FloatingWhatsApp';
import { WhatsAppPopup } from '../../src/components/whatsapp/WhatsAppPopup';
import { CONTACTS } from '../../src/lib/constants';
import { TEAM_WHATSAPP_MESSAGE } from '../../src/lib/whatsapp';

const ENCODED_DEFAULT = encodeURIComponent(TEAM_WHATSAPP_MESSAGE);

function openPopup() {
  render(<FloatingWhatsApp />);
  fireEvent.click(screen.getByRole('button', { name: 'Chat with our travel team on WhatsApp' }));
  return screen.getByRole('dialog');
}

describe('WhatsApp contact popup', () => {
  it('stays closed until the floating button is pressed', () => {
    render(<FloatingWhatsApp />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the required heading and both configured contacts', () => {
    const dialog = openPopup();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'wa-popup-title');
    expect(screen.getByRole('heading', { name: 'Chat with our travel team' })).toBeInTheDocument();

    expect(screen.getByText('Anshul Tiwari')).toBeInTheDocument();
    expect(screen.getByText('Dhirendra Solanki')).toBeInTheDocument();
    expect(screen.getByText('+91 91064 53735')).toBeInTheDocument();
    expect(screen.getByText('+91 96853 80100')).toBeInTheDocument();
    expect(CONTACTS).toHaveLength(2);
  });

  it('builds a correct wa.me link for each contact with the default message', () => {
    openPopup();

    const anshul = screen.getByRole('link', { name: 'Chat with Anshul Tiwari on WhatsApp' });
    expect(anshul).toHaveAttribute('href', `https://wa.me/919106453735?text=${ENCODED_DEFAULT}`);
    expect(anshul).toHaveAttribute('target', '_blank');
    expect(anshul.getAttribute('rel')).toContain('noopener');
    expect(anshul.getAttribute('rel')).toContain('noreferrer');

    const dhirendra = screen.getByRole('link', { name: 'Chat with Dhirendra Solanki on WhatsApp' });
    expect(dhirendra).toHaveAttribute('href', `https://wa.me/919685380100?text=${ENCODED_DEFAULT}`);
    expect(dhirendra).toHaveAttribute('target', '_blank');
    expect(dhirendra.getAttribute('rel')).toContain('noopener');
  });

  it('uses a caller-supplied message instead of the default greeting', () => {
    render(
      <WhatsAppPopup open onClose={() => {}} message={'Name: Test\nPhone: 9876543210'} />,
    );

    const href = screen
      .getByRole('link', { name: 'Chat with Anshul Tiwari on WhatsApp' })
      .getAttribute('href');
    expect(href).toContain(encodeURIComponent('Name: Test\nPhone: 9876543210'));
    expect(href).not.toContain(ENCODED_DEFAULT);
  });

  it('closes from the close button, an outside click and the Escape key', async () => {
    const onClose = vi.fn();
    const { rerender, unmount } = render(<WhatsAppPopup open onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Close WhatsApp contacts' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('whatsapp-popup-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);

    // Closing actually unmounts the dialog once the exit animation finishes.
    rerender(<WhatsAppPopup open={false} onClose={onClose} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 3000,
    });
    unmount();
  });

  it('never leaks a wa.me link while closed', () => {
    const { container } = render(<WhatsAppPopup open={false} onClose={() => {}} />);
    expect(container.querySelectorAll('a[href^="https://wa.me/"]')).toHaveLength(0);
  });
});
