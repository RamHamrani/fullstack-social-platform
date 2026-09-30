/**
 * End-to-End test: sign up → log in → view profile.
 *
 * API calls are stubbed with cy.intercept so no live backend is needed.
 * The app must be running on http://localhost:5173 (npm run dev).
 */

describe('Authentication flow', () => {
  const user = {
    id: 99,
    name: 'E2E Test User',
    email: 'e2etest@example.com',
    avatar_seed: 'abc123',
    avatar_style: 'bottts',
    profile_picture: null,
    bio: 'Test bio',
    community_tag: '@e2etest',
    stats: { posts: 3, followers: 1, following: 2 },
  };

  beforeEach(() => {
    cy.clearLocalStorage();

    // Stub signup endpoint
    cy.intercept('POST', '**/api/signup', {
      statusCode: 201,
      body: { message: 'User created successfully' },
    }).as('signup');

    // Stub login endpoint – returns a full user payload so App.jsx stores it in localStorage
    cy.intercept('POST', '**/api/login', {
      statusCode: 200,
      body: { message: 'Login successful', user },
    }).as('login');

    // The app confirms a stored login with /api/me when a page loads
    cy.intercept('GET', '**/api/me', {
      statusCode: 200,
      body: user,
    }).as('me');

    // Stub the fetchUser call that Profile.jsx makes on mount
    cy.intercept('GET', `**/api/users/${user.id}`, {
      statusCode: 200,
      body: user,
    }).as('getUser');

    // Stub any other user GET calls (e.g. from Home page feed)
    cy.intercept('GET', '**/api/users*', {
      statusCode: 200,
      body: [],
    });

    // Stub posts feed so Home page does not error while loading
    cy.intercept('GET', '**/api/posts*', {
      statusCode: 200,
      body: [],
    });
  });

  it('completes sign up → log in → view profile', () => {
    // ── 1. Sign Up ────────────────────────────────────────────────────────────
    cy.visit('/signup');
    cy.get('input[placeholder="Your full name"]').type(user.name);
    cy.get('input[placeholder="you@example.com"]').type(user.email);
    cy.get('input[type="password"]').eq(0).type('password123');
    cy.get('input[type="password"]').eq(1).type('password123');
    cy.contains('button', 'Sign Up').click();
    cy.wait('@signup');

    // After signup the app redirects to /login. Wait for the login form itself: the signup form
    // (with an identical email field) stays on screen until the login page's code has loaded.
    cy.url().should('include', '/login');
    cy.contains('h1', 'Welcome Back').should('be.visible');

    // ── 2. Log In ─────────────────────────────────────────────────────────────
    cy.get('input[placeholder="you@example.com"]').type(user.email);
    cy.get('input[type="password"]').type('password123');
    // The top bar also has a "Login" button, so use the form's submit button
    cy.get('main').contains('button', 'Login').click();
    cy.wait('@login');

    // After login the app redirects away from /login
    cy.url().should('not.include', '/login');

    // ── 3. View Profile ───────────────────────────────────────────────────────
    cy.visit('/profile');
    cy.wait('@getUser');
    cy.contains(user.name).should('be.visible');
  });
});
