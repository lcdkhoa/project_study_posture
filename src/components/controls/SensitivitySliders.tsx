'use client';

import React from 'react';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';

interface SensitivitySlidersProps {
  thresholds: PostureThresholds;
  onThresholdsChange: (thresholds: PostureThresholds) => void;
}

export function SensitivitySliders({
  thresholds,
  onThresholdsChange,
}: SensitivitySlidersProps) {
  const handleShoulderChange = (val: number) => {
    onThresholdsChange({ ...thresholds, maxShoulderAngle: val });
  };

  const handleDistChange = (val: number) => {
    onThresholdsChange({ ...thresholds, maxProximityRatio: val });
  };

  const handleSlouchChange = (val: number) => {
    onThresholdsChange({ ...thresholds, minNeckRatio: val });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
      <details className="text-xs text-slate-400 group">
        <summary className="cursor-pointer hover:text-white font-semibold select-none flex items-center justify-between">
          <span>⚙️ Tinh chỉnh độ nhạy góc & tỷ lệ phát hiện</span>
          <span className="text-slate-500 group-open:rotate-180 transition-transform">▼</span>
        </summary>
        <div className="mt-3 space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
          <div title="Vai nghiêng quá số độ này thì tính là lệch vai">
            <div className="flex justify-between mb-1">
              <span>Góc lệch vai tối đa (Cả 2 chế độ):</span>
              <span className="text-white font-mono">{thresholds.maxShoulderAngle}°</span>
            </div>
            <input
              type="range"
              min="4"
              max="18"
              value={thresholds.maxShoulderAngle}
              onChange={(e) => handleShoulderChange(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <p className="text-[11px] text-slate-500">Số nhỏ = nhắc khi vai hơi nghiêng. Số lớn = chỉ nhắc khi lệch nhiều.</p>
          </div>

          <div title="Vai to hơn tư thế chuẩn quá % này nghĩa là em đang ngồi quá gần">
            <div className="flex justify-between mb-1">
              <span>Ngưỡng cúi sát màn hình (Chế độ cá nhân):</span>
              <span className="text-white font-mono">{thresholds.maxProximityRatio}%</span>
            </div>
            <input
              type="range"
              min="110"
              max="160"
              value={thresholds.maxProximityRatio}
              onChange={(e) => handleDistChange(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <p className="text-[11px] text-slate-500">Số nhỏ = nhắc sớm khi em nhích lại gần màn hình.</p>
          </div>

          <div title="Khoảng cách đầu–vai còn dưới % này so với chuẩn thì tính là gù/cúi gục">
            <div className="flex justify-between mb-1">
              <span>Ngưỡng gù/cúi gục đầu (% chiều cao cổ còn lại):</span>
              <span className="text-white font-mono">{thresholds.minNeckRatio}%</span>
            </div>
            <input
              type="range"
              min="55"
              max="90"
              value={thresholds.minNeckRatio}
              onChange={(e) => handleSlouchChange(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <p className="text-[11px] text-slate-500">Số lớn = nhắc ngay khi hơi cúi đầu. Số nhỏ = chỉ nhắc khi gục hẳn.</p>
          </div>
        </div>
      </details>
    </div>
  );
}
