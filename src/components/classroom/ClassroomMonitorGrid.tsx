'use client';

import React from 'react';
import type { EvaluationResult } from '@/modules/posture/types/posture.types.ts';

interface ClassroomMonitorGridProps {
  evalResult: EvaluationResult;
  isCalibrating: boolean;
}

export function ClassroomMonitorGrid({ evalResult, isCalibrating }: ClassroomMonitorGridProps) {
  const students = evalResult.annotatedPoses;
  const missingBaseline = students.some((s) => s.readings && !s.readings.hasBaseline);

  return (
    <div id="panel-classroom" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-300">
            Bảng Giám Sát Lớp Học (Giáo Viên)
          </h2>
          <p className="text-[11px] text-slate-400">
            Sắp xếp vị trí học sinh từ Trái sang Phải trên màn hình
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-lg text-slate-300">
            Sĩ số khung hình: <strong className="text-white">{students.length}</strong>
          </span>
        </div>
      </div>

      {isCalibrating ? (
        <p className="text-xs text-indigo-200 bg-indigo-950/50 border border-indigo-500/30 rounded-xl p-3">
          Đang ghi mốc: các em ngồi thẳng lưng, nhìn lên bảng, giữ yên 3 giây...
        </p>
      ) : (
        missingBaseline && (
          <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-xl p-3">
            Có học sinh chưa có mốc tư thế: máy mới chỉ đo được lệch vai, chưa đo được cúi đầu. Bấm{' '}
            <strong>Ghi mốc cả lớp</strong> khi các em đang ngồi thẳng.
          </p>
        )
      )}

      {/* Live Student Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
        {students.length === 0 ? (
          <div className="col-span-2 text-center py-8 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            Chưa phát hiện học sinh nào trong vùng quan sát của Camera.
          </div>
        ) : (
          students.map((student, idx) => {
            const studentId = student.studentId || `HS #${idx + 1}`;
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
              ? `🚨 ${student.reasons?.join(' + ') || 'Vi phạm'}`
              : isWarning
              ? `⚠️ Đang lệch`
              : '✅ Ngồi chuẩn';

            return (
              <div
                key={studentId}
                className={`p-3 rounded-xl border ${cardBorder} transition flex flex-col justify-between gap-1.5`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-white">{studentId}</span>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${badgeClass}`}>
                    {statusLabel}
                  </span>
                </div>
                {r && (
                  <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                    <span>Đầu: {r.headHeightPct !== undefined ? `${r.headHeightPct}%` : 'chưa mốc'}</span>
                    <span>Lệch vai: {r.shoulderTiltDeg.toFixed(1)}°</span>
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
