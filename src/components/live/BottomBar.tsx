'use client';

import React from 'react';
import type { PostureMode } from '@/modules/posture/types/posture.types.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface BottomBarProps {
  // 'bar': round buttons along the bottom of the phone screen; 'row': a row in the laptop side panel
  variant: 'bar' | 'row';
  mode: PostureMode;
  isCalibrated: boolean;
  isCalibrating: boolean;
  isClassroomCalibrating: boolean;
  isPaused: boolean;
  onStartCalibration: () => void;
  onStartClassroomCalibration: () => void;
  onTogglePause: () => void;
  onOpenSettings: () => void;
}

interface ActionProps {
  variant: 'bar' | 'row';
  icon: string;
  label: string;
  caption: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}

function Action({ variant, icon, label, caption, onClick, disabled, primary }: ActionProps) {
  if (variant === 'row') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={caption}
        className={`flex-1 min-h-[64px] rounded-2xl border px-2 py-2 text-sm font-semibold leading-tight flex flex-col items-center justify-center gap-1 transition disabled:opacity-40 ${
          primary
            ? 'bg-indigo-600 border-indigo-400 text-white hover:bg-indigo-500'
            : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
        }`}
      >
        <span aria-hidden="true" className="text-xl">
          {icon}
        </span>
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={caption}
      className="flex w-24 flex-col items-center gap-1 text-sm font-medium text-slate-100 transition disabled:opacity-40"
    >
      <span
        aria-hidden="true"
        className={`flex items-center justify-center rounded-full border text-2xl ${
          primary ? 'h-16 w-16 bg-indigo-600 border-indigo-400' : 'h-14 w-14 bg-slate-800 border-slate-600'
        }`}
      >
        {icon}
      </span>
      {label}
    </button>
  );
}

/** The three main actions: calibrate, pause/resume, settings. */
export function BottomBar({
  variant,
  mode,
  isCalibrated,
  isCalibrating,
  isClassroomCalibrating,
  isPaused,
  onStartCalibration,
  onStartClassroomCalibration,
  onTogglePause,
  onOpenSettings,
}: BottomBarProps) {
  const { messages } = useLocale();
  const b = messages.bottomBar;

  const calibrate =
    mode === 'classroom'
      ? {
          label: isClassroomCalibrating ? b.recordClassActive : b.recordClass,
          caption: b.recordClassCaption,
          onClick: onStartClassroomCalibration,
          disabled: isClassroomCalibrating || isPaused,
        }
      : {
          label: b.calibrate,
          caption: isCalibrated ? b.calibrateCaptionCalibrated : b.calibrateCaptionUncalibrated,
          onClick: onStartCalibration,
          disabled: isCalibrating || isPaused,
        };

  const actions = (
    <>
      <Action variant={variant} icon="" {...calibrate} />
      <Action
        variant={variant}
        primary
        icon={isPaused ? '▶' : '⏸'}
        label={isPaused ? b.resume : b.pause}
        caption={b.pauseCaption}
        onClick={onTogglePause}
        // Pausing mid-calibration would freeze the spoken guidance; cancel the calibration instead
        disabled={isCalibrating}
      />
      <Action variant={variant} icon="" label={b.settings} caption={b.settingsCaption} onClick={onOpenSettings} />
    </>
  );

  if (variant === 'row') return <div className="flex shrink-0 gap-2">{actions}</div>;

  return (
    <nav
      aria-label={b.navAria}
      className="flex items-end justify-around bg-slate-950/85 backdrop-blur px-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {actions}
    </nav>
  );
}
