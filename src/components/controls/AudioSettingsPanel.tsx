'use client';

import React from 'react';
import { ALERT_CLIP_KEYS, ALERT_PHRASES } from '@/modules/posture/services/alert-phrases.ts';
import { defaultAlertSynthesizer } from '@/modules/posture/services/alert-synthesizer.ts';

interface AudioSettingsPanelProps {
  volume: number;
  soundEnabled: boolean;
  speechEnabled: boolean;
  onVolumeChange: (volume: number) => void;
}

/** Volume and a preview of each spoken alert (part of the Settings sheet). */
export function AudioSettingsPanel({ volume, soundEnabled, speechEnabled, onVolumeChange }: AudioSettingsPanelProps) {
  return (
    <div className="space-y-3 text-sm text-slate-300">
      <label className="block" title="Âm lượng chung cho tiếng beep và giọng nói">
        <span className="mb-1 flex justify-between">
          <span>🔊 Âm lượng</span>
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
        <div className="mb-1.5">Nghe thử câu cảnh báo:</div>
        <div className="flex flex-wrap gap-2">
          {ALERT_CLIP_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              title={`"${ALERT_PHRASES[key].text}"`}
              onClick={() => {
                defaultAlertSynthesizer.setVolume(volume);
                defaultAlertSynthesizer.preview(key, ALERT_PHRASES[key].text, {
                  playSound: soundEnabled,
                  speak: speechEnabled,
                });
              }}
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-slate-100 hover:bg-slate-700"
            >
              ▶ {ALERT_PHRASES[key].label}
            </button>
          ))}
        </div>
        {!soundEnabled && !speechEnabled && (
          <p className="mt-1.5 text-amber-300">Beep và Giọng nói đang tắt (bật ở ngay phía trên).</p>
        )}
      </div>

      <p className="text-xs leading-snug text-slate-500">
        Giọng nói phát từ file thu sẵn trong <code>public/audio</code> nếu có. Thiếu file thì máy tự đọc bằng giọng
        tiếng Việt cài trên Windows/điện thoại.
      </p>
    </div>
  );
}
