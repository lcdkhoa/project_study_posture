import { sortStudentsLeftToRight } from '../../vision/services/pose-analyzer.ts';
import { distanceCmFromScale } from '../../vision/services/iris-distance.ts';
import type { DetectedPose, AnnotatedPose, CameraView, PoseMetrics } from '../../vision/types/vision.types.ts';
import type {
  PostureBaseline,
  PostureThresholds,
  PostureTelemetry,
  EvaluationResult,
  ViolationKind,
  AlertEvent,
} from '../types/posture.types.ts';
import { exceedsAbove, exceedsBelow, HYSTERESIS, rulaNeckScore } from './posture-science.ts';

export const EMPTY_EVALUATION: EvaluationResult = {
  annotatedPoses: [],
  hasViolation: false,
  isConfirmedViolation: false,
  violationDuration: 0,
  reasons: [],
  violatingStudents: [],
  violationKinds: [],
  newAlerts: [],
};

/**
 * True only on the frame where the violation timer crosses the delay threshold,
 * so each continuous violation episode counts as exactly one alert.
 */
export function isAlertRisingEdge(previousDuration: number, newDuration: number, delaySeconds: number): boolean {
  return newDuration >= delaySeconds && previousDuration < delaySeconds;
}

/**
 * Picks the closest (largest) person in frame. From the side, only people whose
 * ear-shoulder-hip chain is visible can be measured.
 */
export function pickPrimaryPose(poseList: DetectedPose[], view: CameraView = 'front'): DetectedPose | undefined {
  if (view === 'side') {
    return poseList
      .filter((p) => p.metrics.side)
      .sort((a, b) => (b.metrics.side?.bodyHeight ?? 0) - (a.metrics.side?.bodyHeight ?? 0))[0];
  }
  // A front measurement needs both shoulders: a half-seen body would give a wrong width
  return poseList
    .filter((p) => p.metrics.hasBothShoulders)
    .sort((a, b) => b.metrics.shoulderWidth - a.metrics.shoulderWidth)[0];
}

export function isBaselineUsable(baseline: PostureBaseline, view: CameraView): boolean {
  return baseline.calibrated && baseline.view === view;
}

export interface PersonalEvaluationContext {
  view: CameraView;
  baseline: PostureBaseline;
  thresholds: PostureThresholds;
  delaySeconds: number;
  eyeDistanceCm?: number;          // Live iris measurement (front view), if a face was found
  previous?: PostureTelemetry;     // Last frame's flags, for hysteresis
}

/**
 * Front view: lateral asymmetry, head drop (relative) and how close the face is
 * compared with the calibrated posture ("leaning in to the book").
 */
export function measureFront(
  m: PoseMetrics,
  baseline: PostureBaseline,
  thresholds: PostureThresholds,
  eyeDistanceCm: number | undefined,
  prev: PostureTelemetry | undefined
): PostureTelemetry {
  const calibrated = isBaselineUsable(baseline, 'front');
  const shoulderTiltDeg = Math.abs((m.shoulderTiltSignedDeg ?? m.shoulderAngleDeg) - (calibrated ? baseline.tiltOffsetDeg ?? 0 : 0));
  const headTiltDeg =
    m.headTiltSignedDeg === undefined
      ? undefined
      : Math.abs(m.headTiltSignedDeg - (calibrated ? baseline.headTiltOffsetDeg ?? 0 : 0));
  const headHeightPct = calibrated ? Math.round((m.neckVerticalRatio / baseline.neckVerticalRatio) * 100) : undefined;

  // Face size vs calibration: the iris ratio when both distances are known, else shoulder width.
  // The camera sees the head-to-phone distance, not the head-to-book one, so only the change counts.
  let proximityPct: number | undefined;
  if (calibrated) {
    proximityPct =
      eyeDistanceCm !== undefined && baseline.eyeDistanceCm !== undefined
        ? Math.round((baseline.eyeDistanceCm / eyeDistanceCm) * 100)
        : Math.round((m.shoulderWidth / baseline.shoulderWidth) * 100);
  }

  // Distance in cm, shown for reference only: live iris first, then the calibrated distance scaled by apparent size
  let distanceCm: number | undefined;
  let distanceSource: PostureTelemetry['distanceSource'] = 'none';
  if (eyeDistanceCm !== undefined) {
    distanceCm = eyeDistanceCm;
    distanceSource = 'iris';
  } else if (calibrated && baseline.eyeDistanceCm !== undefined) {
    distanceCm = distanceCmFromScale(baseline.eyeDistanceCm, baseline.shoulderWidth, m.shoulderWidth);
    distanceSource = 'scaled';
  } else if (proximityPct !== undefined) {
    distanceSource = 'relative';
  }

  const isTooClose =
    proximityPct !== undefined &&
    exceedsAbove(proximityPct, thresholds.maxProximityRatio, !!prev?.isTooClose, HYSTERESIS.pct);

  return {
    view: 'front',
    shoulderTiltDeg,
    headTiltDeg,
    headHeightPct,
    eyeDistanceCm: distanceCm !== undefined ? Math.round(distanceCm) : undefined,
    proximityPct,
    distanceSource,
    isTilted: exceedsAbove(shoulderTiltDeg, thresholds.maxShoulderAngle, !!prev?.isTilted, HYSTERESIS.angleDeg),
    isHeadTilted:
      headTiltDeg !== undefined &&
      exceedsAbove(headTiltDeg, thresholds.maxHeadTiltDeg, !!prev?.isHeadTilted, HYSTERESIS.angleDeg),
    isHeadDropped:
      headHeightPct !== undefined &&
      exceedsBelow(headHeightPct, thresholds.minHeadHeightPct, !!prev?.isHeadDropped, HYSTERESIS.pct),
    isNeckFlexed: false,
    isTrunkFlexed: false,
    isTooClose,
  };
}

/**
 * Side view: neck and trunk flexion in degrees relative to the calibrated upright posture
 * (the CVA idea from physiotherapy, scored with the RULA neck bands).
 */
export function measureSide(
  m: PoseMetrics,
  baseline: PostureBaseline,
  thresholds: PostureThresholds,
  prev: PostureTelemetry | undefined
): PostureTelemetry {
  const empty: PostureTelemetry = {
    view: 'side',
    distanceSource: 'none',
    isTilted: false,
    isHeadTilted: false,
    isHeadDropped: false,
    isNeckFlexed: false,
    isTrunkFlexed: false,
    isTooClose: false,
  };
  if (!m.side || !isBaselineUsable(baseline, 'side') || baseline.neckAngleDeg === undefined) return empty;

  const neckFlexionDeg = m.side.neckAngleDeg - baseline.neckAngleDeg;
  const trunkFlexionDeg = m.side.trunkAngleDeg - (baseline.trunkAngleDeg ?? 0);

  return {
    ...empty,
    neckFlexionDeg,
    trunkFlexionDeg,
    rulaNeckScore: rulaNeckScore(neckFlexionDeg),
    isNeckFlexed: exceedsAbove(neckFlexionDeg, thresholds.maxNeckFlexionDeg, !!prev?.isNeckFlexed, HYSTERESIS.angleDeg),
    isTrunkFlexed: exceedsAbove(trunkFlexionDeg, thresholds.maxTrunkFlexionDeg, !!prev?.isTrunkFlexed, HYSTERESIS.angleDeg),
  };
}

export function describeViolations(t: PostureTelemetry): { reasons: string[]; kinds: ViolationKind[] } {
  const reasons: string[] = [];
  const kinds = new Set<ViolationKind>();
  // Front personal view: a dropped head or a close face both mean "leaning in to the book"
  if (t.isTooClose || t.isHeadDropped) {
    reasons.push('Cúi sát vở');
    kinds.add('close');
  }
  if (t.isTilted) {
    reasons.push('Lệch vai');
    kinds.add('tilt');
  }
  if (t.isHeadTilted) {
    reasons.push('Nghiêng đầu');
    kinds.add('tilt');
  }
  if (t.isNeckFlexed) {
    reasons.push(`Cúi cổ ${Math.round(t.neckFlexionDeg ?? 0)}°`);
    kinds.add('slouch');
  }
  if (t.isTrunkFlexed) {
    reasons.push(`Gập người ${Math.round(t.trunkFlexionDeg ?? 0)}°`);
    kinds.add('slouch');
  }
  return { reasons, kinds: [...kinds] };
}

/**
 * Pure function to evaluate single-student personal posture.
 */
export function evaluatePersonalPosture(
  poseList: DetectedPose[],
  dt: number,
  currentBadDuration: number,
  ctx: PersonalEvaluationContext
): EvaluationResult {
  const { view, baseline, thresholds, delaySeconds } = ctx;
  const primary = pickPrimaryPose(poseList, view);
  if (!primary) {
    return {
      ...EMPTY_EVALUATION,
      reasons: [
        view === 'side'
          ? 'Không thấy rõ tai, vai và hông của học sinh từ bên hông'
          : 'Không thấy rõ học sinh trong khung hình',
      ],
    };
  }

  const telemetry =
    view === 'side'
      ? measureSide(primary.metrics, baseline, thresholds, ctx.previous)
      : measureFront(primary.metrics, baseline, thresholds, ctx.eyeDistanceCm, ctx.previous);
  const { reasons, kinds } = describeViolations(telemetry);
  const hasViolation = kinds.length > 0;

  const newDuration = hasViolation ? currentBadDuration + dt : 0;
  const isConfirmedViolation = hasViolation && newDuration >= delaySeconds;
  const newAlerts: AlertEvent[] = isAlertRisingEdge(currentBadDuration, newDuration, delaySeconds)
    ? [{ kinds }]
    : [];

  const calibrated = isBaselineUsable(baseline, view);
  const annotated: AnnotatedPose = {
    ...primary,
    isViolating: isConfirmedViolation,
    isWarning: hasViolation && !isConfirmedViolation,
    label: isConfirmedViolation ? 'SAI TƯ THẾ!' : hasViolation ? 'Đang lệch' : calibrated ? 'Chuẩn' : 'Chưa hiệu chuẩn',
    reasons,
  };

  return {
    annotatedPoses: [annotated],
    hasViolation,
    isConfirmedViolation,
    violationDuration: newDuration,
    reasons,
    violatingStudents: isConfirmedViolation ? ['Bạn'] : [],
    violationKinds: kinds,
    newAlerts,
    telemetry,
  };
}

// ---------------------------------------------------------------------------
// Classroom mode: each student is compared with their own posture at the start
// of the lesson ("record the class baseline"), never with a fixed body ratio.
// ---------------------------------------------------------------------------

export interface StudentBaseline {
  neckVerticalRatio: number;
  tiltOffsetDeg: number;
  headTiltOffsetDeg?: number;
}

interface StudentSample {
  neckVerticalRatio: number;
  tiltSignedDeg: number;
  headTiltSignedDeg?: number;
}

export interface ClassroomTrack {
  id: string;
  centerX: number;
  shoulderWidth: number;
  missingFor: number;
  timer: number;
  baseline?: StudentBaseline;
  samples: StudentSample[];
  flags: { tilt: boolean; headTilt: boolean; drop: boolean };
}

export interface ClassroomState {
  tracks: ClassroomTrack[];
  nextNumber: number;
  calibration?: { elapsed: number; duration: number };
}

export const CLASSROOM_TRACK_TIMEOUT_SECONDS = 2;
export const CLASSROOM_CALIBRATION_SECONDS = 3;
const MIN_BASELINE_SAMPLES = 6;

export function createClassroomState(): ClassroomState {
  return { tracks: [], nextNumber: 1 };
}

/** Starts recording every student's upright posture; numbering restarts left to right. */
export function startClassroomCalibration(state: ClassroomState, duration: number = CLASSROOM_CALIBRATION_SECONDS): void {
  state.tracks = [];
  state.nextNumber = 1;
  state.calibration = { elapsed: 0, duration };
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function baselineFromSamples(samples: StudentSample[]): StudentBaseline | undefined {
  if (samples.length < MIN_BASELINE_SAMPLES) return undefined;
  const head = samples.map((s) => s.headTiltSignedDeg).filter((v): v is number => v !== undefined);
  return {
    neckVerticalRatio: median(samples.map((s) => s.neckVerticalRatio)),
    tiltOffsetDeg: median(samples.map((s) => s.tiltSignedDeg)),
    headTiltOffsetDeg: head.length >= MIN_BASELINE_SAMPLES ? median(head) : undefined,
  };
}

/**
 * Matches this frame's students to existing tracks by horizontal position
 * (students stay in their seats), creating tracks for new students.
 */
export function matchTracks(state: ClassroomState, sorted: DetectedPose[], dt: number): (ClassroomTrack | undefined)[] {
  const used = new Set<ClassroomTrack>();
  const matched = sorted.map((pose) => {
    const m = pose.metrics;
    let best: ClassroomTrack | undefined;
    let bestDist = Infinity;
    for (const track of state.tracks) {
      if (used.has(track)) continue;
      const d = Math.abs(track.centerX - m.centerX);
      if (d < bestDist && d < 0.6 * Math.max(track.shoulderWidth, m.shoulderWidth)) {
        best = track;
        bestDist = d;
      }
    }
    if (best) used.add(best);
    return best;
  });

  for (const track of state.tracks) {
    if (!used.has(track)) track.missingFor += dt;
  }
  state.tracks = state.tracks.filter((t) => used.has(t) || t.missingFor <= CLASSROOM_TRACK_TIMEOUT_SECONDS);

  return matched.map((track, i) => {
    const m = sorted[i].metrics;
    if (!track) {
      track = {
        id: `HS #${state.nextNumber++}`,
        centerX: m.centerX,
        shoulderWidth: m.shoulderWidth,
        missingFor: 0,
        timer: 0,
        samples: [],
        flags: { tilt: false, headTilt: false, drop: false },
      };
      state.tracks.push(track);
    }
    track.centerX = m.centerX;
    track.shoulderWidth = m.shoulderWidth;
    track.missingFor = 0;
    return track;
  });
}

export interface ClassroomEvaluation extends EvaluationResult {
  calibratedStudents?: number; // Set on the frame the class baseline finishes
}

/**
 * Pure function to evaluate multiple students in Classroom Mode.
 * Mutates `state`: student tracks, timers and the class baseline recording.
 */
export function evaluateClassroomPosture(
  poseList: DetectedPose[],
  dt: number,
  state: ClassroomState,
  thresholds: PostureThresholds,
  delaySeconds: number,
  isMirrored: boolean
): ClassroomEvaluation {
  // Only students with both shoulders in view can be measured
  poseList = poseList.filter((p) => p.metrics.hasBothShoulders);
  const sorted = sortStudentsLeftToRight(poseList, isMirrored);
  const tracks = matchTracks(state, sorted, dt);

  // Recording the class baseline: collect samples, no alerts
  if (state.calibration) {
    state.calibration.elapsed += dt;
    sorted.forEach((pose, i) => {
      const m = pose.metrics;
      tracks[i]!.samples.push({
        neckVerticalRatio: m.neckVerticalRatio,
        tiltSignedDeg: m.shoulderTiltSignedDeg ?? 0,
        headTiltSignedDeg: m.headTiltSignedDeg,
      });
    });

    let calibratedStudents: number | undefined;
    if (state.calibration.elapsed >= state.calibration.duration) {
      calibratedStudents = 0;
      for (const track of state.tracks) {
        track.baseline = baselineFromSamples(track.samples);
        track.samples = [];
        track.timer = 0;
        if (track.baseline) calibratedStudents++;
      }
      state.calibration = undefined;
    }

    return {
      ...EMPTY_EVALUATION,
      annotatedPoses: sorted.map((pose, i) => ({
        ...pose,
        isViolating: false,
        label: `${tracks[i]!.id}: đang ghi mốc`,
        studentId: tracks[i]!.id,
      })),
      calibratedStudents,
    };
  }

  if (poseList.length === 0) {
    return { ...EMPTY_EVALUATION, reasons: ['Không phát hiện học sinh trong khung hình'] };
  }

  let hasAnyViolation = false;
  let isAnyConfirmed = false;
  const violatingStudentNames: string[] = [];
  const annotatedPoses: AnnotatedPose[] = [];
  const presentKinds = new Set<ViolationKind>();
  const newAlerts: AlertEvent[] = [];

  sorted.forEach((student, idx) => {
    const track = tracks[idx]!;
    const studentId = track.id;
    const m = student.metrics;
    const b = track.baseline;

    const shoulderTiltDeg = Math.abs((m.shoulderTiltSignedDeg ?? m.shoulderAngleDeg) - (b?.tiltOffsetDeg ?? 0));
    const headTiltDeg =
      m.headTiltSignedDeg === undefined ? undefined : Math.abs(m.headTiltSignedDeg - (b?.headTiltOffsetDeg ?? 0));
    const headHeightPct = b ? Math.round((m.neckVerticalRatio / b.neckVerticalRatio) * 100) : undefined;

    track.flags = {
      tilt: exceedsAbove(shoulderTiltDeg, thresholds.maxShoulderAngle, track.flags.tilt, HYSTERESIS.angleDeg),
      headTilt:
        headTiltDeg !== undefined &&
        exceedsAbove(headTiltDeg, thresholds.maxHeadTiltDeg, track.flags.headTilt, HYSTERESIS.angleDeg),
      drop:
        headHeightPct !== undefined &&
        exceedsBelow(headHeightPct, thresholds.minHeadHeightPct, track.flags.drop, HYSTERESIS.pct),
    };

    const issueReasons: string[] = [];
    const kinds: ViolationKind[] = [];
    if (track.flags.drop) {
      issueReasons.push('Cúi đầu');
      kinds.push('slouch');
    }
    if (track.flags.tilt || track.flags.headTilt) {
      issueReasons.push(track.flags.tilt ? 'Lệch vai' : 'Nghiêng đầu');
      kinds.push('tilt');
    }
    kinds.forEach((k) => presentKinds.add(k));
    const hasIssue = kinds.length > 0;

    const currentDuration = track.timer;
    const newDuration = hasIssue ? currentDuration + dt : 0;
    track.timer = newDuration;
    const isConfirmed = hasIssue && newDuration >= delaySeconds;

    if (hasIssue) hasAnyViolation = true;
    if (isConfirmed) {
      isAnyConfirmed = true;
      violatingStudentNames.push(`${studentId} (${issueReasons.join(', ')})`);
    }
    if (isAlertRisingEdge(currentDuration, newDuration, delaySeconds)) {
      newAlerts.push({ studentId, kinds });
    }

    const suffix = b ? '' : ' (chưa ghi mốc)';
    annotatedPoses.push({
      ...student,
      isViolating: isConfirmed,
      isWarning: hasIssue && !isConfirmed,
      label: isConfirmed
        ? `${studentId}: ${issueReasons.join(', ')}`
        : hasIssue
          ? `${studentId}: Lệch (${newDuration.toFixed(1)}s)`
          : `${studentId}: OK${suffix}`,
      studentId,
      reasons: issueReasons,
      readings: { hasBaseline: !!b, shoulderTiltDeg, headTiltDeg, headHeightPct },
    });
  });

  return {
    annotatedPoses,
    hasViolation: hasAnyViolation,
    isConfirmedViolation: isAnyConfirmed,
    violationDuration: Math.max(0, ...state.tracks.map((t) => t.timer)),
    reasons: violatingStudentNames,
    violatingStudents: violatingStudentNames,
    violationKinds: [...presentKinds],
    newAlerts,
  };
}
