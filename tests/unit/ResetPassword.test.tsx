// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(async (): Promise<{
    data: { user: { id: string; email: string } | null };
    error: { message: string } | null;
  }> => ({
    data: { user: { id: 'user-1', email: 'asha@example.com' } },
    error: null,
  })),
  setPassword: vi.fn(async () => ({ error: null as string | null })),
  signOut: vi.fn(async () => undefined),
  signInWithPassword: vi.fn(async () => ({ error: null as string | null })),
  signInWithEmail: vi.fn(async () => ({ error: null as string | null })),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    setPassword: mocks.setPassword,
    signOut: mocks.signOut,
    user: null,
    role: 'customer',
    loading: false,
    profileLoading: false,
    signInWithPassword: mocks.signInWithPassword,
    signInWithEmail: mocks.signInWithEmail,
  }),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: mocks.getUser } },
}));

import Login from '@/pages/auth/Login';
import ResetPassword from '@/pages/auth/ResetPassword';

function ForgotLocation() {
  const location = useLocation();
  const state = location.state as { notice?: string } | null;
  return <div data-testid="forgot-location">{state?.notice}</div>;
}

function renderResetPassword() {
  return render(
    <MemoryRouter initialEntries={[{
      pathname: '/reset-password',
      state: { email: 'asha@example.com', recoveryVerified: true },
    }]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/forgot-password" element={<ForgotLocation />} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ResetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'asha@example.com' } },
      error: null,
    });
    mocks.setPassword.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue(undefined);
  });

  it('redirects to request a new code when no authenticated recovery session exists', async () => {
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    renderResetPassword();

    expect(await screen.findByTestId('forgot-location')).toHaveTextContent(/session is missing or expired/i);
    expect(mocks.setPassword).not.toHaveBeenCalled();
  });

  it('requires recovery verification state even when a regular session is active', async () => {
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/forgot-password" element={<ForgotLocation />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('forgot-location')).toHaveTextContent(/verify a recovery code/i);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.setPassword).not.toHaveBeenCalled();
  });

  it('validates matching passwords, updates, signs out and returns to login with success notice', async () => {
    renderResetPassword();
    const password = await screen.findByLabelText('New password');
    const confirm = screen.getByLabelText('Confirm password');
    fireEvent.change(password, { target: { value: 'StrongPass123!' } });
    fireEvent.change(confirm, { target: { value: 'StrongPass123!' } });

    expect(screen.getByText('Password strength: Strong')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/password has been updated/i);
    expect(mocks.setPassword).toHaveBeenCalledWith('StrongPass123!');
    expect(mocks.signOut).toHaveBeenCalledOnce();
  });

  it('blocks mismatched or weak passwords before calling Supabase update logic', async () => {
    renderResetPassword();
    const password = await screen.findByLabelText('New password');
    const confirm = screen.getByLabelText('Confirm password');
    fireEvent.change(password, { target: { value: 'StrongPass123!' } });
    fireEvent.change(confirm, { target: { value: 'DifferentPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match');
    expect(mocks.setPassword).not.toHaveBeenCalled();

    fireEvent.change(password, { target: { value: 'short' } });
    fireEvent.change(confirm, { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Minimum 8 characters');
    expect(mocks.setPassword).not.toHaveBeenCalled();
  });
});
