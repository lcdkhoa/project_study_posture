import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCALE,
  isLocale,
  getMessages,
  intlLocale,
  formatStudentId,
} from '../src/modules/i18n/index.ts';

function collectLeafEntries(obj: Record<string, unknown>, prefix = ''): [string, unknown][] {
  const out: [string, unknown][] = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...collectLeafEntries(v as Record<string, unknown>, key));
    } else {
      out.push([key, v]);
    }
  }
  return out;
}

test('DEFAULT_LOCALE is vi and isLocale validates supported locales', () => {
  assert.equal(DEFAULT_LOCALE, 'vi');
  assert.equal(isLocale('vi'), true);
  assert.equal(isLocale('en'), true);
  assert.equal(isLocale('fr'), false);
  assert.equal(isLocale(''), false);
  assert.equal(isLocale(null), false);
  assert.equal(isLocale(123), false);
});

test('vi and en message dictionaries have identical keys and non-empty strings', () => {
  const viEntries = collectLeafEntries(getMessages('vi') as unknown as Record<string, unknown>);
  const enEntries = collectLeafEntries(getMessages('en') as unknown as Record<string, unknown>);

  assert.deepEqual(
    enEntries.map(([k]) => k).sort(),
    viEntries.map(([k]) => k).sort(),
    'en and vi dictionaries must define the exact same keys'
  );

  for (const [key, value] of [...viEntries, ...enEntries]) {
    if (typeof value === 'string') {
      assert.ok(value.trim().length > 0, `empty translation string at ${key}`);
    } else {
      assert.equal(typeof value, 'function', `expected string or function at ${key}`);
    }
  }
});

test('intlLocale maps app locale to BCP-47 tag', () => {
  assert.equal(intlLocale('vi'), 'vi-VN');
  assert.equal(intlLocale('en'), 'en-US');
});

test('formatStudentId keeps internal HS #N id stable and localizes display label', () => {
  assert.equal(formatStudentId('HS #1', 'vi'), 'HS #1');
  assert.equal(formatStudentId('HS #12', 'en'), 'Student #12');
  assert.equal(formatStudentId('Custom', 'en'), 'Custom');
});
