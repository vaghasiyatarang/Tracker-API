// Date helpers. Work dates are stored as "YYYY-MM-DD" strings in the company's timezone.

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

// Date of a moment (UTC) as seen in the given timezone, e.g. "2026-12-07"
export function getDateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) {
    values[part.type] = part.value;
  }

  return `${values.year}-${values.month}-${values.day}`;
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// Week runs Monday to Sunday
export function getWeekRange(date: string) {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const from = addDays(date, diffToMonday);

  return { from, to: addDays(from, 6) };
}

export function getMonthRange(date: string) {
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthText = String(month).padStart(2, '0');

  return {
    from: `${year}-${monthText}-01`,
    to: `${year}-${monthText}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return `${hours}h ${minutes}m`;
}

export function getWorkingSeconds(
  clockIn: Date,
  clockOut: Date,
): number {
  return Math.max(
    0,
    Math.floor((clockOut.getTime() - clockIn.getTime()) / 1000),
  );
}
