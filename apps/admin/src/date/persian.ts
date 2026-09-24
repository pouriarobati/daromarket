export const ADMIN_TIME_ZONE = 'Asia/Tehran';
const DAY_MS = 86_400_000;

export interface PersianDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const persianPartsFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const gregorianPartsFormatter = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const displayDateTimeFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const displayDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: ADMIN_TIME_ZONE,
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const monthFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: ADMIN_TIME_ZONE,
  month: 'long',
});

function numericParts(
  formatter: Intl.DateTimeFormat,
  date: Date,
): Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number> {
  const values = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const part of formatter.formatToParts(date)) {
    if (part.type in values) {
      values[part.type as keyof typeof values] = Number(part.value);
    }
  }
  return values;
}

export function persianDateTimeParts(value: string | Date): PersianDateTime {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid date');
  const parts = numericParts(persianPartsFormatter, date);
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
  };
}

export function formatPersianDateTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return '—';
  return displayDateTimeFormatter.format(date);
}

export function formatPersianDate(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return '—';
  return displayDateFormatter.format(date);
}

export function toPersianNumber(value: number): string {
  return new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(value);
}

function dayOfPersianYear(month: number, day: number): number {
  if (month <= 6) return (month - 1) * 31 + day - 1;
  return 186 + (month - 7) * 30 + day - 1;
}

const gregorianDateCache = new Map<string, Date>();

export function gregorianDateForPersian(year: number, month: number, day: number): Date {
  const key = year + '-' + month + '-' + day;
  const cached = gregorianDateCache.get(key);
  if (cached) return new Date(cached);
  if (year < 1200 || year > 1600 || month < 1 || month > 12 || day < 1 || day > 31)
    throw new Error('Invalid Persian date');

  const approximate =
    Date.UTC(year + 621, 2, 20) + dayOfPersianYear(month, day) * DAY_MS;

  for (let offset = -4; offset <= 4; offset += 1) {
    const candidate = new Date(approximate + offset * DAY_MS);
    const parts = persianDateTimeParts(candidate);
    if (parts.year === year && parts.month === month && parts.day === day) {
      gregorianDateCache.set(key, candidate);
      return new Date(candidate);
    }
  }
  throw new Error('Invalid Persian date');
}

function timeZoneOffsetMilliseconds(date: Date): number {
  const parts = numericParts(gregorianPartsFormatter, date);
  const localAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return localAsUtc - date.getTime();
}

export function persianDateTimeToIso(value: PersianDateTime): string {
  if (value.hour < 0 || value.hour > 23 || value.minute < 0 || value.minute > 59)
    throw new Error('Invalid Persian time');

  const gregorian = gregorianDateForPersian(value.year, value.month, value.day);
  const localUtc = Date.UTC(
    gregorian.getUTCFullYear(),
    gregorian.getUTCMonth(),
    gregorian.getUTCDate(),
    value.hour,
    value.minute,
  );
  let instant = new Date(localUtc);
  let offset = timeZoneOffsetMilliseconds(instant);
  instant = new Date(localUtc - offset);
  const correctedOffset = timeZoneOffsetMilliseconds(instant);
  if (correctedOffset !== offset) {
    offset = correctedOffset;
    instant = new Date(localUtc - offset);
  }
  const roundTrip = persianDateTimeParts(instant);
  if (
    roundTrip.year !== value.year ||
    roundTrip.month !== value.month ||
    roundTrip.day !== value.day ||
    roundTrip.hour !== value.hour ||
    roundTrip.minute !== value.minute
  )
    throw new Error('Invalid Persian date/time');
  return instant.toISOString();
}

export function shiftPersianMonth(year: number, month: number, delta: number) {
  const zeroBased = year * 12 + (month - 1) + delta;

  return {
    year: Math.floor(zeroBased / 12),
    month: ((zeroBased % 12) + 12) % 12 + 1,
  };
}

export function persianMonthLength(year: number, month: number): number {
  const current = gregorianDateForPersian(year, month, 1);
  const nextMonth = shiftPersianMonth(year, month, 1);
  const next = gregorianDateForPersian(nextMonth.year, nextMonth.month, 1);
  return Math.round((next.getTime() - current.getTime()) / DAY_MS);
}

export function persianMonthStartWeekday(year: number, month: number): number {
  const date = gregorianDateForPersian(year, month, 1);
  return (date.getUTCDay() + 1) % 7;
}

export function persianMonthName(year: number, month: number): string {
  return monthFormatter.format(gregorianDateForPersian(year, month, 1));
}

export function nowInAdminTimeZone(): PersianDateTime {
  return persianDateTimeParts(new Date());
}
