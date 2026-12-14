// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  sendCustomerRecoveryOtp: vi.fn(async () => ({ error: null as string | null })),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mocks,
}));

import ForgotPassword from '@/pages/auth/ForgotPassword';

function VerifyLocation() {
  const location = useLocation();
  return <output data-testid="verify-state">{JSON.stringify(location.state)}</output>;
}

function renderForgotPassword() {
  return render(
    <MemoryRouter initialEntries={['/forgot-password']}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-otp" element={<VerifyLocation />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ForgotPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendCustomerRecoveryOtp.mockResolvedValue({ error: null });
  });

  it('rejects invalid email before requesting a recovery code', async () => {
    renderForgotPassword();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /send recovery code/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid email address.');
    expect(mocks.sendCustomerRecoveryOtp).not.toHaveBeenCalled();
  });

  it('continues with a neutral notice after requesting recovery', async () => {
    renderForgotPassword();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'Asha@Example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send recovery code/i }));

    await waitFor(() => expect(mocks.sendCustomerRecoveryOtp).toHaveBeenCalledWith('asha@example.com'));
    const state = JSON.parse(screen.getByTestId('verify-state').textContent ?? '{}') as Record<string, unknown>;
    expect(state).toMatchObject({
      method: 'email',
      identifier: 'asha@example.com',
      passwordReset: true,
      notice: expect.stringContaining('If an account exists'),
    });
  });
});
