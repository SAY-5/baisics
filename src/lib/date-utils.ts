/**
 * Date utilities for consistent date handling across the app.
 *
 * KEY CONCEPTS:
 * - formatDateForAPI(date): extracts YYYY-MM-DD using LOCAL timezone getters.
 *   Use for dates created from local time (e.g., new Date(), user-facing dates).
 *
 * - formatUTCDate(date): extracts YYYY-MM-DD using UTC getters.
 *   Use for dates from Prisma @db.Date columns, which are always midnight UTC.
 *
 * - parseDateString(dateStr): creates Date at midnight LOCAL time.
 *   Use on the client side for display/navigation.
 *
 * - parseUTCDateString(dateStr): creates Date at midnight UTC.
 *   Use for Prisma @db.Date column queries (reads/writes).
 */

/**
 * Format a Date to YYYY-MM-DD string using local timezone.
 * Use this instead of toISOString().split('T')[0] which converts to UTC.
 */
export function formatDateForAPI(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format a Date to YYYY-MM-DD string using UTC getters.
 * Use this for dates returned by Prisma from @db.Date columns,
 * which are always midnight UTC regardless of server timezone.
 */
export function formatUTCDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a YYYY-MM-DD string to a Date object at midnight local time.
 */
export function parseDateString(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Parse a YYYY-MM-DD string to a Date at midnight UTC.
 * Use this when querying Prisma @db.Date columns, which store dates at midnight UTC.
 */
export function parseUTCDateString(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00Z');
}

/**
 * Check if two dates are the same day (ignoring time).
 */
export function isSameDay(date1: Date, date2: Date): boolean {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  );
}

/**
 * Check if a date is today.
 */
export function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}
