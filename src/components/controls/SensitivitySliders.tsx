'use client';

import React from 'react';
import type { PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import {
  DEFAULT_THRESHOLDS,
  getThresholdSourceNote,
  THRESHOLD_SOURCES,
} from '@/modules/posture/services/posture-science.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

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

export function SensitivitySliders({ thresholds, onThresholdsChange }: SensitivitySlidersProps) {
  const { locale, messages } = useLocale();
  const sl = messages.sliders;

  const sliders: { group: string; items: SliderSpec[] }[] = [
    {
      group: sl.sideGroup,
      items: [
        {
          key: 'maxNeckFlexionDeg',
          label: sl.maxNeckFlexionDegLabel,
          unit: '°',
          min: 10,
          max: 40,
          hint: sl.maxNeckFlexionDegHint,
        },
        {
          key: 'maxTrunkFlexionDeg',
          label: sl.maxTrunkFlexionDegLabel,
          unit: '°',
          min: 10,
          max: 40,
          hint: sl.maxTrunkFlexionDegHint,
        },
      ],
    },
    {
      group: sl.frontGroup,
      items: [
        {
          key: 'maxShoulderAngle',
          label: sl.maxShoulderAngleLabel,
          unit: '°',
          min: 3,
          max: 18,
          hint: sl.maxShoulderAngleHint,
        },
        {
          key: 'maxHeadTiltDeg',
          label: sl.maxHeadTiltDegLabel,
          unit: '°',
          min: 5,
          max: 25,
          hint: sl.maxHeadTiltDegHint,
        },
        {
          key: 'minHeadHeightPct',
          label: sl.minHeadHeightPctLabel,
          unit: '%',
          min: 60,
          max: 95,
          hint: sl.minHeadHeightPctHint,
        },
        {
          key: 'maxProximityRatio',
          label: sl.maxProximityRatioLabel,
          unit: '%',
          min: 110,
          max: 160,
          hint: sl.maxProximityRatioHint,
        },
      ],
    },
  ];

  return (
    <div className="space-y-4 text-sm text-slate-400">
      <div className="font-semibold text-slate-200">{sl.heading}</div>
      <p className="text-xs text-slate-500">
        <span className="text-emerald-300">{sl.legendBacked}</span>
        {sl.legendSuffix}
        <span className="text-amber-300">{sl.legendEngineering}</span>
        {locale === 'en' ? ' = group-chosen, needs testing. Hover a label for source.' : ' = nhóm tự chọn, cần kiểm chứng bằng thí nghiệm. Rê chuột lên nhãn để xem nguồn.'}
      </p>
      {sliders.map(({ group, items }) => (
        <div key={group} className="space-y-3">
          <div className="font-semibold text-slate-300">{group}</div>
          {items.map((s) => {
            const source = THRESHOLD_SOURCES[s.key];
            return (
              <div key={s.key} title={getThresholdSourceNote(s.key, locale)}>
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
                    <span className="text-slate-500">{sl.baseValue(DEFAULT_THRESHOLDS[s.key])}</span>
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={thresholds[s.key]}
                  onChange={(e) => onThresholdsChange({ ...thresholds, [s.key]: Number(e.target.value) })}
                  className="h-11 w-full accent-indigo-500 cursor-pointer"
                />
                <p className="text-xs text-slate-500">{s.hint}</p>
              </div>
            );
          })}
        </div>
      ))}
      <button
        type="button"
        onClick={() => onThresholdsChange({ ...DEFAULT_THRESHOLDS })}
        className="min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700"
      >
        {sl.resetButton}
      </button>
    </div>
  );
}
