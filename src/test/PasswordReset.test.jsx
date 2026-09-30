import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import Login from '../pages/Login';
import { ApiError, requestPasswordReset, resetPassword } from '../api/api';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));

function LoginNotice() {
  return <div>Login page: {useLocation().state?.message}</div>;
}

function renderReset(route, onPasswordReset = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword onPasswordReset={onPasswordReset} />} />
        <Route path="/login" element={<LoginNotice />} />
      </Routes>
    </MemoryRouter>,
  );
  return onPasswordReset;
}

describe('ForgotPassword', () => {
  beforeEach(() => requestPasswordReset.mockReset());

  it('requires an email', () => {
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('shows the confirmation after sending', async () => {
    requestPasswordReset.mockResolvedValueOnce({ message: 'If an account exists for that email, we sent a link.' });
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' a@b.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('If an account exists for that email, we sent a link.')).toBeInTheDocument();
    expect(requestPasswordReset).toHaveBeenCalledWith('a@b.com');
  });

  it('shows server and network errors', async () => {
    requestPasswordReset
      .mockRejectedValueOnce(new ApiError('We could not send the email right now.', 503))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('We could not send the email right now.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });
});

describe('ResetPassword', () => {
  beforeEach(() => resetPassword.mockReset());

  const fill = (password, repeat = password) => {
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: repeat } });
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  };

  it('explains a link without a token', () => {
    renderReset('/reset-password');

    expect(screen.getByText(/missing its token/)).toBeInTheDocument();
  });

  it('validates length and matching passwords before calling the API', () => {
    renderReset('/reset-password?token=abc');

    fill('short');
    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument();
    fill('long-enough', 'different-one');
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('changes the password, clears the local login, and sends the user to login', async () => {
    resetPassword.mockResolvedValueOnce({ message: 'ok' });
    const onPasswordReset = renderReset('/reset-password?token=abc');

    fill('brand-new-pass');

    expect(await screen.findByText(/Password changed. Please log in/)).toBeInTheDocument();
    expect(resetPassword).toHaveBeenCalledWith('abc', 'brand-new-pass');
    expect(onPasswordReset).toHaveBeenCalled();
  });

  it('offers a new link when the token expired, and reports network errors', async () => {
    resetPassword
      .mockRejectedValueOnce(new ApiError('This reset link is invalid or has expired. Please request a new one.', 400))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderReset('/reset-password?token=abc');

    fill('brand-new-pass');
    expect(await screen.findByRole('link', { name: 'Request a new link' })).toBeInTheDocument();
    fill('brand-new-pass');
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });
});

describe('Login after a reset', () => {
  it('shows the notice passed by the reset page and links to forgot password', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { message: 'Password changed.' } }]}>
        <Login onLogin={() => {}} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Password changed.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
  });
});
