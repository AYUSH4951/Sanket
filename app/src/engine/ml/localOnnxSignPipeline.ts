import type { SignCandidate } from '../../types';

export const N_FACE = 468;
export const N_LHAND = 21;
export const N_POSE = 33;
export const N_RHAND = 21;
export const N_TOTAL_543 = N_FACE + N_LHAND + N_POSE + N_RHAND; // 543

export const LOCAL_SIGN_CONFIG = {
  motionEmaAlpha: 0.5,
  startMotionThresh: 0.045,
  stopMotionThresh: 0.032,
  endPauseSec: 0.35,
  maxCaptureSec: 1.8,
  maxCaptureFrames: 75,
  minCaptureFrames: 4,
  minTrimmedFrames: 4,
  activeHandYMax: 0.92,
  sentenceIdleTimeoutSec: 2.0,
  demoMinVocabMass: 0.0,
  demoMinConf: 0.35,
  demoMinMargin: 0.1,
  demoHighConfOverride: 0.5,
  demoConsecutiveMinConf: 0.0,
} as const;

export const DEFAULT_DEMO_WORDS: ReadonlyArray<string> = [
  'hello',
  'thankyou',
  'please',
  'water',
  'sick',
  'mom',
  'callonphone',
  'go',
  'home',
  'where',
  'finish',
  'book',
];

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface CompactHandFeature {
  lwX: number;
  lwY: number;
  rwX: number;
  rwY: number;
  lhFlag: boolean;
  rhFlag: boolean;
  lhXY: Float32Array; // 21 * 2
  rhXY: Float32Array; // 21 * 2
}

export function extractCompactFeature(
  pose: ReadonlyArray<LandmarkPoint> | null,
  leftHand: ReadonlyArray<LandmarkPoint> | null,
  rightHand: ReadonlyArray<LandmarkPoint> | null,
): CompactHandFeature {
  let cx = 0.5;
  let cy = 0.5;
  let scale = 0.25;

  const ls = pose?.[11];
  const rs = pose?.[12];
  const lhHip = pose?.[23];
  const rhHip = pose?.[24];

  if (ls && rs && Number.isFinite(ls.x) && Number.isFinite(rs.x)) {
    cx = (ls.x + rs.x) * 0.5;
    cy = (ls.y + rs.y) * 0.5;
    scale = Math.max(Math.hypot(ls.x - rs.x, ls.y - rs.y), 0.08);
  } else if (lhHip && rhHip && Number.isFinite(lhHip.x) && Number.isFinite(rhHip.x)) {
    cx = (lhHip.x + rhHip.x) * 0.5;
    cy = (lhHip.y + rhHip.y) * 0.5;
    scale = Math.max(Math.hypot(lhHip.x - rhHip.x, lhHip.y - rhHip.y), 0.08);
  }

  const lhFlag = Boolean(leftHand && leftHand.length >= 21 && Number.isFinite(leftHand[0]?.x));
  const rhFlag = Boolean(rightHand && rightHand.length >= 21 && Number.isFinite(rightHand[0]?.x));

  const lwPt = lhFlag ? leftHand![0] : pose?.[15];
  const rwPt = rhFlag ? rightHand![0] : pose?.[16];

  const lwX = lwPt && Number.isFinite(lwPt.x) ? (lwPt.x - cx) / scale : 0;
  const lwY = lwPt && Number.isFinite(lwPt.y) ? (lwPt.y - cy) / scale : 0;
  const rwX = rwPt && Number.isFinite(rwPt.x) ? (rwPt.x - cx) / scale : 0;
  const rwY = rwPt && Number.isFinite(rwPt.y) ? (rwPt.y - cy) / scale : 0;

  const normHand = (hand: ReadonlyArray<LandmarkPoint> | null, valid: boolean): Float32Array => {
    const out = new Float32Array(42);
    if (!valid || !hand || hand.length === 0) return out;
    const w = hand[0];
    let palmScale = 0.025;
    if (hand[9] && Number.isFinite(hand[9].x)) {
      palmScale = Math.max(Math.hypot(hand[9].x - w.x, hand[9].y - w.y), 0.025);
    }
    for (let i = 0; i < N_LHAND && i < hand.length; i++) {
      out[i * 2] = (hand[i].x - w.x) / palmScale;
      out[i * 2 + 1] = (hand[i].y - w.y) / palmScale;
    }
    return out;
  };

  return {
    lwX,
    lwY,
    rwX,
    rwY,
    lhFlag,
    rhFlag,
    lhXY: normHand(leftHand, lhFlag),
    rhXY: normHand(rightHand, rhFlag),
  };
}

export function computeFrameMotion(
  prev: CompactHandFeature | null,
  cur: CompactHandFeature,
): number {
  if (!prev) return 0;
  let motion = 0;
  let activeHands = 0;

  if (prev.lhFlag && cur.lhFlag) {
    const wristMove = Math.hypot(cur.lwX - prev.lwX, cur.lwY - prev.lwY);
    let fingerSum = 0;
    for (let i = 0; i < 42; i++) {
      fingerSum += Math.abs(cur.lhXY[i] - prev.lhXY[i]);
    }
    motion += wristMove + (fingerSum / 42) * 0.4;
    activeHands += 1;
  }

  if (prev.rhFlag && cur.rhFlag) {
    const wristMove = Math.hypot(cur.rwX - prev.rwX, cur.rwY - prev.rwY);
    let fingerSum = 0;
    for (let i = 0; i < 42; i++) {
      fingerSum += Math.abs(cur.rhXY[i] - prev.rhXY[i]);
    }
    motion += wristMove + (fingerSum / 42) * 0.4;
    activeHands += 1;
  }

  return activeHands > 0 ? motion / activeHands : 0;
}

export function assemble543Frame(
  face: ReadonlyArray<LandmarkPoint> | null,
  leftHand: ReadonlyArray<LandmarkPoint> | null,
  pose: ReadonlyArray<LandmarkPoint> | null,
  rightHand: ReadonlyArray<LandmarkPoint> | null,
): Float32Array {
  const frame = new Float32Array(N_TOTAL_543 * 3);
  frame.fill(Number.NaN);

  const write = (offset: number, maxLen: number, src: ReadonlyArray<LandmarkPoint> | null) => {
    if (!src) return;
    const limit = Math.min(maxLen, src.length);
    for (let i = 0; i < limit; i++) {
      const p = src[i];
      const base = (offset + i) * 3;
      frame[base] = p.x;
      frame[base + 1] = p.y;
      frame[base + 2] = p.z;
    }
  };

  write(0, N_FACE, face);
  write(N_FACE, N_LHAND, leftHand);
  write(N_FACE + N_LHAND, N_POSE, pose);
  write(N_FACE + N_LHAND + N_POSE, N_RHAND, rightHand);
  return frame;
}

export function fillMissing543Frames(
  frames: ReadonlyArray<Float32Array>,
  validMask: ReadonlyArray<boolean>,
): Float32Array[] {
  const n = frames.length;
  if (n === 0) return [];
  let firstV = -1;
  let lastV = -1;
  for (let i = 0; i < n; i++) {
    if (validMask[i]) {
      if (firstV === -1) firstV = i;
      lastV = i;
    }
  }
  if (firstV === -1) return frames.map((f) => new Float32Array(f));

  const out = frames.map((f) => new Float32Array(f));
  for (let i = 0; i < firstV; i++) out[i] = new Float32Array(out[firstV]);
  for (let i = lastV + 1; i < n; i++) out[i] = new Float32Array(out[lastV]);

  let lastGood = out[firstV];
  for (let i = firstV + 1; i < lastV; i++) {
    if (validMask[i]) {
      lastGood = out[i];
    } else {
      out[i] = new Float32Array(lastGood);
    }
  }
  return out;
}

export function activeTrimBounds(
  features: ReadonlyArray<CompactHandFeature>,
  minFrames: number = LOCAL_SIGN_CONFIG.minTrimmedFrames,
  handYMax: number = LOCAL_SIGN_CONFIG.activeHandYMax,
): [number, number] {
  const n = features.length;
  if (n < minFrames) return [0, n];
  let first = -1;
  let last = -1;
  for (let i = 0; i < n; i++) {
    const f = features[i];
    const raised = (f.lhFlag && f.lwY < handYMax) || (f.rhFlag && f.rwY < handYMax);
    if (raised) {
      if (first === -1) first = i;
      last = i;
    }
  }
  if (first === -1) return [0, 0];
  return [first, last + 1];
}

export function softmax(logits: Float32Array | ReadonlyArray<number>): Float32Array {
  let maxVal = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Float64Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - maxVal);
    exps[i] = e;
    sum += e;
  }
  const probs = new Float32Array(logits.length);
  for (let i = 0; i < logits.length; i++) {
    probs[i] = sum > 0 ? exps[i] / sum : 0;
  }
  return probs;
}

export interface RestrictedPredictionResult {
  top3: SignCandidate[];
  vocabMass: number;
}

export function restrictAndRenormalize(
  probs250: Float32Array,
  demoWords: ReadonlyArray<string>,
  demoIndices: ReadonlyArray<number>,
  topK = 3,
): RestrictedPredictionResult {
  const demoProbs = new Float64Array(demoIndices.length);
  let vocabMass = 0;
  for (let i = 0; i < demoIndices.length; i++) {
    const p = probs250[demoIndices[i]] ?? 0;
    demoProbs[i] = p;
    vocabMass += p;
  }

  const ranked: SignCandidate[] = demoWords.map((word, i) => ({
    label: word,
    confidence: vocabMass > 1e-12 ? demoProbs[i] / vocabMass : 0,
  }));
  ranked.sort((a, b) => b.confidence - a.confidence);
  return {
    top3: ranked.slice(0, topK),
    vocabMass,
  };
}

export function evaluateDemoCommitRule(
  restrictedTop3: ReadonlyArray<SignCandidate>,
  vocabMass: number,
  prevTop1Word: string | null,
): { committed: boolean; reason: string; nextPrevTop1: string | null } {
  if (restrictedTop3.length === 0) {
    return { committed: false, reason: 'no_preds', nextPrevTop1: null };
  }
  if (LOCAL_SIGN_CONFIG.demoMinVocabMass > 0 && vocabMass < LOCAL_SIGN_CONFIG.demoMinVocabMass) {
    return { committed: false, reason: 'low_vocab_mass', nextPrevTop1: null };
  }

  const top1 = restrictedTop3[0];
  const top2Conf = restrictedTop3[1]?.confidence ?? 0;
  const margin = top1.confidence - top2Conf;

  if (top1.confidence >= LOCAL_SIGN_CONFIG.demoHighConfOverride) {
    return { committed: true, reason: 'demo_high_conf', nextPrevTop1: null };
  }
  if (
    top1.confidence >= LOCAL_SIGN_CONFIG.demoMinConf &&
    margin >= LOCAL_SIGN_CONFIG.demoMinMargin
  ) {
    return { committed: true, reason: 'demo_conf_margin', nextPrevTop1: null };
  }
  if (
    prevTop1Word !== null &&
    top1.label === prevTop1Word &&
    top1.confidence >= LOCAL_SIGN_CONFIG.demoConsecutiveMinConf
  ) {
    return { committed: true, reason: 'demo_consecutive_2x', nextPrevTop1: null };
  }
  return { committed: false, reason: 'hold_for_confirm', nextPrevTop1: top1.label };
}
