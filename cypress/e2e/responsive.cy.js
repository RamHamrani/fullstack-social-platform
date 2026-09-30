/**
 * Responsive layout check against the running app (npm run dev + npm run dev:api).
 *
 * Needs a moderator account demo@example.com / password123 and some posts in the database.
 * At every screen width, each page must fit without horizontal scrolling, and the right
 * navigation must be shown: the bottom bar on phones, the top-bar icons on larger screens.
 */

const VIEWPORTS = [
  { name: 'phone-small', width: 375, height: 667 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
];

const PAGES = ['/', '/community', '/users', '/profile', '/new-post', '/admin'];

function logIn() {
  cy.request('POST', '/api/login', { email: 'demo@example.com', password: 'password123' }).then(({ body }) => {
    window.localStorage.setItem('currentUser', JSON.stringify(body.user));
  });
}

function expectNoHorizontalScroll() {
  cy.document().then((doc) => {
    const { scrollWidth, clientWidth } = doc.documentElement;
    expect(scrollWidth, 'page width (no horizontal scroll)').to.be.at.most(clientWidth);
  });
}

describe('Responsive layout', () => {
  VIEWPORTS.forEach(({ name, width, height }) => {
    describe(`${name} (${width}px)`, () => {
      beforeEach(() => {
        cy.viewport(width, height);
        logIn();
      });

      PAGES.forEach((path) => {
        it(`${path} fits the screen`, () => {
          cy.visit(path);
          cy.get('main').should('be.visible');
          // Let data-driven content (feeds, lists) render before measuring
          cy.get('body').should('not.contain', 'Loading page...');
          cy.wait(600);
          expectNoHorizontalScroll();

          if (width < 600) {
            cy.get('nav[aria-label="Main navigation"]').should('be.visible');
            cy.get('header button[aria-label="Discover"]').should('not.be.visible');
          } else {
            cy.get('nav[aria-label="Main navigation"]').should('not.be.visible');
            cy.get('header button[aria-label="Discover"]').should('be.visible');
          }
          cy.screenshot(`${name}${path === '/' ? '-home' : path.replace('/', '-')}`, { capture: 'viewport' });
        });
      });

      it('post with comments fits the screen', () => {
        cy.visit('/');
        cy.get('article').first().within(() => {
          cy.get('button[aria-label="Show comments"]').click();
        });
        cy.contains('Suggest a reply').should('be.visible');
        expectNoHorizontalScroll();
        cy.screenshot(`${name}-comments`, { capture: 'viewport' });
      });
    });
  });
});
