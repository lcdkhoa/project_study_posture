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
import { RulerCalibration } from '@/components/personal/PersonalTelemetryPanel.tsx';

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

const DELAY_CHOICES = [2, 3, 5] as const;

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
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm text-slate-100 hover:bg-slate-700"
    >
      <span>{label}</span>
      <span className={`font-bold ${checked ? 'text-indigo-300' : 'text-slate-500'}`}>{checked ? 'BẬT' : 'TẮT'}</span>
    </button>
  );
}

/**
 * Everything that is not needed while studying. A modal <dialog>: slides up from the
 * bottom on phones, sits on the right on laptops; closes on Escape or a tap outside.
 */
export function SettingsSheet(props: SettingsSheetProps) {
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
            ⚙️ Cài đặt
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="h-11 w-11 rounded-full bg-slate-800 text-lg text-slate-200 hover:bg-slate-700"
          >
            ✕
          </button>
        </div>

        {/* Rendered only while open: the readings and the log change several times a second */}
        {open && (
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Section title="Chế độ">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Chế độ">
                {(
                  [
                    ['personal', '👤 Cá nhân', '1 học sinh, có hiệu chuẩn riêng'],
                    ['classroom', '🏫 Lớp học', 'Tối đa 6 học sinh cùng lúc'],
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
              <Section title="Vị trí camera">
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Vị trí camera">
                  {(
                    [
                      ['front', 'Chính diện', 'Cúi sát vở, lệch vai, nghiêng đầu'],
                      ['side', 'Bên hông', 'Góc cúi cổ và gập người theo độ'],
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

            <Section title="Camera">
              <div className="space-y-2 text-sm">
                {!props.isCameraRunning ? (
                  <p className="text-slate-400">Bật camera để thấy danh sách camera.</p>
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
                    ? `🔄 Đổi sang ${props.cameraFacing === 'user' ? 'camera sau' : 'camera trước'}`
                    : `🔄 Khi bật: ${props.cameraFacing === 'user' ? 'camera trước' : 'camera sau'} (chạm để đổi)`}
                </button>
                <Toggle label="🪞 Lật gương" checked={props.isMirrored} onChange={props.onToggleMirror} />
              </div>
            </Section>

            <Section title="Cảnh báo">
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-sm text-slate-300">⏱️ Sai tư thế liên tục bao lâu mới cảnh báo</div>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Độ trễ cảnh báo">
                    {DELAY_CHOICES.map((delay) => (
                      <button
                        key={delay}
                        type="button"
                        role="radio"
                        aria-checked={props.delaySeconds === delay}
                        onClick={() => props.onDelayChange(delay)}
                        className={`${choiceClass(props.delaySeconds === delay)} text-center font-semibold`}
                      >
                        {delay} giây
                      </button>
                    ))}
                  </div>
                </div>
                <Toggle label="🔔 Beep" checked={props.soundEnabled} onChange={props.onToggleSound} />
                <Toggle label="🗣️ Giọng nói" checked={props.speechEnabled} onChange={props.onToggleSpeech} />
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
                Nâng cao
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
                    <span className="font-semibold text-slate-200">Nhật ký sự kiện</span>
                    <button
                      type="button"
                      onClick={props.onResetStats}
                      title="Xóa đồng hồ và số lần cảnh báo, bắt đầu đếm lại từ đầu"
                      className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-slate-200 hover:bg-slate-700"
                    >
                      ↺ Đặt lại thống kê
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
  return (
    <div className="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-sm text-indigo-200">
      <div className="font-semibold text-indigo-300">💡 Nguyên lý hoạt động ở Chế độ Lớp học</div>
      <p>
        • Hệ thống dùng mô hình <strong>MediaPipe Pose Landmarker</strong> quét đồng thời tới{' '}
        <strong>6 học sinh</strong> trong khung hình camera.
      </p>
      <p>
        • Khi bấm <strong>Ghi mốc cả lớp</strong>, máy ghi nhớ tư thế ngồi thẳng của <em>từng em</em>: độ cao mũi so với
        vai (chia cho bề rộng vai để không phụ thuộc em ngồi gần hay xa camera) và độ nghiêng của vai, của đầu. Sau đó mỗi
        em chỉ được so với chính mình, vì vóc người và góc nhìn của camera tới mỗi chỗ ngồi đều khác nhau.
      </p>
      <p>
        • Camera chính diện không đo được góc cúi theo độ, nên chỉ số cúi đầu là chỉ số tương đối. Ứng dụng không đo được
        độ cong (gù, vẹo) của cột sống.
      </p>
      <p>
        • Trên màn hình giáo viên, học sinh nào cúi gục hoặc lệch vai sẽ bị đóng khung đỏ kèm mã số{' '}
        <strong>(HS #1, HS #2...)</strong> để giáo viên nhắc nhở đích danh.
      </p>
    </div>
  );
}
