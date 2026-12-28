export const ID_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const ID_MONTH_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const ID_WEEKDAY_SHORT = [
  'Sen',
  'Sel',
  'Rab',
  'Kam',
  'Jum',
  'Sab',
  'Min',
] as const;

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oct: 10,
  oktober: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  des: 12,
  dec: 12,
  desember: 12,
  december: 12,
};

export interface DateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface CalendarDayCell extends DateParts {
  iso: string;
  inCurrentMonth: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function expandTwoDigitYear(yy: number): number {
  return yy <= 69 ? 2000 + yy : 1900 + yy;
}

export function isValidDateParts(
  year: number,
  month: number,
  day: number,
): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }
  if (year < 1900 || year > 2199) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function parseIsoDate(iso: string | null | undefined): DateParts | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidDateParts(year, month, day)) return null;
  return { year, month, day };
}

export function formatDisplayDateId(iso: string | null | undefined): string {
  const parts = parseIsoDate(iso);
  if (!parts) return '';
  const monthLabel = ID_MONTH_SHORT[parts.month - 1] ?? '';
  return `${pad2(parts.day)} ${monthLabel} ${parts.year}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Convert an ISO timestamp (or YYYY-MM-DD string) to YYYY-MM-DD in Asia/Jakarta.
 */
export function isoTimestampToDateInput(
  value: string | null | undefined,
): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  if (parseIsoDate(trimmed)) return trimmed;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);

  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const iso = `${year}-${month}-${day}`;
  return parseIsoDate(iso) ? iso : '';
}

/**
 * Convert a YYYY-MM-DD date input value into an ISO UTC timestamp anchored
 * to Asia/Jakarta (+07:00), preserving referenceIso's time-of-day (or exact
 * timestamp if the calendar date did not change).
 */
export function dateInputToIsoTimestamp(
  dateIso: string,
  referenceIso?: string | null,
): string {
  const cleanDate = parseIsoDate(dateIso) ? dateIso.trim() : '';
  const fallbackNow = new Date().toISOString();
  if (!cleanDate) return referenceIso?.trim() || fallbackNow;

  if (referenceIso) {
    const refDate = isoTimestampToDateInput(referenceIso);
    if (refDate === cleanDate) {
      return referenceIso;
    }
  }

  let timePart = '09:00:00';
  const refForTime = referenceIso ? new Date(referenceIso) : new Date();
  if (!Number.isNaN(refForTime.getTime())) {
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(refForTime);
    const hh = timeParts.find((p) => p.type === 'hour')?.value ?? '09';
    const mm = timeParts.find((p) => p.type === 'minute')?.value ?? '00';
    const ss = timeParts.find((p) => p.type === 'second')?.value ?? '00';
    timePart = `${hh === '24' ? '00' : hh}:${mm}:${ss}`;
  }

  const combined = new Date(`${cleanDate}T${timePart}+07:00`);
  return Number.isNaN(combined.getTime()) ? fallbackNow : combined.toISOString();
}

/**
 * Parse flexible Indonesian and numeric date input strings into ISO YYYY-MM-DD.
 * Supported examples:
 * - 01012026 (DDMMYYYY)
 * - 010126 (DDMMYY)
 * - 01/01/2026, 1/1/2026, 01/01/26
 * - 01-01-2026, 01-01-26
 * - 01.01.2026, 01.01.26
 * - 1 januari 2026, 01 Jan 2026, 15 agt 26
 * - 2026-01-01 (ISO)
 */
export function parseFlexibleDateInput(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;

  // ISO YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(cleaned);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return isValidDateParts(year, month, day) ? toIsoDate(year, month, day) : null;
  }

  // Pure 8 digits: DDMMYYYY
  const digits8 = /^(\d{2})(\d{2})(\d{4})$/.exec(cleaned);
  if (digits8) {
    const day = Number(digits8[1]);
    const month = Number(digits8[2]);
    const year = Number(digits8[3]);
    return isValidDateParts(year, month, day) ? toIsoDate(year, month, day) : null;
  }

  // Pure 6 digits: DDMMYY
  const digits6 = /^(\d{2})(\d{2})(\d{2})$/.exec(cleaned);
  if (digits6) {
    const day = Number(digits6[1]);
    const month = Number(digits6[2]);
    const year = expandTwoDigitYear(Number(digits6[3]));
    return isValidDateParts(year, month, day) ? toIsoDate(year, month, day) : null;
  }

  // Separated numeric: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY, D/M/YY
  const sepMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(cleaned);
  if (sepMatch) {
    const day = Number(sepMatch[1]);
    const month = Number(sepMatch[2]);
    const rawYear = sepMatch[3] ?? '';
    const year =
      rawYear.length === 2 ? expandTwoDigitYear(Number(rawYear)) : Number(rawYear);
    return isValidDateParts(year, month, day) ? toIsoDate(year, month, day) : null;
  }

  // Text month name: "1 januari 2026", "01 Jan 2026", "15-agt-26", "1 Januari, 2026"
  const textMatch = /^(\d{1,2})[\s\-/.]+([a-zA-Z]+)[,\s\-/.]+(\d{2}|\d{4})$/.exec(
    cleaned,
  );
  if (textMatch) {
    const day = Number(textMatch[1]);
    const monthToken = (textMatch[2] ?? '').toLowerCase();
    const month = MONTH_NAME_MAP[monthToken];
    const rawYear = textMatch[3] ?? '';
    const year =
      rawYear.length === 2 ? expandTwoDigitYear(Number(rawYear)) : Number(rawYear);
    if (!month) return null;
    return isValidDateParts(year, month, day) ? toIsoDate(year, month, day) : null;
  }

  return null;
}

export function shiftCalendarMonth(
  year: number,
  month: number, // 1..12
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = ((index % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Build a fixed 42-cell (6x7) Monday-first calendar grid for the given month.
 */
export function buildCalendarMonthGrid(
  year: number,
  month: number, // 1..12
): CalendarDayCell[] {
  const firstDay = new Date(year, month - 1, 1);
  // Convert JS getDay() (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun).
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month - 1, 1 - startOffset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i,
    );
    const cellYear = cellDate.getFullYear();
    const cellMonth = cellDate.getMonth() + 1;
    const cellDay = cellDate.getDate();
    cells.push({
      year: cellYear,
      month: cellMonth,
      day: cellDay,
      iso: toIsoDate(cellYear, cellMonth, cellDay),
      inCurrentMonth: cellYear === year && cellMonth === month,
    });
  }
  return cells;
}
