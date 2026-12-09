import type {
  SignFrameInput,
  SignModelPredictor,
  SignPrediction,
} from '../../types';

/**
 * Plug-in point for the Indian Sign Language (ISL) ML model.
 * Teammates can call `registerSignModelPredictor(fn)` once their TFLite / ONNX / MediaPipe model loads.
 */
let registeredPredictor: SignModelPredictor | null = null;

export const DEMO_ISL_SIGNS: ReadonlyArray<{
  label: string;
  confidence: number;
}> = [
  { label: 'Hello', confidence: 0.96 },
  { label: 'Thank You', confidence: 0.94 },
  { label: 'Help', confidence: 0.95 },
  { label: 'Water', confidence: 0.92 },
  { label: 'Doctor', confidence: 0.93 },
];

export function registerSignModelPredictor(
  predictor: SignModelPredictor | null,
): void {
  registeredPredictor = predictor;
}

export function isSignModelConnected(): boolean {
  return registeredPredictor !== null;
}

/**
 * Expected ML integration contract:
 * predictSign(frame): Promise<{ label: string; confidence: number }>
 *
 * Never fabricates live AI predictions: if no model is registered, only explicit
 * demo-mode selections produce a demo prediction.
 */
export async function predictSign(
  frame: SignFrameInput,
): Promise<SignPrediction> {
  if (registeredPredictor) {
    return registeredPredictor(frame);
  }

  if (frame.demoLabel) {
    const match = DEMO_ISL_SIGNS.find((item) => item.label === frame.demoLabel);
    return {
      label: frame.demoLabel,
      confidence: match ? match.confidence : 0.9,
    };
  }

  throw new Error(
    'ISL recognition model is not connected yet. Use Demo Mode samples to preview sign output.',
  );
}
