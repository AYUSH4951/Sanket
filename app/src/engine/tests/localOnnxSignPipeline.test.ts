import { describe, it, expect } from 'vitest';
import {
  DEFAULT_DEMO_WORDS,
  N_TOTAL_543,
  activeTrimBounds,
  assemble543Frame,
  computeFrameMotion,
  evaluateDemoCommitRule,
  extractCompactFeature,
  fillMissing543Frames,
  restrictAndRenormalize,
  softmax,
} from '../ml/localOnnxSignPipeline.ts';

describe('ml/localOnnxSignPipeline', () => {
  it('assembles NaN-padded 543-landmark frames and interpolates internal missing hands', () => {
    const pose = Array.from({ length: 33 }, (_, i) => ({
      x: i === 11 ? 0.6 : i === 12 ? 0.4 : 0.5,
      y: 0.45,
      z: 0,
    }));
    const hand = Array.from({ length: 21 }, () => ({ x: 0.4, y: 0.3, z: -0.02 }));
    const fValid = assemble543Frame(null, null, pose, hand);
    expect(fValid).toHaveLength(N_TOTAL_543 * 3);
    expect(Number.isNaN(fValid[0])).toBe(true); // face absent -> NaN
    expect(fValid[522 * 3]).toBeCloseTo(0.4, 5); // right hand row

    const fMissing = assemble543Frame(null, null, pose, null);
    const filled = fillMissing543Frames([fValid, fMissing, fValid], [true, false, true]);
    expect(filled[1][522 * 3]).toBeCloseTo(0.4, 5);
  });

  it('tracks wrist/hand motion and trims resting frames', () => {
    const pose = Array.from({ length: 33 }, (_, i) => ({
      x: i === 11 ? 0.6 : i === 12 ? 0.4 : 0.5,
      y: 0.5,
      z: 0,
    }));
    const mkHand = (x: number, y: number) =>
      Array.from({ length: 21 }, (_, idx) => ({
        x: x + idx * 0.002,
        y: idx === 9 ? y - 0.06 : y,
        z: 0,
      }));
    const rest = extractCompactFeature(pose, null, mkHand(0.4, 0.9)); // below waist (y > 0.92 scaled)
    const active1 = extractCompactFeature(pose, null, mkHand(0.4, 0.3));
    const active2 = extractCompactFeature(pose, null, mkHand(0.45, 0.25));

    expect(computeFrameMotion(active1, active2)).toBeGreaterThan(0.05);
    const [s, e] = activeTrimBounds([rest, active1, active2, active1, active2, rest], 4, 0.92);
    expect(e - s).toBe(4);
  });

  it('restricts softmax to the 12 demo words and commits closest match', () => {
    const logits = new Float32Array(250).fill(-5);
    logits[100] = 3.0; // pretend 'hello'
    logits[107] = 1.0; // pretend 'go'
    const probs = softmax(logits);

    const demoIndices = DEFAULT_DEMO_WORDS.map((_, idx) => 100 + idx);
    const res = restrictAndRenormalize(probs, DEFAULT_DEMO_WORDS, demoIndices, 3);
    expect(res.top3[0].label).toBe('hello');
    const sumTop = res.top3.reduce((acc, c) => acc + c.confidence, 0);
    expect(sumTop).toBeGreaterThan(0.95);

    const rule = evaluateDemoCommitRule(res.top3, res.vocabMass, null);
    expect(rule.committed).toBe(true);
    expect(rule.reason).toBe('demo_high_conf');
  });
});
