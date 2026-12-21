'use client';

import React, { useState } from 'react';
import type { EvaluationResult, PostureBaseline, PostureThresholds } from '@/modules/posture/types/posture.types.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';
import {
  getRulaNeckLabel,
  getThresholdSourceNote,
  THRESHOLD_SOURCES,
} from '@/modules/posture/services/posture-science.ts';
import { advisoryFromBaseline, advisoryMessage } from '@/modules/posture/services/calibration-guide.ts';
import { intlLocale } from '@/modules/i18n/index.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface PersonalTelemetryPanelProps {
  evalResult: EvaluationResult;
  baseline: PostureBaseline;
  thresholds: PostureThresholds;
  view: CameraView;
  focalCalibrated: boolean;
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
  const { locale, messages } = useLocale();
  const s = THRESHOLD_SOURCES[source];
  return (
    <span
      title={getThresholdSourceNote(source, locale)}
      className={`text-xs px-1.5 py-0.5 rounded border cursor-help ${
        s.basis === 'standard'
          ? 'border-emerald-500/40 text-emerald-300'
          : 'border-amber-500/40 text-amber-300'
      }`}
    >
      {s.basis === 'standard' ? messages.personal.sourceBacked : messages.personal.sourceEngineering}
    </span>
  );
}

function MetricBar({ title, value, fillPercent, isBad, limitText, statusText, source, note }: MetricBarProps) {
  return (
    <div className="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
      <div className="flex justify-between items-center gap-2 text-sm">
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
      <div className="flex justify-between text-xs text-slate-400">
        <span>{limitText}</span>
        <span className={isBad ? 'text-rose-400 font-bold' : 'text-slate-400'}>{statusText}</span>
      </div>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  );
}

export function PersonalTelemetryPanel({
  evalResult,
  baseline,
  thresholds,
  view,
  focalCalibrated,
}: PersonalTelemetryPanelProps) {
  const { locale, messages } = useLocale();
  const p = messages.personal;
  const t = evalResult.telemetry;
  const calibrated = baseline.calibrated && baseline.view === view;
  const advisory = advisoryFromBaseline(baseline, thresholds.maxShoulderAngle);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
          {p.heading(view === 'side')}
        </h2>
        <span
          className={`text-xs px-2 py-0.5 rounded-md border shrink-0 ${
            calibrated
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
          }`}
        >
          {calibrated
            ? baseline.calibratedAt
              ? p.calibratedWithDate(new Date(baseline.calibratedAt).toLocaleDateString(intlLocale(locale)))
              : p.calibrated
            : p.uncalibrated}
        </span>
      </div>

      {!calibrated && (
        <p className="text-sm text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-xl p-3">
          {p.uncalibratedNoticePre}
          <strong>{p.uncalibratedNoticeBold}</strong>
          {p.uncalibratedNoticeMid}
          {view === 'side' ? p.uncalibratedSideExtra : ''}
        </p>
      )}

      {advisory && view === 'front' && (
        <p className="text-sm text-sky-100 bg-sky-950/50 border border-sky-500/30 rounded-xl p-3">
          {advisoryMessage(advisory, baseline.levelChecked ?? false, locale)}
        </p>
      )}

      {view === 'side' ? (
        <>
          <MetricBar
            title={p.sideNeckTitle}
            value={t?.neckFlexionDeg !== undefined ? `${t.neckFlexionDeg.toFixed(0)}°` : '—'}
            fillPercent={((t?.neckFlexionDeg ?? 0) / 45) * 100}
            isBad={!!t?.isNeckFlexed}
            limitText={p.sideNeckLimit(thresholds.maxNeckFlexionDeg)}
            statusText={t?.rulaNeckScore ? getRulaNeckLabel(t.rulaNeckScore, locale) : ''}
            source="maxNeckFlexionDeg"
            note={p.sideNeckNote}
          />
          <MetricBar
            title={p.sideTrunkTitle}
            value={t?.trunkFlexionDeg !== undefined ? `${t.trunkFlexionDeg.toFixed(0)}°` : '—'}
            fillPercent={((t?.trunkFlexionDeg ?? 0) / 45) * 100}
            isBad={!!t?.isTrunkFlexed}
            limitText={p.sideTrunkLimit(thresholds.maxTrunkFlexionDeg)}
            statusText={t?.isTrunkFlexed ? p.sideTrunkBad : p.sideTrunkOk}
            source="maxTrunkFlexionDeg"
            note={p.sideTrunkNote}
          />
          <p className="text-xs text-slate-500">{p.sideLimitationNote}</p>
        </>
      ) : (
        <>
          <MetricBar
            title={p.frontProximityTitle}
            value={t?.proximityPct !== undefined ? `${t.proximityPct}%` : '—'}
            fillPercent={t?.proximityPct !== undefined ? (t.proximityPct - 100) * 2 : 0}
            isBad={!!t?.isTooClose}
            limitText={p.frontProximityLimit(thresholds.maxProximityRatio)}
            statusText={
              t?.isTooClose
                ? p.frontProximityBad
                : t?.eyeDistanceCm !== undefined
                  ? p.frontProximityRef(t.eyeDistanceCm)
                  : ''
            }
            source="maxProximityRatio"
            note={t?.eyeDistanceCm !== undefined && !focalCalibrated ? p.frontProximityApproxNote : undefined}
          />
          <MetricBar
            title={p.frontShoulderTitle}
            value={t?.shoulderTiltDeg !== undefined ? `${t.shoulderTiltDeg.toFixed(1)}°` : '—'}
            fillPercent={((t?.shoulderTiltDeg ?? 0) / 20) * 100}
            isBad={!!t?.isTilted}
            limitText={p.frontShoulderLimit(thresholds.maxShoulderAngle)}
            statusText={t?.isTilted ? p.frontShoulderBad : p.frontShoulderOk}
            source="maxShoulderAngle"
          />
          <MetricBar
            title={p.frontHeadTiltTitle}
            value={t?.headTiltDeg !== undefined ? `${t.headTiltDeg.toFixed(1)}°` : '—'}
            fillPercent={((t?.headTiltDeg ?? 0) / 25) * 100}
            isBad={!!t?.isHeadTilted}
            limitText={p.frontHeadTiltLimit(thresholds.maxHeadTiltDeg)}
            statusText={t?.isHeadTilted ? p.frontHeadTiltBad : p.frontHeadTiltOk}
            source="maxHeadTiltDeg"
          />
          <MetricBar
            title={p.frontHeadHeightTitle}
            value={t?.headHeightPct !== undefined ? `${t.headHeightPct}%` : '—'}
            fillPercent={t?.headHeightPct ?? 0}
            isBad={!!t?.isHeadDropped}
            limitText={p.frontHeadHeightLimit(thresholds.minHeadHeightPct)}
            statusText={t?.isHeadDropped ? p.frontHeadHeightBad : p.frontHeadHeightOk}
            source="minHeadHeightPct"
            note={p.frontHeadHeightNote}
          />
        </>
      )}
    </div>
  );
}

interface RulerCalibrationProps {
  focalCalibrated: boolean;
  canMeasureIris: boolean;
  onCalibrateFocal: (knownDistanceCm: number) => boolean;
}

/** One ruler measurement turns the iris size into real centimetres (front camera only). */
export function RulerCalibration({ focalCalibrated, canMeasureIris, onCalibrateFocal }: RulerCalibrationProps) {
  const { messages } = useLocale();
  const p = messages.personal;
  const [rulerCm, setRulerCm] = useState<string>('50');
  const [focalMessageKey, setFocalMessageKey] = useState<'invalid' | 'success' | 'noEyes' | null>(null);

  const handleFocal = () => {
    const cm = Number(rulerCm);
    if (!Number.isFinite(cm) || cm < 20 || cm > 150) {
      setFocalMessageKey('invalid');
      return;
    }
    setFocalMessageKey(onCalibrateFocal(cm) ? 'success' : 'noEyes');
  };

  const focalMessage =
    focalMessageKey === 'invalid'
      ? p.rulerInvalidRange
      : focalMessageKey === 'success'
        ? p.rulerSuccess
        : focalMessageKey === 'noEyes'
          ? p.rulerNoEyes
          : '';

  return (
    <div className="space-y-2 text-sm text-slate-400">
      <div className="font-semibold text-slate-200">
        {p.rulerTitle} {focalCalibrated ? p.rulerCalibratedSuffix : ''}
      </div>
      <p>{p.rulerDescription}</p>
      <div className="flex gap-2 items-center">
        <input
          type="number"
          inputMode="numeric"
          min={20}
          max={150}
          value={rulerCm}
          onChange={(e) => setRulerCm(e.target.value)}
          className="w-24 min-h-[44px] bg-slate-800 border border-slate-700 rounded-lg px-3 text-base text-white"
          aria-label={p.rulerAria}
        />
        <span>cm</span>
        <button
          type="button"
          onClick={handleFocal}
          disabled={!canMeasureIris}
          className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold disabled:opacity-40"
        >
          {p.rulerButton}
        </button>
      </div>
      {!canMeasureIris && <p className="text-amber-300">{p.rulerNoIris}</p>}
      {focalMessage && <p className="text-slate-300">{focalMessage}</p>}
    </div>
  );
}
