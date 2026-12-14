// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  startCustomerRegistration: vi.fn(async () => ({
    error: null as string | null,
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
    serverNow: new Date().toISOString(),
    resendAfterSeconds: 17,
  })),
  resendCustomerRegistrationOtp: vi.fn(async () => ({ error: null as string | null })),
  completeCustomerRegistration: vi.fn(async () => ({ error: null as string | null, userId: 'customer-1' })),
  cancelCustomerRegistration: vi.fn(),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    ...mocks,
  }),
}));

vi.mock('@/context/SettingsContext', () => ({ useOptionalBusiness: () => undefined }));
vi.mock('@/components/Seo', () => ({ Seo: () => null }));
vi.mock('@/components/BrandLogo', () => ({ BrandLogo: () => <span aria-hidden="true" /> }));
vi.mock('@/components/whatsapp/WhatsAppLink', () => ({
  WhatsAppLink: ({ children }: { children: React.ReactNode }) => <a href="#help">{children}</a>,
}));

import Register from '@/pages/auth/Register';

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/account" element={<p>Customer dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('three-step customer registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.startCustomerRegistration.mockImplementation(async () => ({
      error: null,
      expiresAt: new Date(Date.now() + 90_000).toISOString(),
      serverNow: new Date().toISOString(),
      resendAfterSeconds: 17,
    }));
    mocks.completeCustomerRegistration.mockResolvedValue({ error: null, userId: 'customer-1' });
  });

  it('collects email, profile and password before showing the server-timed OTP step', async () => {
    renderRegister();

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: '  ASHA@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(await screen.findByRole('heading', { name: 'Your account details' })).toBeInTheDocument();
    await screen.findByLabelText('Full name');

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Asha Patel' } });
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass1!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    await screen.findByLabelText('Six-digit verification code');
    expect(mocks.startCustomerRegistration).toHaveBeenCalledWith({
      fullName: 'Asha Patel',
      email: 'asha@example.com',
      phone: '+919876543210',
      password: 'StrongPass1!',
      notificationPref: 'email',
    });
    expect(screen.getByText(/code expires in 01:(?:29|30)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resend code in 00:17/i })).toBeDisabled();
  });

  it('verifies the existing OTP workflow and redirects to the customer dashboard', async () => {
    renderRegister();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'asha@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    fireEvent.change(await screen.findByLabelText('Full name'), { target: { value: 'Asha Patel' } });
    fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass1!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /send otp/i }));

    fireEvent.change(await screen.findByLabelText('Six-digit verification code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & create account/i }));

    await waitFor(() => expect(mocks.completeCustomerRegistration).toHaveBeenCalledWith({
      email: 'asha@example.com',
      token: '123456',
    }));
    expect(await screen.findByText('Customer dashboard')).toBeInTheDocument();
  });
});
