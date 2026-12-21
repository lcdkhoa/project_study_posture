'use client';

import React from 'react';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';
import type { Locale } from '@/modules/i18n/types.ts';

interface LanguageToggleProps {
  variant?: 'pill' | 'row';
}

const OPTIONS: readonly { value: Locale; short: string }[] = [
  { value: 'vi', short: 'VI' },
  { value: 'en', short: 'EN' },
];

/** Language switcher (Vietnamese / English). Compact pill on StartScreen, full row in SettingsSheet. */
export function LanguageToggle({ variant = 'pill' }: LanguageToggleProps) {
  const { locale, setLocale, messages } = useLocale();

  if (variant === 'row') {
    return (
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={messages.common.languageGroupAria}>
        {OPTIONS.map(({ value }) => {
          const active = locale === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setLocale(value)}
              className={`min-h-[48px] rounded-xl border px-3 py-2 text-center text-sm font-semibold transition ${
                active
                  ? 'border-indigo-400 bg-indigo-600/30 text-white'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {value === 'vi' ? messages.common.languageNameVi : messages.common.languageNameEn}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={messages.common.languageGroupAria}
      className="inline-flex rounded-full border border-slate-700 bg-slate-900/90 p-1 backdrop-blur"
    >
      {OPTIONS.map(({ value, short }) => {
        const active = locale === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setLocale(value)}
            className={`min-h-[36px] min-w-[44px] rounded-full px-3 text-sm font-semibold transition ${
              active ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            {short}
          </button>
        );
      })}
    </div>
  );
}
