'use client';

import React from 'react';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface SessionChipsProps {
  clockFormatted: string;
  goodPosturePercentage: number;
  alertCount: number;
}

const chipClass =
  'rounded-full border border-slate-600/80 bg-slate-950/75 px-3 py-1 text-sm font-medium text-slate-100 backdrop-blur tabular-nums';

/** This session in three numbers: study time, share of good posture, reminders given. */
export function SessionChips({ clockFormatted, goodPosturePercentage, alertCount }: SessionChipsProps) {
  const { messages } = useLocale();
  const c = messages.chips;

  return (
    <div className="flex flex-wrap justify-center gap-2" aria-label={c.sessionAria}>
      <span className={chipClass} title={c.studyTimeTitle}>
        {clockFormatted}
      </span>
      <span className={chipClass} title={c.goodPostureTitle}>
        {goodPosturePercentage}%
      </span>
      <span className={chipClass} title={c.remindersTitle}>
        {c.remindersCount(alertCount)}
      </span>
    </div>
  );
}
