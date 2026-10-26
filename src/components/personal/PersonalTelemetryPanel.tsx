'use client';

import React from 'react';
import type { EvaluationResult, PostureBaseline, PostureThresholds } from '@/modules/posture/types/posture.types.ts';

interface PersonalTelemetryPanelProps {
  evalResult: EvaluationResult;
  baseline: PostureBaseline;
  thresholds: PostureThresholds;
}

export function PersonalTelemetryPanel({
  evalResult,
  baseline,
  thresholds,
}: PersonalTelemetryPanelProps) {
  const t = evalResult.telemetry || {
    shoulderAngleDeg: 0,
    proximityPct: 100,
    neckPct: 100,
    isTilted: false,
    isTooClose: false,
    isSlouching: false,
  };

  const shoulderPercent = Math.min(100, (t.shoulderAngleDeg / 20) * 100);
  const distancePercent = Math.min(100, (t.proximityPct / 180) * 100);
  const slouchPercent = Math.min(100, Math.max(0, t.neckPct));

  return (
    <div id="panel-personal" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
          Thông số Hình học (Cá nhân)
        </h2>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-md border ${
            baseline.calibrated
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
          }`}
        >
          {baseline.calibrated
            ? `Đã hiệu chuẩn${baseline.calibratedAt ? ` · ${new Date(baseline.calibratedAt).toLocaleDateString('vi-VN')}` : ''}`
            : 'Mẫu cơ bản (chưa hiệu chuẩn)'}
        </span>
      </div>

      {/* Metric 1: Shoulder Tilt */}
      <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="font-medium text-slate-300">Độ lệch hai vai (Vẹo cột sống)</span>
          <span
            className={`font-mono font-bold ${
              t.isTilted ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {t.shoulderAngleDeg.toFixed(1)}°
          </span>
        </div>
        <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              t.isTilted ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${shoulderPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Chuẩn: &lt; {thresholds.maxShoulderAngle}°</span>
          <span className={t.isTilted ? 'text-rose-400 font-bold' : 'text-slate-400'}>
            {t.isTilted ? 'Lệch vai!' : 'Cân đối'}
          </span>
        </div>
      </div>

      {/* Metric 2: Screen Proximity */}
      <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="font-medium text-slate-300">Khoảng cách mắt - màn hình</span>
          <span
            className={`font-mono font-bold ${
              t.isTooClose ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {t.proximityPct}%
          </span>
        </div>
        <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              t.isTooClose ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${distancePercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Ngưỡng cúi gần: &gt; {thresholds.maxProximityRatio}% chuẩn</span>
          <span className={t.isTooClose ? 'text-rose-400 font-bold' : 'text-slate-400'}>
            {t.isTooClose ? 'Cúi quá gần!' : 'An toàn'}
          </span>
        </div>
      </div>

      {/* Metric 3: Head Slouch */}
      <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="font-medium text-slate-300">Độ cúi đầu / Gù cổ (Tỷ lệ Cổ - Vai)</span>
          <span
            className={`font-mono font-bold ${
              t.isSlouching ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {t.neckPct}%
          </span>
        </div>
        <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              t.isSlouching ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${slouchPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Ngưỡng cúi gục: &lt; {thresholds.minNeckRatio}% cổ chuẩn</span>
          <span className={t.isSlouching ? 'text-rose-400 font-bold' : 'text-slate-400'}>
            {t.isSlouching ? 'Đang gù / cúi đầu!' : 'Thẳng cổ'}
          </span>
        </div>
      </div>
    </div>
  );
}
