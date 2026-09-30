const UNITS = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];

/** "Just now", "5 minutes ago", "3 weeks ago", "2 years ago"; never a raw date. */
export function timeAgo(timestamp, now = Date.now()) {
  if (!timestamp) return '';

  const then = new Date(timestamp).getTime();
  if (Number.isNaN(then)) return '';

  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (seconds < 60) return 'Just now';

  const [unit, size] = UNITS.find(([, unitSeconds]) => seconds >= unitSeconds);
  const count = Math.floor(seconds / size);
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}
