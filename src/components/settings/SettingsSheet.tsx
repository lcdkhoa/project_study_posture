'use client';

import React, { useEffect, useRef } from 'react';
import type { PostureMode, PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';
import type { CameraFacing } from '@/modules/vision/hooks/use-camera-stream.ts';
import type { CameraOption } from '@/modules/vision/services/camera-labels.ts';
import type { LogEntry } from '@/modules/analytics/types/analytics.types.ts';
import CameraPicker from '@/components/controls/CameraPicker.tsx';
import { AudioSettingsPanel } from '@/components/controls/AudioSettingsPanel.tsx';
import { SensitivitySliders } from '@/components/controls/SensitivitySliders.tsx';
import { LanguageToggle } from '@/components/controls/LanguageToggle.tsx';
import { RulerCalibration } from '@/components/personal/PersonalTelemetryPanel.tsx';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  // Chế độ
  mode: PostureMode;
  onModeChange: (mode: PostureMode) => void;
  // Vị trí camera
  view: CameraView;
  onViewChange: (view: CameraView) => void;
  isCalibrating: boolean;
  // Camera
  isCameraRunning: boolean; // Off: the device list is unknown and switching only changes the saved choice
  cameraOptions: CameraOption[];
  activeDeviceId?: string;
  onSelectDevice: (deviceId: string) => void;
  cameraFacing: CameraFacing;
  onSwitchFacing: () => void;
  isMirrored: boolean;
  onToggleMirror: () => void;
  // Cảnh báo
  delaySeconds: number;
  onDelayChange: (delay: number) => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  speechEnabled: boolean;
  onToggleSpeech: (enabled: boolean) => void;
  volume: number;
  onVolumeChange: (volume: number) => void;
  // Nâng cao
  thresholds: PostureThresholds;
  onThresholdsChange: (thresholds: PostureThresholds) => void;
  measurements: React.ReactNode; // Detailed readings; the laptop shows them beside the camera instead
  focalCalibrated: boolean;
  canMeasureIris: boolean;
  onCalibrateFocal: (knownDistanceCm: number) => boolean;
  logs: LogEntry[];
  onResetStats: () => void;
}

const DELAY_CHOICES = [3, 5, 7] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">{title}</h3>
      {children}
    </section>
  );
}

function choiceClass(selected: boolean): string {
  return `min-h-[48px] rounded-xl border px-3 py-2 text-left text-sm transition disabled:opacity-40 ${
    selected ? 'border-indigo-400 bg-indigo-600/30 text-white' : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
  }`;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { messages } = useLocale();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-slate-100 hover:bg-slate-700"
    >
      <span>{label}</span>
      <span className={`font-bold ${checked ? 'text-indigo-300' : 'text-slate-500'}`}>
        {checked ? messages.common.on : messages.common.off}
      </span>
    </button>
  );
}

/**
 * Everything that is not needed while studying. A modal <dialog>: slides up from the
 * bottom on phones, sits on the right on laptops; closes on Escape or a tap outside.
 */
export function SettingsSheet(props: SettingsSheetProps) {
  const { locale, messages } = useLocale();
  const s = messages.settings;
  const { open, onClose, mode, view, isCalibrating } = props;
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onClose={onClose}
      // The dialog box has no padding, so a click whose target is the dialog itself landed on the backdrop
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="settings-sheet m-0 mt-auto w-full max-w-none max-h-none border-0 p-0 bg-transparent text-slate-100 lg:ml-auto lg:mt-0 lg:h-[100dvh] lg:w-[420px]"
    >
      <div className="flex max-h-[85dvh] flex-col rounded-t-3xl border-t border-slate-700 bg-slate-900 lg:h-full lg:max-h-none lg:rounded-none lg:rounded-l-3xl lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-5 py-3">
          <h2 id="settings-title" className="text-lg font-bold">
            {s.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={s.closeAria}
            className="h-11 w-11 rounded-full bg-slate-800 text-lg text-slate-200 hover:bg-slate-700"
          >
            ✕
          </button>
        </div>

        {/* Rendered only while open: the readings and the log change several times a second */}
        {open && (
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Section title={s.languageSection}>
              <LanguageToggle variant="row" />
            </Section>

            <Section title={s.modeSection}>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={s.modeSection}>
                {(
                  [
                    ['personal', s.personalLabel, s.personalCaption],
                    ['classroom', s.classroomLabel, s.classroomCaption],
                  ] as const
                ).map(([value, label, caption]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => mode !== value && props.onModeChange(value)}
                    // Switching mode mid-calibration would leave the personal calibration running unseen
                    disabled={isCalibrating}
                    className={choiceClass(mode === value)}
                  >
                    <div className="font-semibold">{label}</div>
                    <div className="text-xs opacity-75">{caption}</div>
                  </button>
                ))}
              </div>
            </Section>

            {mode === 'personal' && (
              <Section title={s.viewSection}>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={s.viewSection}>
                  {(
                    [
                      ['front', s.frontLabel, s.frontCaption],
                      ['side', s.sideLabel, s.sideCaption],
                    ] as const
                  ).map(([value, label, caption]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={view === value}
                      onClick={() => props.onViewChange(value)}
                      disabled={isCalibrating}
                      className={choiceClass(view === value)}
                    >
                      <div className="font-semibold">{label}</div>
                      <div className="text-xs opacity-75">{caption}</div>
                    </button>
                  ))}
                </div>
              </Section>
            )}

            <Section title={s.cameraSection}>
              <div className="space-y-2 text-sm">
                {!props.isCameraRunning ? (
                  <p className="text-slate-400">{s.cameraOffHint}</p>
                ) : (
                  props.cameraOptions.length > 1 && (
                    <CameraPicker options={props.cameraOptions} activeDeviceId={props.activeDeviceId} onSelect={props.onSelectDevice} />
                  )
                )}
                <button
                  type="button"
                  onClick={props.onSwitchFacing}
                  className="flex min-h-[48px] w-full items-center rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-slate-100 hover:bg-slate-700"
                >
                  {props.isCameraRunning
                    ? s.switchFacingLive(props.cameraFacing === 'user')
                    : s.switchFacingSaved(props.cameraFacing === 'user')}
                </button>
                <Toggle label={s.mirrorLabel} checked={props.isMirrored} onChange={props.onToggleMirror} />
              </div>
            </Section>

            <Section title={s.alertsSection}>
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-sm text-slate-300">{s.delayPrompt}</div>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={s.delayAria}>
                    {DELAY_CHOICES.map((delay) => (
                      <button
                        key={delay}
                        type="button"
                        role="radio"
                        aria-checked={props.delaySeconds === delay}
                        onClick={() => props.onDelayChange(delay)}
                        className={`${choiceClass(props.delaySeconds === delay)} text-center font-semibold`}
                      >
                        {s.secondsOption(delay)}
                      </button>
                    ))}
                  </div>
                </div>
                <Toggle label={s.beepLabel} checked={props.soundEnabled} onChange={props.onToggleSound} />
                <Toggle label={s.speechLabel} checked={props.speechEnabled} onChange={props.onToggleSpeech} />
                <AudioSettingsPanel
                  volume={props.volume}
                  soundEnabled={props.soundEnabled}
                  speechEnabled={props.speechEnabled}
                  onVolumeChange={props.onVolumeChange}
                />
              </div>
            </Section>

            <details className="group rounded-2xl border border-slate-800 bg-slate-950/40">
              <summary className="flex min-h-[48px] cursor-pointer select-none items-center justify-between px-4 text-sm font-semibold text-slate-200">
                {s.advancedSummary}
                <span className="text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true">
                  ▼
                </span>
              </summary>
              <div className="space-y-6 px-4 pb-4 pt-2">
                <SensitivitySliders thresholds={props.thresholds} onThresholdsChange={props.onThresholdsChange} />

                <div className="lg:hidden">{props.measurements}</div>

                {mode === 'personal' && view === 'front' && (
                  <RulerCalibration
                    focalCalibrated={props.focalCalibrated}
                    canMeasureIris={props.canMeasureIris}
                    onCalibrateFocal={props.onCalibrateFocal}
                  />
                )}

                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">{s.eventLogTitle}</span>
                    <button
                      type="button"
                      onClick={props.onResetStats}
                      title={s.resetStatsTitle}
                      className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-slate-200 hover:bg-slate-700"
                    >
                      {s.resetStats}
                    </button>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs">
                    {props.logs.map((log) => (
                      <div
                        key={log.id}
                        className={
                          log.type === 'alert'
                            ? 'font-semibold text-rose-400'
                            : log.type === 'success'
                              ? 'text-emerald-400'
                              : 'text-slate-400'
                        }
                      >
                        [{log.timestamp}] {log.message}
                      </div>
                    ))}
                  </div>
                </div>

                {mode === 'classroom' && <ClassroomExplainer />}
              </div>
            </details>
          </div>
        )}
      </div>
    </dialog>
  );
}

/** How classroom mode works, for the science-fair presentation. */
function ClassroomExplainer() {
  const { locale, messages } = useLocale();
  const s = messages.settings;
  return (
    <div className="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-sm text-indigo-200">
      <div className="font-semibold text-indigo-300">{s.explainerTitle}</div>
      <p>
        {s.explainerP1Pre}
        <strong>MediaPipe Pose Landmarker</strong>
        {s.explainerP1Mid}
        <strong>{locale === 'en' ? '6 students' : '6 học sinh'}</strong>
        {s.explainerP1Post}
      </p>
      <p>
        {s.explainerP2Pre}
        <strong>{s.explainerP2Bold}</strong>
        {s.explainerP2Mid}
        <em>{s.explainerP2Em}</em>
        {s.explainerP2Post}
      </p>
      <p>{s.explainerP3}</p>
      <p>
        {s.explainerP4Pre}
        <strong>{s.explainerP4Bold}</strong>
        {s.explainerP4Post}
      </p>
    </div>
  );
}
