// The first day of the calendar month in Europe/Kyiv, as YYYY-MM-01 (ADR-0005).
const KYIV_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Kyiv',
  year: 'numeric',
  month: '2-digit',
});

export function kyivMonth(now: Date): string {
  const parts = KYIV_PARTS.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')!.value;
  const month = parts.find((p) => p.type === 'month')!.value;
  return `${year}-${month}-01`;
}
