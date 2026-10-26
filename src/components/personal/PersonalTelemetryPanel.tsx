'use client';

import React, { useState } from 'react';
import type { EvaluationResult, PostureBaseline, PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';
import { RULA_NECK_LABELS, THRESHOLD_SOURCES } from '@/modules/posture/services/posture-science.ts';
import { advisoryFromBaseline, advisoryMessage } from '@/modules/posture/services/calibration-guide.ts';

interface PersonalTelemetryPanelProps {
  evalResult: EvaluationResult;
  baseline: PostureBaseline;
  thresholds: PostureThresholds;
  view: CameraView;
  focalCalibrated: boolean;
  canMeasureIris: boolean;
  onCalibrateFocal: (knownDistanceCm: number) => boolean;
}

interface MetricBarProps {
  title: string;
  value: string;
  fillPercent: number;
  isBad: boolean;
  limitText: string;
  statusText: string;
  source: keyof PostureThresholds;
  note?: string;
}

function SourceTag({ source }: { source: keyof PostureThresholds }) {
  const s = THRESHOLD_SOURCES[source];
  return (
    <span
      title={s.note}
      className={`text-[10px] px-1.5 py-0.5 rounded border cursor-help ${
        s.basis === 'standard'
          ? 'border-emerald-500/40 text-emerald-300'
          : 'border-amber-500/40 text-amber-300'
      }`}
    >
      {s.basis === 'standard' ? 'Có nguồn' : 'Ngưỡng kỹ thuật'}
    </span>
  );
}

function MetricBar({ title, value, fillPercent, isBad, limitText, statusText, source, note }: MetricBarProps) {
  return (
    <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
      <div className="flex justify-between items-center gap-2 text-xs">
        <span className="font-medium text-slate-300 flex items-center gap-1.5 flex-wrap">
          {title} <SourceTag source={source} />
        </span>
        <span className={`font-mono font-bold ${isBad ? 'text-rose-400' : 'text-emerald-400'}`}>{value}</span>
      </div>
      <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-150 ${isBad ? 'bg-rose-500' : 'bg-emerald-500'}`}
          style={{ width: `${Math.min(100, Math.max(0, fillPercent))}%` }}
        />
      </div>
      <div className="flex justify-between text-[11px] text-slate-400">
        <span>{limitText}</span>
        <span className={isBad ? 'text-rose-400 font-bold' : 'text-slate-400'}>{statusText}</span>
      </div>
      {note && <p className="text-[11px] text-slate-500">{note}</p>}
    </div>
  );
}

const DISTANCE_SOURCE_LABEL = {
  iris: 'đo theo mống mắt',
  scaled: 'ước theo cỡ vai so với lúc hiệu chuẩn',
  relative: 'chưa có số đo cm',
  none: '',
} as const;

export function PersonalTelemetryPanel({
  evalResult,
  baseline,
  thresholds,
  view,
  focalCalibrated,
  canMeasureIris,
  onCalibrateFocal,
}: PersonalTelemetryPanelProps) {
  const t = evalResult.telemetry;
  const calibrated = baseline.calibrated && baseline.view === view;
  const advisory = advisoryFromBaseline(baseline, thresholds.maxShoulderAngle);
  const [rulerCm, setRulerCm] = useState<string>('50');
  const [focalMessage, setFocalMessage] = useState<string>('');

  const handleFocal = () => {
    const cm = Number(rulerCm);
    if (!Number.isFinite(cm) || cm < 20 || cm > 150) {
      setFocalMessage('Nhập khoảng cách từ 20 đến 150 cm.');
      return;
    }
    setFocalMessage(
      onCalibrateFocal(cm)
        ? 'Đã hiệu chỉnh camera. Khoảng cách giờ tính bằng cm thật.'
        : 'Chưa thấy rõ mắt em. Nhìn thẳng camera rồi bấm lại.'
    );
  };

  return (
    <div id="panel-personal" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
          Số đo tư thế · {view === 'side' ? 'Camera bên hông' : 'Camera chính diện'}
        </h2>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-md border shrink-0 ${
            calibrated
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
          }`}
        >
          {calibrated
            ? `Đã hiệu chuẩn${baseline.calibratedAt ? ` · ${new Date(baseline.calibratedAt).toLocaleDateString('vi-VN')}` : ''}`
            : 'Chưa hiệu chuẩn'}
        </span>
      </div>

      {!calibrated && (
        <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-xl p-3">
          Mọi số đo là <strong>độ thay đổi so với tư thế ngồi thẳng của chính em</strong>. Hãy bấm Hiệu chuẩn để máy ghi
          nhớ tư thế đó.{view === 'side' ? ' Chưa hiệu chuẩn thì chưa đo được góc cúi.' : ''}
        </p>
      )}

      {advisory && view === 'front' && (
        <p className="text-xs text-sky-100 bg-sky-950/50 border border-sky-500/30 rounded-xl p-3">
          ℹ️ {advisoryMessage(advisory)}
        </p>
      )}

      {view === 'side' ? (
        <>
          <MetricBar
            title="Cúi cổ (đường tai–vai)"
            value={t?.neckFlexionDeg !== undefined ? `${t.neckFlexionDeg.toFixed(0)}°` : '—'}
            fillPercent={((t?.neckFlexionDeg ?? 0) / 45) * 100}
            isBad={!!t?.isNeckFlexed}
            limitText={`Cảnh báo khi cúi thêm > ${thresholds.maxNeckFlexionDeg}°`}
            statusText={t?.rulaNeckScore ? RULA_NECK_LABELS[t.rulaNeckScore] : ''}
            source="maxNeckFlexionDeg"
            note="Đo như góc sọ–đốt sống (CVA) trong vật lý trị liệu, tính bằng độ thay đổi so với lúc ngồi thẳng."
          />
          <MetricBar
            title="Gập thân người (đường vai–hông)"
            value={t?.trunkFlexionDeg !== undefined ? `${t.trunkFlexionDeg.toFixed(0)}°` : '—'}
            fillPercent={((t?.trunkFlexionDeg ?? 0) / 45) * 100}
            isBad={!!t?.isTrunkFlexed}
            limitText={`Cảnh báo khi gập thêm > ${thresholds.maxTrunkFlexionDeg}°`}
            statusText={t?.isTrunkFlexed ? 'Gập người!' : 'Thẳng lưng'}
            source="maxTrunkFlexionDeg"
            note="Camera thấy độ nghiêng của thân, không đo được độ cong (gù) của cột sống. Gù chỉ đo được trên phim X-quang."
          />
          <p className="text-[11px] text-slate-500">
            Từ bên hông không đo được khoảng cách mắt–màn hình và độ lệch vai. Dùng camera chính diện cho các số đo đó.
          </p>
        </>
      ) : (
        <>
          <MetricBar
            title="Khoảng cách mắt – màn hình"
            value={
              t?.eyeDistanceCm !== undefined
                ? `${t.eyeDistanceCm} cm`
                : t?.proximityPct !== undefined
                  ? `${t.proximityPct}%`
                  : '—'
            }
            fillPercent={
              t?.eyeDistanceCm !== undefined
                ? (t.eyeDistanceCm / 100) * 100
                : t?.proximityPct !== undefined
                  ? 100 - (t.proximityPct - 100) * 2
                  : 0
            }
            isBad={!!t?.isTooClose}
            limitText={
              t?.eyeDistanceCm !== undefined || t?.distanceSource === 'none'
                ? `Tối thiểu ${thresholds.minEyeDistanceCm} cm`
                : `Ngưỡng: > ${thresholds.maxProximityRatio}% cỡ vai lúc hiệu chuẩn`
            }
            statusText={t?.isTooClose ? 'Quá gần!' : t ? DISTANCE_SOURCE_LABEL[t.distanceSource] : ''}
            source={t?.eyeDistanceCm !== undefined || t?.distanceSource === 'none' ? 'minEyeDistanceCm' : 'maxProximityRatio'}
            note={
              focalCalibrated
                ? undefined
                : 'Số cm đang dùng góc nhìn camera giả định 60°, sai số có thể lớn. Hiệu chỉnh bằng thước ở bên dưới để chính xác hơn.'
            }
          />
          <MetricBar
            title="Lệch vai"
            value={t?.shoulderTiltDeg !== undefined ? `${t.shoulderTiltDeg.toFixed(1)}°` : '—'}
            fillPercent={((t?.shoulderTiltDeg ?? 0) / 20) * 100}
            isBad={!!t?.isTilted}
            limitText={`Ngưỡng: ${thresholds.maxShoulderAngle}°`}
            statusText={t?.isTilted ? 'Lệch vai!' : 'Cân đối'}
            source="maxShoulderAngle"
          />
          <MetricBar
            title="Nghiêng đầu sang bên"
            value={t?.headTiltDeg !== undefined ? `${t.headTiltDeg.toFixed(1)}°` : '—'}
            fillPercent={((t?.headTiltDeg ?? 0) / 25) * 100}
            isBad={!!t?.isHeadTilted}
            limitText={`Ngưỡng: ${thresholds.maxHeadTiltDeg}°`}
            statusText={t?.isHeadTilted ? 'Nghiêng đầu!' : 'Thẳng đầu'}
            source="maxHeadTiltDeg"
          />
          <MetricBar
            title="Độ cao đầu so với vai"
            value={t?.headHeightPct !== undefined ? `${t.headHeightPct}%` : '—'}
            fillPercent={t?.headHeightPct ?? 0}
            isBad={!!t?.isHeadDropped}
            limitText={`Ngưỡng: < ${thresholds.minHeadHeightPct}% lúc ngồi thẳng`}
            statusText={t?.isHeadDropped ? 'Đang cúi đầu!' : 'Ngẩng đầu'}
            source="minHeadHeightPct"
            note="Chỉ số tương đối, chưa đổi được sang độ cúi. Muốn đo cúi cổ theo độ, đặt camera bên hông."
          />

          <details className="text-xs text-slate-400">
            <summary className="cursor-pointer hover:text-white select-none">
              📏 Hiệu chỉnh khoảng cách bằng thước {focalCalibrated ? '(đã hiệu chỉnh)' : ''}
            </summary>
            <div className="mt-2 space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <p>
                Dùng thước đo khoảng cách từ mắt em đến camera, nhập vào ô bên dưới rồi bấm nút trong lúc nhìn thẳng
                camera. Máy tính tiêu cự của camera từ cỡ mống mắt (khoảng 11,7 mm ở hầu hết mọi người).
              </p>
              <div className="flex gap-2 items-center">
                <input
                  type="number"
                  min={20}
                  max={150}
                  value={rulerCm}
                  onChange={(e) => setRulerCm(e.target.value)}
                  className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-white"
                  aria-label="Khoảng cách đo bằng thước (cm)"
                />
                <span>cm</span>
                <button
                  type="button"
                  onClick={handleFocal}
                  disabled={!canMeasureIris}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold disabled:opacity-40"
                >
                  Hiệu chỉnh
                </button>
              </div>
              {!canMeasureIris && <p className="text-amber-300">Mô hình đo mống mắt chưa sẵn sàng.</p>}
              {focalMessage && <p className="text-slate-300">{focalMessage}</p>}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
