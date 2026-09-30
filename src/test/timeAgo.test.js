import { timeAgo } from '../utils/timeAgo';

describe('timeAgo', () => {
  const now = Date.parse('2026-09-19T12:00:00Z');
  const ago = (seconds) => new Date(now - seconds * 1000).toISOString();

  it.each([
    [30, 'Just now'],
    [60, '1 minute ago'],
    [5 * 60, '5 minutes ago'],
    [3600, '1 hour ago'],
    [3 * 86400, '3 days ago'],
    [14 * 86400, '2 weeks ago'],
    [60 * 86400, '2 months ago'],
    [400 * 86400, '1 year ago'],
    [3 * 365 * 86400, '3 years ago'],
  ])('%i seconds ago reads "%s"', (seconds, expected) => {
    expect(timeAgo(ago(seconds), now)).toBe(expected);
  });

  it('never shows a raw date for old posts', () => {
    expect(timeAgo('2019-01-01T00:00:00Z', now)).toMatch(/years ago$/);
  });

  it('treats timestamps slightly in the future as just now', () => {
    expect(timeAgo(ago(-120), now)).toBe('Just now');
  });

  it('returns an empty string for missing or invalid input', () => {
    expect(timeAgo(null, now)).toBe('');
    expect(timeAgo('not a date', now)).toBe('');
  });
});
