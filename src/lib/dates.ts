const FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "19 Nov 2026": the one date format on the site. */
export function formatDate(date: Date): string {
  return FORMAT.format(date);
}
