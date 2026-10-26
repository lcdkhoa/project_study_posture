'use client';

import React from 'react';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import { DEFAULT_THRESHOLDS, THRESHOLD_SOURCES } from '@/modules/posture/services/posture-science.ts';

interface SensitivitySlidersProps {
  thresholds: PostureThresholds;
  onThresholdsChange: (thresholds: PostureThresholds) => void;
}

interface SliderSpec {
  key: keyof PostureThresholds;
  label: string;
  unit: string;
  min: number;
  max: number;
  hint: string;
}

const SLIDERS: { group: string; items: SliderSpec[] }[] = [
  {
    group: 'Camera bên hông (đo theo độ)',
    items: [
      { key: 'maxNeckFlexionDeg', label: 'Cúi cổ tối đa', unit: '°', min: 10, max: 40, hint: 'Số nhỏ = nhắc sớm khi bắt đầu cúi.' },
      { key: 'maxTrunkFlexionDeg', label: 'Gập thân tối đa', unit: '°', min: 10, max: 40, hint: 'Số nhỏ = nhắc sớm khi đổ người về trước.' },
    ],
  },
  {
    group: 'Camera chính diện',
    items: [
      { key: 'minEyeDistanceCm', label: 'Khoảng cách mắt tối thiểu', unit: ' cm', min: 25, max: 80, hint: 'Gần hơn số này thì nhắc ngồi xa ra.' },
      { key: 'maxShoulderAngle', label: 'Lệch vai tối đa', unit: '°', min: 3, max: 18, hint: 'Số nhỏ = nhắc khi vai hơi nghiêng.' },
      { key: 'maxHeadTiltDeg', label: 'Nghiêng đầu tối đa', unit: '°', min: 5, max: 25, hint: 'Số nhỏ = nhắc khi đầu hơi nghiêng.' },
      { key: 'minHeadHeightPct', label: 'Độ cao đầu tối thiểu', unit: '%', min: 60, max: 95, hint: 'Số lớn = nhắc ngay khi hơi cúi đầu.' },
      { key: 'maxProximityRatio', label: 'Cỡ vai tối đa (khi chưa có cm)', unit: '%', min: 110, max: 160, hint: 'Số nhỏ = nhắc sớm khi nhích lại gần.' },
    ],
  },
];

export function SensitivitySliders({ thresholds, onThresholdsChange }: SensitivitySlidersProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
      <details className="text-xs text-slate-400 group">
        <summary className="cursor-pointer hover:text-white font-semibold select-none flex items-center justify-between">
          <span>⚙️ Tinh chỉnh ngưỡng cảnh báo</span>
          <span className="text-slate-500 group-open:rotate-180 transition-transform">▼</span>
        </summary>
        <div className="mt-3 space-y-4 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
          <p className="text-[11px] text-slate-500">
            <span className="text-emerald-300">Có nguồn</span> = lấy từ chuẩn đã công bố (RULA, OSHA).{' '}
            <span className="text-amber-300">Ngưỡng kỹ thuật</span> = nhóm tự chọn, cần kiểm chứng bằng thí nghiệm. Rê
            chuột lên nhãn để xem nguồn.
          </p>
          {SLIDERS.map(({ group, items }) => (
            <div key={group} className="space-y-3">
              <div className="font-semibold text-slate-300">{group}</div>
              {items.map((s) => {
                const source = THRESHOLD_SOURCES[s.key];
                return (
                  <div key={s.key} title={source.note}>
                    <div className="flex justify-between items-center mb-1 gap-2">
                      <span className="flex items-center gap-1.5">
                        {s.label}
                        <span className={source.basis === 'standard' ? 'text-emerald-300' : 'text-amber-300'}>
                          {source.basis === 'standard' ? '●' : '○'}
                        </span>
                      </span>
                      <span className="text-white font-mono">
                        {thresholds[s.key]}
                        {s.unit}
                        <span className="text-slate-500"> (gốc {DEFAULT_THRESHOLDS[s.key]})</span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={thresholds[s.key]}
                      onChange={(e) => onThresholdsChange({ ...thresholds, [s.key]: Number(e.target.value) })}
                      className="w-full accent-indigo-500 cursor-pointer"
                    />
                    <p className="text-[11px] text-slate-500">{s.hint}</p>
                  </div>
                );
              })}
            </div>
          ))}
          <button
            type="button"
            onClick={() => onThresholdsChange({ ...DEFAULT_THRESHOLDS })}
            className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700"
          >
            Khôi phục ngưỡng gốc
          </button>
        </div>
      </details>
    </div>
  );
}
