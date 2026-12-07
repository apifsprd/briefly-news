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
    label: 'Eastern Time (AS)',
    ianaTimeZone: 'America/New_York',
    offsetLabel: 'UTC-5 / UTC-4 DST',
  },
  UK: {
    code: 'UK',
    label: 'British Time (Inggris)',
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

/**
 * Mengonversi pubDate berita ke string format lokal berdasarkan zona waktu aktif
 */
export function formatToTimezone(
  dateInput: string | Date,
  tzCode: TimezoneCode = 'WIB'
): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;

  if (Number.isNaN(date.getTime())) {
    return 'Waktu tidak valid';
  }

  const config = TIMEZONE_MAP[tzCode] || TIMEZONE_MAP.WIB;

  const formatter = new Intl.DateTimeFormat('id-ID', {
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

/**
 * Mengembalikan hasil format tanggal untuk ke-4 zona waktu sekaligus (digunakan di Reader Modal)
 */
export function formatAllTimezones(
  dateInput: string | Date
): Record<TimezoneCode, string> {
  return {
    WIB: formatToTimezone(dateInput, 'WIB'),
    ET: formatToTimezone(dateInput, 'ET'),
    UK: formatToTimezone(dateInput, 'UK'),
    UTC: formatToTimezone(dateInput, 'UTC'),
  };
}
