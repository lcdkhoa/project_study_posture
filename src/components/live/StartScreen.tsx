'use client';

import React from 'react';
import { LanguageToggle } from '@/components/controls/LanguageToggle.tsx';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface StartScreenProps {
  isLoading: boolean;
  errorText?: string | null;
  onStart: () => void;
  onOpenSettings: () => void;
}

/** Shown until the camera runs (and again when it stops): one big button, nothing else to learn. */
export function StartScreen({ isLoading, errorText, onStart, onOpenSettings }: StartScreenProps) {
  const { messages } = useLocale();

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-slate-950 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))]">
        <LanguageToggle variant="pill" />
      </div>

      <h1 className="text-2xl font-bold text-white">Posture Guard</h1>

      <button
        type="button"
        onClick={onStart}
        disabled={isLoading}
        className="w-full max-w-xs min-h-[64px] rounded-2xl bg-indigo-600 px-6 text-lg font-bold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-60"
      >
        {isLoading ? messages.start.loadingModel : messages.start.startButton}
      </button>

      {/* Mode, camera and sound can be chosen before starting (or after a failed start) */}
      <button
        type="button"
        onClick={onOpenSettings}
        className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-5 text-base font-semibold text-slate-100 hover:bg-slate-700"
      >
        {messages.start.settings}
      </button>

      {errorText && (
        <p role="alert" className="max-w-sm rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-sm text-rose-100">
          {errorText}
        </p>
      )}
    </div>
  );
}
