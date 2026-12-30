import { TimezoneCode, TimezoneOption } from '../types/rss';

export const TIMEZONE_ORDER: TimezoneCode[] = ['WIB', 'ET', 'UK', 'UTC'];

export const TIMEZONE_MAP: Record<TimezoneCode, TimezoneOption> = {
  WIB: {
    code: 'WIB',
    label: 'WIB (Indonesia)',
    ianaTimeZone: 'Asia/Jakarta',
    offsetLabel: 'UTC+7',
  },
  ET: {
    code: 'ET',
    label: 'Eastern Time (US)',
    ianaTimeZone: 'America/New_York',
    offsetLabel: 'UTC-5 / UTC-4 DST',
  },
  UK: {
    code: 'UK',
    label: 'UK Time (London)',
    ianaTimeZone: 'Europe/London',
    offsetLabel: 'GMT / BST DST',
  },
  UTC: {
    code: 'UTC',
    label: 'UTC (Universal)',
    ianaTimeZone: 'UTC',
    offsetLabel: 'UTC+0',
  },
};

export function formatToTimezone(
  dateInput: string | Date,
  tzCode: TimezoneCode = 'WIB',
  fallbackLabel = 'Date unavailable'
): string {
  if (!dateInput) return fallbackLabel;
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;

  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) {
    return fallbackLabel;
  }

  const config = TIMEZONE_MAP[tzCode] || TIMEZONE_MAP.WIB;

  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.ianaTimeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  });

  return `${formatter.format(date)} ${config.code}`;
}

export function formatAllTimezones(
  dateInput: string | Date,
  fallbackLabel = 'Date unavailable'
): Record<TimezoneCode, string> | null {
  if (!dateInput) return null;
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) {
    return null;
  }

  return {
    WIB: formatToTimezone(date, 'WIB', fallbackLabel),
    ET: formatToTimezone(date, 'ET', fallbackLabel),
    UK: formatToTimezone(date, 'UK', fallbackLabel),
    UTC: formatToTimezone(date, 'UTC', fallbackLabel),
  };
}
