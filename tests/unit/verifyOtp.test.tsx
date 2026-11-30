// @vitest-environment jsdom
// ---------------------------------------------------------------------------
// Dedicated OTP screen: 6–8 digit input, keyboard autofocus, full-code paste,
// correct flow mapping, resend, and secure email-change second step.
// Verification itself always delegates to real Supabase via AuthContext.
// ---------------------------------------------------------------------------
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  verifyOtp: vi.fn(async () => ({ error: null as string | null })),
  verifyLinkedOtp: vi.fn(async () => ({
    error: null as string | null,
    needsSecondConfirmation: false,
    currentEmail: undefined as string | undefined,
  })),
  resendOtp: vi.fn(async () => ({ error: null as string | null })),
  refreshProfile: vi.fn(async () => {}),
}));

vi.mock('@/context/AuthContext', () => ({
  RESEND_COOLDOWN_SECONDS: 0,
  OTP_MIN_LENGTH: 6,
  OTP_MAX_LENGTH: 8,
  useAuth: () => mocks,
}));

import VerifyOtp from '@/pages/auth/VerifyOtp';

interface State {
  [key: string]: unknown;
}

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function renderOtp(overrides: State = {}) {
  return render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/verify-otp',
          state: {
            method: 'email',
            identifier: 'asha@example.com',
            from: '/account',
            ...overrides,
          },
        },
      ]}
    >
      <Routes>
        <Route path="/verify-otp" element={<VerifyOtp />} />
        <Route path="/account" element={<div data-testid="destination">Account reached</div>} />
        <Route path="/account/settings" element={<div data-testid="settings">Settings reached</div>} />
        <Route path="/login" element={<div data-testid="login">Login reached</div>} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const inputs = () => screen.getAllByRole('textbox') as HTMLInputElement[];
const verifyButton = () => screen.getByRole('button', { name: /verify and continue/i }) as HTMLButtonElement;

describe('VerifyOtp screen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifyOtp.mockResolvedValue({ error: null });
    mocks.verifyLinkedOtp.mockResolvedValue({
      error: null,
      needsSecondConfirmation: false,
      currentEmail: undefined,
    });
    mocks.resendOtp.mockResolvedValue({ error: null });
  });

  it('renders eight boxes that accept the project’s 6- or 8-digit code', () => {
    renderOtp();
    expect(inputs()).toHaveLength(8);
    inputs().forEach((input, i) => {
      expect(input).toHaveAttribute('aria-label', `Digit ${i + 1}`);
      expect(input).toHaveAttribute('inputmode', 'numeric');
      expect(input).toHaveAttribute('maxlength', '1');
    });
  });

  it('autofocuses the first digit so keyboard users can type immediately', async () => {
    renderOtp();
    await waitFor(() => {
      expect(document.activeElement).toBe(inputs()[0]);
    });
  });

  it('keeps Verify disabled for incomplete codes and enables it at six digits', () => {
    renderOtp();
    expect(verifyButton()).toBeDisabled();

    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });
    expect(verifyButton()).toBeEnabled();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it('accepts a full eight-digit paste and verifies once with the login type', async () => {
    renderOtp();
    fireEvent.paste(inputs()[2]!, { clipboardData: { getData: () => '12 345-678' } });

    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledTimes(1);
    });
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      method: 'email',
      identifier: 'asha@example.com',
      token: '12345678',
      flow: 'login',
    });
  });

  it('maps registration and recovery screens to their verification types', async () => {
    const registration = renderOtp({ registration: true });
    fireEvent.click(verifyButton());
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });
    fireEvent.click(verifyButton());
    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledWith({
        method: 'email',
        identifier: 'asha@example.com',
        token: '123456',
        flow: 'registration',
      });
    });
    registration.unmount();

    renderOtp({ passwordReset: true });
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '654321' } });
    fireEvent.click(verifyButton());
    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledWith({
        method: 'email',
        identifier: 'asha@example.com',
        token: '654321',
        flow: 'recovery',
      });
    });
    expect(await screen.findByTestId('login')).toBeInTheDocument();
  });

  it('advances focus when a digit is typed and clears the previous box on Backspace', () => {
    renderOtp();
    fireEvent.change(inputs()[0]!, { target: { value: '9' } });
    expect(document.activeElement).toBe(inputs()[1]);

    fireEvent.keyDown(inputs()[1]!, { key: 'Backspace' });
    expect(document.activeElement).toBe(inputs()[0]);
    expect(inputs()[0]!.value).toBe('');
  });

  it('clears the code and refocuses when Supabase rejects it', async () => {
    mocks.verifyOtp.mockResolvedValueOnce({ error: 'Invalid code or expired' });
    renderOtp();
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '12345678' } });

    expect(await screen.findByText('Invalid code or expired')).toBeInTheDocument();
    expect(inputs().map((i) => i.value).join('')).toBe('');
  });

  it('resends with the registration flow instead of the login flow', async () => {
    renderOtp({ registration: true });
    const resend = screen.getByRole('button', { name: /resend code/i });
    fireEvent.click(resend);

    await waitFor(() => {
      expect(mocks.resendOtp).toHaveBeenCalledWith({
        method: 'email',
        identifier: 'asha@example.com',
        flow: 'registration',
        emailChangeStep: 'new',
      });
    });
  });

  it('routes to a second confirmation when secure email change is enabled', async () => {
    mocks.verifyLinkedOtp.mockResolvedValueOnce({
      error: null,
      needsSecondConfirmation: true,
      currentEmail: 'old@example.com',
    });
    renderOtp({ linking: true, from: '/account/settings' });

    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });
    fireEvent.click(verifyButton());

    await waitFor(() => {
      expect(mocks.verifyLinkedOtp).toHaveBeenCalledWith({
        method: 'email',
        identifier: 'asha@example.com',
        token: '123456',
      });
    });
    const notice = await screen.findByRole('status');
    expect(notice.textContent).toMatch(/code sent to your current email address/i);
  });

  it('finishes linking after the current-address code is verified', async () => {
    const view = renderOtp({
      linking: true,
      emailChangeStep: 'current',
      identifier: 'old@example.com',
      from: '/account/settings',
    });

    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });
    fireEvent.click(verifyButton());

    expect(await screen.findByTestId('settings')).toBeInTheDocument();
    expect(mocks.verifyLinkedOtp).toHaveBeenCalledWith({
      method: 'email',
      identifier: 'old@example.com',
      token: '123456',
    });
    view.unmount();
  });
});
