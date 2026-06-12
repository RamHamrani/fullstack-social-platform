/**
 * Unit + integration tests for the Signup page component.
 * All tests follow the Arrange → Act → Assert (AAA) pattern.
 *
 * Unit tests: rendering, client-side validation, error display.
 * Integration test: full form submission that exercises the fetch call.
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Signup from '../pages/Signup';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderSignup() {
  return render(
    <MemoryRouter>
      <Signup />
    </MemoryRouter>
  );
}

/** Fill the form with valid data, optionally overriding individual fields. */
function fillValidForm({ name = 'Alice', email = 'alice@example.com', pwd = 'password123' } = {}) {
  fireEvent.change(screen.getByPlaceholderText('Your full name'), { target: { value: name } });
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: email } });
  const [pwd1, pwd2] = screen.getAllByPlaceholderText('********');
  fireEvent.change(pwd1, { target: { value: pwd } });
  fireEvent.change(pwd2, { target: { value: pwd } });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Signup', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Unit Tests ──────────────────────────────────────────────────────────────

  it('renders name, email, two password fields, and submit button', () => {
    // Arrange + Act
    renderSignup();
    // Assert
    expect(screen.getByPlaceholderText('Your full name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText('********')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeInTheDocument();
  });

  it('shows error when name is empty on submit', async () => {
    // Arrange
    renderSignup();
    // Act — submit without filling any field
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
  });

  it('shows error when email is empty on submit', async () => {
    // Arrange
    renderSignup();
    fireEvent.change(screen.getByPlaceholderText('Your full name'), { target: { value: 'Alice' } });
    // Act — email still empty
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    expect(await screen.findByText('Email is required.')).toBeInTheDocument();
  });

  it('shows error when passwords do not match', async () => {
    // Arrange
    renderSignup();
    fireEvent.change(screen.getByPlaceholderText('Your full name'), { target: { value: 'Alice' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'alice@example.com' },
    });
    const [pwd1, pwd2] = screen.getAllByPlaceholderText('********');
    fireEvent.change(pwd1, { target: { value: 'password123' } });
    fireEvent.change(pwd2, { target: { value: 'different456' } });
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('shows server error when the email is already registered', async () => {
    // Arrange
    global.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Email already exists' }),
    });
    renderSignup();
    fillValidForm();
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    expect(await screen.findByText('Email already exists')).toBeInTheDocument();
  });

  it('shows "unable to contact server" when fetch throws a network error', async () => {
    // Arrange
    global.fetch.mockRejectedValueOnce(new Error('Network error'));
    renderSignup();
    fillValidForm();
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });

  // ── Integration Test ─────────────────────────────────────────────────────────

  it('navigates to "/login" after a successful signup', async () => {
    // Arrange
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'User created successfully' }),
    });
    renderSignup();
    fillValidForm();
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    // Assert
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/login'));
  });
});
