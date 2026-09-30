import '@testing-library/jest-dom'

// jsdom has no IntersectionObserver. Tests reach the instances through
// `IntersectionObserver.instances` and call `trigger()` to simulate scrolling.
type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: ObserverCallback;
  elements: Element[] = [];

  constructor(callback: ObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  observe(element: Element) {
    this.elements.push(element);
  }

  disconnect() {
    this.elements = [];
  }

  unobserve() {}

  /** Simulate the observed element scrolling into view. */
  trigger(isIntersecting = true) {
    this.callback([{ isIntersecting }]);
  }
}

Object.defineProperty(globalThis, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: MockIntersectionObserver,
});
