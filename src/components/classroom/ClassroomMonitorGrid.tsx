'use client';

import React from 'react';
import type { EvaluationResult } from '@/modules/posture/types/posture.types.ts';
import { formatStudentId } from '@/modules/i18n/index.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface ClassroomMonitorGridProps {
  evalResult: EvaluationResult;
  isCalibrating: boolean;
}

export function ClassroomMonitorGrid({ evalResult, isCalibrating }: ClassroomMonitorGridProps) {
  const { locale, messages } = useLocale();
  const c = messages.classroom;
  const students = evalResult.annotatedPoses;
  const missingBaseline = students.some((s) => s.readings && !s.readings.hasBaseline);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-300">{c.heading}</h2>
          <p className="text-xs text-slate-400">{c.sortCaption}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-lg text-slate-300">
            {c.countLabel} <strong className="text-white">{students.length}</strong>
          </span>
        </div>
      </div>

      {isCalibrating ? (
        <p className="text-sm text-indigo-200 bg-indigo-950/50 border border-indigo-500/30 rounded-xl p-3">
          {c.calibratingNotice}
        </p>
      ) : (
        missingBaseline && (
          <p className="text-sm text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-xl p-3">
            {c.missingBaselinePre}
            <strong>{c.missingBaselineBold}</strong>
            {c.missingBaselinePost}
          </p>
        )
      )}

      {/* Live Student Cards Grid */}
      <div className="grid grid-cols-1 gap-2.5 max-h-72 overflow-y-auto pr-1">
        {students.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-500 border border-dashed border-slate-800 rounded-xl">
            {c.emptyFrame}
          </div>
        ) : (
          students.map((student, idx) => {
            const studentId = student.studentId || `HS #${idx + 1}`;
            const displayId = formatStudentId(studentId, locale);
            const r = student.readings;

            const isConfirmed = student.isViolating;
            const isWarning = student.isWarning;

            const cardBorder = isConfirmed
              ? 'border-rose-500 bg-rose-950/40'
              : isWarning
              ? 'border-amber-500/50 bg-amber-950/20'
              : 'border-slate-700/70 bg-slate-800/50';

            const badgeClass = isConfirmed
              ? 'bg-rose-600 text-white font-bold'
              : isWarning
              ? 'bg-amber-500/20 text-amber-300'
              : 'bg-emerald-500/20 text-emerald-300';

            const statusLabel = isConfirmed
              ? `${student.reasons?.join(' + ') || c.statusViolationFallback}`
              : isWarning
              ? c.statusWarning
              : c.statusOk;

            return (
              <div
                key={studentId}
                className={`p-3 rounded-xl border ${cardBorder} transition flex flex-col justify-between gap-1.5`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-white">{displayId}</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${badgeClass}`}>
                    {statusLabel}
                  </span>
                </div>
                {r && (
                  <div className="flex justify-between text-xs text-slate-400 font-mono">
                    <span>
                      {c.headLabel} {r.headHeightPct !== undefined ? `${r.headHeightPct}%` : c.noBaselineShort}
                    </span>
                    <span>
                      {c.shoulderTiltLabel} {r.shoulderTiltDeg.toFixed(1)}°
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
