'use client';

import React from 'react';
import { ALERT_CLIP_KEYS, getAlertPhrases } from '@/modules/posture/services/alert-phrases.ts';
import { defaultAlertSynthesizer } from '@/modules/posture/services/alert-synthesizer.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface AudioSettingsPanelProps {
  volume: number;
  soundEnabled: boolean;
  speechEnabled: boolean;
  onVolumeChange: (volume: number) => void;
}

/** Volume and a preview of each spoken alert (part of the Settings sheet). */
export function AudioSettingsPanel({ volume, soundEnabled, speechEnabled, onVolumeChange }: AudioSettingsPanelProps) {
  const { locale, messages } = useLocale();
  const a = messages.audio;
  const phrases = getAlertPhrases(locale);

  return (
    <div className="space-y-3 text-sm text-slate-300">
      <label className="block" title={a.volumeTitle}>
        <span className="mb-1 flex justify-between">
          <span>{a.volumeLabel}</span>
          <span className="font-mono text-white">{Math.round(volume * 100)}%</span>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          value={Math.round(volume * 100)}
          onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          className="h-11 w-full cursor-pointer accent-indigo-500"
        />
      </label>

      <div>
        <div className="mb-1.5">{a.previewHeading}</div>
        <div className="flex flex-wrap gap-2">
          {ALERT_CLIP_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              title={`"${phrases[key].text}"`}
              onClick={() => {
                defaultAlertSynthesizer.setVolume(volume);
                defaultAlertSynthesizer.preview(key, phrases[key].text, {
                  playSound: soundEnabled,
                  speak: speechEnabled,
                  locale,
                });
              }}
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-slate-100 hover:bg-slate-700"
            >
              ▶ {phrases[key].label}
            </button>
          ))}
        </div>
        {!soundEnabled && !speechEnabled && <p className="mt-1.5 text-amber-300">{a.bothOffWarning}</p>}
      </div>

      <p className="text-xs leading-snug text-slate-500">
        {a.fallbackNotePre}
        <code>{locale === 'en' ? 'public/audio/en' : 'public/audio'}</code>
        {a.fallbackNotePost}
      </p>
    </div>
  );
}
