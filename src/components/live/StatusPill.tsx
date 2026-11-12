'use client';

import React from 'react';
import type { StatusText, StatusTone } from './status-text.ts';

const TONE_CLASS: Record<StatusTone, string> = {
  ok: 'bg-emerald-950/90 border-emerald-500/70 text-emerald-100',
  warn: 'bg-amber-950/90 border-amber-500/70 text-amber-100',
  danger: 'bg-rose-950/95 border-rose-500 text-rose-50',
  idle: 'bg-slate-900/90 border-slate-600 text-slate-100',
  setup: 'bg-slate-900/90 border-amber-500/60 text-amber-100',
};

interface StatusPillProps {
  status: StatusText;
  // Seconds the current deviation has lasted (personal mode), shown while it builds up
  violationSeconds?: number;
}

/** Large status strip: readable from the seat at a glance. */
export function StatusPill({ status, violationSeconds }: StatusPillProps) {
  return (
    <div
      role="status"
      className={`flex items-center gap-3 px-4 py-3 rounded-2xl border backdrop-blur-md shadow-lg ${TONE_CLASS[status.tone]}`}
    >
      <span className="text-2xl leading-none shrink-0" aria-hidden="true">
        {status.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-bold text-base leading-tight">{status.title}</div>
        {status.detail && <div className="text-sm opacity-90 line-clamp-2">{status.detail}</div>}
      </div>
      {violationSeconds !== undefined && (
        <span className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-sm font-bold text-white tabular-nums">
          {violationSeconds.toFixed(1)}s
        </span>
      )}
    </div>
  );
}
