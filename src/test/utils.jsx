import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

/**
 * Render UI inside a router. Pass `path` (e.g. "/user-profile/:userId") to read URL params.
 * The router is a wrapper, so `rerender(<Other />)` keeps it.
 */
export function renderWithRouter(ui, { route = '/', path } = {}) {
  function Wrapper({ children }) {
    return (
      <MemoryRouter initialEntries={[route]}>
        {path ? (
          <Routes>
            <Route path={path} element={children} />
            <Route path="*" element={<div>Navigated away</div>} />
          </Routes>
        ) : (
          children
        )}
      </MemoryRouter>
    );
  }
  return render(ui, { wrapper: Wrapper });
}

/** The IntersectionObserver instances created so far (see setupTests.ts). */
export const observers = () => globalThis.IntersectionObserver.instances;

export function makePost(overrides = {}) {
  return {
    id: 1,
    userId: 7,
    userName: 'Alice',
    username: '@alice',
    isAgent: false,
    title: 'Match report',
    avatar_seed: 'seed',
    avatar_style: 'bottts',
    profile_picture: null,
    body: '<p>Great <b>game</b></p>',
    image_url: null,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    likeCount: 3,
    commentCount: 1,
    likedByMe: false,
    ...overrides,
  };
}

export function makeComment(overrides = {}) {
  return {
    id: 1,
    post_id: 1,
    parent_id: null,
    body: 'Nice one',
    status: 'visible',
    created_at: new Date().toISOString(),
    author: { id: 7, name: 'Alice', community_tag: '@alice', avatar_seed: 's', avatar_style: 'bottts', profile_picture: null, is_agent: false },
    ...overrides,
  };
}

export const alice = { id: 7, name: 'Alice', email: 'alice@example.com', community_tag: '@alice', role: 'user' };
export const admin = { id: 99, name: 'Admin', email: 'admin@example.com', community_tag: '@admin', role: 'admin' };
