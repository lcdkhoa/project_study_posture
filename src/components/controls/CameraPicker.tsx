'use client';

import type { CameraOption } from '@/modules/vision/services/camera-labels.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface CameraPickerProps {
  options: CameraOption[];
  activeDeviceId?: string;
  onSelect: (deviceId: string) => void;
}

export default function CameraPicker({ options, activeDeviceId, onSelect }: CameraPickerProps) {
  const { messages } = useLocale();

  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={messages.camera.pickerLabel}>
      <span className="font-semibold text-slate-300">{messages.camera.pickerLabel}</span>
      {options.map((option) => {
        const active = option.deviceId === activeDeviceId;
        return (
          <button
            key={option.deviceId}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option.deviceId)}
            className={`min-h-[44px] w-full rounded-lg border px-3 py-2 text-left font-medium transition-colors ${
              active
                ? 'border-indigo-500 bg-indigo-600/30 text-white'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span className="block">{option.name}</span>
            {option.note && <span className="block text-[11px] font-normal text-slate-400">{option.note}</span>}
          </button>
        );
      })}
    </div>
  );
}
