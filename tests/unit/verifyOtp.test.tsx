// @vitest-environment jsdom
// ---------------------------------------------------------------------------
// Dedicated OTP screen: six-digit input, keyboard autofocus, full-code paste,
// registration completion through the OTP-first backend, resend, and secure
// email-change second step. Verification itself always delegates to
// AuthContext, which owns the real Supabase/backend calls.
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
  completeCustomerRegistration: vi.fn(async () => ({
    error: null as string | null,
    userId: 'user-1',
  })),
  pendingRegistrationEmail: 'asha@example.com' as string | null,
  cancelCustomerRegistration: vi.fn(),
  resendOtp: vi.fn(async () => ({
    error: null as string | null,
    rateLimited: undefined as boolean | undefined,
    retryAfterSeconds: undefined as number | undefined,
  })),
  requestEmail: vi.fn(async () => ({ ok: true })),
}));

vi.mock('@/context/AuthContext', () => ({
  RESEND_COOLDOWN_SECONDS: 0,
  OTP_EXPIRY_MINUTES: 5,
  OTP_MIN_LENGTH: 6,
  OTP_MAX_LENGTH: 6,
  useAuth: () => mocks,
}));

vi.mock('@/lib/email', () => ({
  requestEmail: mocks.requestEmail,
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
}));

import VerifyOtp from '@/pages/auth/VerifyOtp';

interface State {
  [key: string]: unknown;
}

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function ResetLocation() {
  const location = useLocation();
  return <div data-testid="reset-password" data-state={JSON.stringify(location.state)}>Reset password reached</div>;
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
        <Route path="/reset-password" element={<ResetLocation />} />
        <Route path="/register" element={<div data-testid="register">Register reached</div>} />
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
    mocks.completeCustomerRegistration.mockResolvedValue({ error: null, userId: 'user-1' });
    mocks.pendingRegistrationEmail = 'asha@example.com';
    mocks.resendOtp.mockResolvedValue({
      error: null,
      rateLimited: undefined,
      retryAfterSeconds: undefined,
    });
    mocks.requestEmail.mockResolvedValue({ ok: true });
  });

  it('renders six boxes for the project’s six-digit code and shows the expiry', () => {
    renderOtp();
    expect(inputs()).toHaveLength(6);
    inputs().forEach((input, i) => {
      expect(input).toHaveAttribute('aria-label', `Digit ${i + 1}`);
      expect(input).toHaveAttribute('inputmode', 'numeric');
      expect(input).toHaveAttribute('maxlength', '1');
    });
    expect(screen.getByText(/this code expires in 5 minutes/i)).toBeInTheDocument();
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

    for (let i = 0; i < 5; i += 1) {
      fireEvent.change(inputs()[i]!, { target: { value: String(i + 1) } });
    }
    expect(verifyButton()).toBeDisabled();

    fireEvent.change(inputs()[5]!, { target: { value: '6' } });
    expect(verifyButton()).toBeEnabled();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it('accepts a full six-digit paste and verifies once with the login type', async () => {
    renderOtp();
    fireEvent.paste(inputs()[2]!, { clipboardData: { getData: () => '12 345-678' } });

    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledTimes(1);
    });
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      method: 'email',
      identifier: 'asha@example.com',
      token: '123456',
      flow: 'login',
    });
  });

  it('completes OTP-first registration without using the login verifier', async () => {
    renderOtp({
      registration: true,
      pendingProfile: { fullName: 'Asha Patel', notificationPref: 'both' },
    });
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });

    await waitFor(() => {
      expect(mocks.completeCustomerRegistration).toHaveBeenCalledWith({
        email: 'asha@example.com',
        token: '123456',
      });
    });
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(await screen.findByTestId('destination')).toBeInTheDocument();
    expect(mocks.requestEmail).toHaveBeenCalledWith('send-welcome-email', {
      name: 'Asha Patel',
    });
  });

  it('blocks registration verification when the in-memory draft is gone', () => {
    mocks.pendingRegistrationEmail = null;
    renderOtp({ registration: true });

    expect(screen.getByText(/registration details are no longer available/i)).toBeInTheDocument();
    expect(verifyButton()).toBeDisabled();
    expect(mocks.completeCustomerRegistration).not.toHaveBeenCalled();
  });

  it('maps recovery verification to the recovery type and opens the password form', async () => {
    renderOtp({ passwordReset: true });
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '654321' } });

    await waitFor(() => {
      expect(mocks.verifyOtp).toHaveBeenCalledWith({
        method: 'email',
        identifier: 'asha@example.com',
        token: '654321',
        flow: 'recovery',
      });
    });
    const resetRoute = await screen.findByTestId('reset-password');
    expect(resetRoute).toBeInTheDocument();
    expect(JSON.parse(resetRoute.getAttribute('data-state') ?? '{}')).toMatchObject({
      email: 'asha@example.com',
      recoveryVerified: true,
    });
  });

  it('keeps recovery delivery copy neutral when the email may not belong to an account', () => {
    renderOtp({
      passwordReset: true,
      notice: 'If an account exists for this email, we sent a recovery code.',
    });

    expect(screen.getByText(/enter the recovery code.*if one arrived/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('If an account exists for this email');
  });

  it('advances focus when a digit is typed and clears the previous box on Backspace', () => {
    renderOtp();
    fireEvent.change(inputs()[0]!, { target: { value: '9' } });
    expect(document.activeElement).toBe(inputs()[1]);

    fireEvent.keyDown(inputs()[1]!, { key: 'Backspace' });
    expect(document.activeElement).toBe(inputs()[0]);
    expect(inputs()[0]!.value).toBe('');
  });

  it('clears the code and refocuses when the backend rejects it', async () => {
    mocks.verifyOtp.mockResolvedValueOnce({ error: 'Invalid code or expired' });
    renderOtp();
    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });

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

  it('shows the remaining wait when the registration resend is still cooling down', async () => {
    mocks.resendOtp.mockResolvedValueOnce({
      error: null,
      rateLimited: true,
      retryAfterSeconds: 30,
    });
    renderOtp({ registration: true });

    fireEvent.click(screen.getByRole('button', { name: /resend code/i }));
    expect(
      await screen.findByText(/previous code is still valid.*30s/i),
    ).toBeInTheDocument();
  });

  it('routes to a second confirmation when secure email change is enabled', async () => {
    mocks.verifyLinkedOtp.mockResolvedValueOnce({
      error: null,
      needsSecondConfirmation: true,
      currentEmail: 'old@example.com',
    });
    renderOtp({ linking: true, from: '/account/settings' });

    fireEvent.paste(inputs()[0]!, { clipboardData: { getData: () => '123456' } });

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

    expect(await screen.findByTestId('settings')).toBeInTheDocument();
    expect(mocks.verifyLinkedOtp).toHaveBeenCalledWith({
      method: 'email',
      identifier: 'old@example.com',
      token: '123456',
    });
    view.unmount();
  });
});
