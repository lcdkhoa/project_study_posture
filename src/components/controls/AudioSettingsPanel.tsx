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

export function AudioSettingsPanel({ volume, soundEnabled, speechEnabled, onVolumeChange }: AudioSettingsPanelProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
      <details className="text-xs text-slate-400 group">
        <summary className="cursor-pointer hover:text-white font-semibold select-none flex items-center justify-between">
          <span>🔊 Âm thanh & giọng nói cảnh báo</span>
          <span className="text-slate-500 group-open:rotate-180 transition-transform">▼</span>
        </summary>
        <div className="mt-3 space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
          <div title="Âm lượng chung cho tiếng beep và giọng nói">
            <div className="flex justify-between mb-1">
              <span>Âm lượng:</span>
              <span className="text-white font-mono">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1.5">Nghe thử câu cảnh báo:</div>
            <div className="flex flex-wrap gap-1.5">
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
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
                >
                  ▶ {ALERT_PHRASES[key].label}
                </button>
              ))}
            </div>
            {!soundEnabled && !speechEnabled && (
              <p className="text-amber-300 mt-1.5">Beep và Giọng nói đang tắt (bật ở thanh trên cùng).</p>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            Giọng nói phát từ file thu sẵn trong <code>public/audio</code> nếu có. Thiếu file thì máy tự đọc bằng giọng
            tiếng Việt cài trên Windows/điện thoại.
          </p>
        </div>
      </details>
    </div>
  );
}
