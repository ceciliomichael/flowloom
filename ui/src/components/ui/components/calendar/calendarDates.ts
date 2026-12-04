export type CalendarDate = string;
export interface DateRange {
  start: CalendarDate | null;
  end: CalendarDate | null;
}
export function dateKey(date: Date): CalendarDate {
  return (
    String(date.getFullYear()).padStart(4, "0") +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0")
  );
}
export function parseDate(value: CalendarDate): Date {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}
export function validDate(value: CalendarDate): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(parseDate(value)) === value
  );
}
export function addDays(value: CalendarDate, days: number): CalendarDate {
  const date = parseDate(value);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}
export function monthStart(value: CalendarDate): CalendarDate {
  return value.slice(0, 7) + "-01";
}
export function addMonths(value: CalendarDate, months: number): CalendarDate {
  const date = parseDate(monthStart(value));
  date.setMonth(date.getMonth() + months);
  const last = parseDate(dateKey(date));
  last.setMonth(last.getMonth() + 1, 0);
  date.setDate(Math.min(parseDate(value).getDate(), last.getDate()));
  return dateKey(date);
}
export function formatDate(value: CalendarDate, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    parseDate(value),
  );
}
export function monthDays(
  month: CalendarDate,
  weekStartsOn: number,
): CalendarDate[] {
  const first = monthStart(month);
  const offset = (parseDate(first).getDay() - weekStartsOn + 7) % 7;
  return Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
}
