import {
  addDays,
  formatDuration,
  getDateInTimezone,
  getMonthRange,
  getWeekRange,
  getWorkingSeconds,
  isValidDate,
  isValidTimezone,
} from './time.util.js';

describe('time.util', () => {
  it('week runs Monday to Sunday', () => {
    expect(getWeekRange('2026-12-07')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(getWeekRange('2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });

  it('month range handles short months and leap years', () => {
    expect(getMonthRange('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(getMonthRange('2028-02-10').to).toBe('2028-02-29');
  });

  it('uses the company timezone for the work date', () => {
    const moment = new Date('2026-12-07T20:00:00Z');
    expect(getDateInTimezone(moment, 'UTC')).toBe('2026-12-07');
    expect(getDateInTimezone(moment, 'Asia/Kolkata')).toBe('2026-12-08');
  });

  it('validates dates and timezones', () => {
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidTimezone('Mars/Base')).toBe(false);
    expect(isValidTimezone('Asia/Kolkata')).toBe(true);
  });

  it('adds days across a year end', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('calculates working duration', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-01-01T02:00:30Z');
    expect(getWorkingSeconds(start, end)).toBe(7230);
    expect(getWorkingSeconds(end, start)).toBe(0);
    expect(formatDuration(3660)).toBe('1h 1m');
  });
});
