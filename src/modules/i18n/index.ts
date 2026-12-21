import { DEFAULT_LOCALE, isLocale, type Locale, type Messages } from './types.ts';
import { vi } from './messages/vi.ts';
import { en } from './messages/en.ts';

export { DEFAULT_LOCALE, isLocale, type Locale, type Messages };

const MESSAGES_BY_LOCALE: Record<Locale, Messages> = { vi, en };

export function getMessages(locale: Locale): Messages {
  return MESSAGES_BY_LOCALE[locale];
}

export function intlLocale(locale: Locale): 'vi-VN' | 'en-US' {
  return locale === 'en' ? 'en-US' : 'vi-VN';
}

/**
 * Formats an internal classroom track id (`HS #1`, `HS #2`, ...) for display/TTS
 * without changing the underlying id when the user switches languages mid-session.
 */
export function formatStudentId(studentId: string, locale: Locale): string {
  if (locale === 'en') {
    const m = /^HS #(\d+)$/.exec(studentId);
    if (m) return `Student #${m[1]}`;
  }
  return studentId;
}
