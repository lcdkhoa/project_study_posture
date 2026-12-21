'use client';

import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { DEFAULT_LOCALE, getMessages, type Locale, type Messages } from './index.ts';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  messages: Messages;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  messages: getMessages(DEFAULT_LOCALE),
});

interface LocaleProviderProps {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  children: React.ReactNode;
}

export function LocaleProvider({ locale, setLocale, children }: LocaleProviderProps) {
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, messages: getMessages(locale) }),
    [locale, setLocale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
