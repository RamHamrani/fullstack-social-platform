/**
 * Unit + integration tests for the Login page component.
 * All tests follow the Arrange → Act → Assert (AAA) pattern.
 *
 * Unit tests: rendering, client-side validation, error display.
 * Integration test: full form submission that exercises the fetch call.
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderLogin(onLogin = vi.fn()) {
  const result = render(
    <MemoryRouter>
      <Login onLogin={onLogin} />
    </MemoryRouter>
  );
  return { onLogin, ...result };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Login', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Unit Tests ──────────────────────────────────────────────────────────────

  it('renders email field, password field, and submit button', () => {
    // Arrange + Act
    renderLogin();
    // Assert
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('********')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
  });

  it('shows validation error when both fields are empty on submit', async () => {
    // Arrange
    renderLogin();
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    // Assert
    expect(await screen.findByText('Email and password are required.')).toBeInTheDocument();
  });

  it('shows validation error when password field is empty on submit', async () => {
    // Arrange
    renderLogin();
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'user@example.com' },
    });
    // Act — password is still empty
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    // Assert
    expect(await screen.findByText('Email and password are required.')).toBeInTheDocument();
  });

  it('shows API error message when server returns invalid credentials', async () => {
    // Arrange
    global.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Invalid email or password' }),
    });
    renderLogin();
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'x@x.com' } });
    fireEvent.change(screen.getByPlaceholderText('********'), { target: { value: 'wrong' } });
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    // Assert
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  });

  it('shows "unable to contact server" when fetch throws a network error', async () => {
    // Arrange
    global.fetch.mockRejectedValueOnce(new Error('Network error'));
    renderLogin();
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByPlaceholderText('********'), { target: { value: 'pass' } });
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    // Assert
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });

  // ── Integration Test ─────────────────────────────────────────────────────────

  it('calls onLogin with user data and navigates to "/" on successful login', async () => {
    // Arrange
    const mockUser = {
      id: 1, name: 'Alice', email: 'alice@example.com',
      avatar_seed: 'seed', avatar_style: 'bottts',
      profile_picture: null, bio: '', community_tag: '@alice',
      stats: { posts: 0, followers: 0, following: 0 },
    };
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Login successful', user: mockUser }),
    });
    const { onLogin } = renderLogin();
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('********'), { target: { value: 'secret' } });
    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    // Assert
    await waitFor(() =>
      expect(onLogin).toHaveBeenCalledWith(expect.objectContaining({ email: 'alice@example.com' }))
    );
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
});
