'use client';

import React from 'react';

interface SessionChipsProps {
  clockFormatted: string;
  goodPosturePercentage: number;
  alertCount: number;
}

const chipClass =
  'rounded-full border border-slate-600/80 bg-slate-950/75 px-3 py-1 text-sm font-medium text-slate-100 backdrop-blur tabular-nums';

/** This session in three numbers: study time, share of good posture, reminders given. */
export function SessionChips({ clockFormatted, goodPosturePercentage, alertCount }: SessionChipsProps) {
  return (
    <div className="flex flex-wrap justify-center gap-2" aria-label="Buổi học">
      <span className={chipClass} title="Thời gian học">
        ⏱ {clockFormatted}
      </span>
      <span className={chipClass} title="Tỷ lệ thời gian ngồi đúng">
        👍 {goodPosturePercentage}%
      </span>
      <span className={chipClass} title="Số lần nhắc">
        🔔 {alertCount} lần
      </span>
    </div>
  );
}
