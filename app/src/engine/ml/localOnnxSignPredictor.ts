import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import * as ort from 'onnxruntime-web/wasm';
import { DEMO_ISL_SIGNS } from '../../services/signRecognition/signRecognitionService.ts';
import type { SignFrameInput, SignModelPredictor, SignPrediction } from '../../types';
import { buildAslSentence } from './aslSentenceBuilder.ts';
import {
  type CompactHandFeature,
  DEFAULT_DEMO_WORDS,
  LOCAL_SIGN_CONFIG,
  type LandmarkPoint,
  N_TOTAL_543,
  activeTrimBounds,
  assemble543Frame,
  computeFrameMotion,
  evaluateDemoCommitRule,
  extractCompactFeature,
  fillMissing543Frames,
  restrictAndRenormalize,
  softmax,
} from './localOnnxSignPipeline.ts';

const MP_WASM_DIR = '/mediapipe/wasm';
const FACE_MODEL_URL = '/models/mediapipe/face_landmarker.task';
const HAND_MODEL_URL = '/models/mediapipe/hand_landmarker.task';
const POSE_MODEL_URL = '/models/mediapipe/pose_landmarker_lite.task';
const ASL_ONNX_URL = '/models/asl_onnx/asl-signs.onnx';
const LABELS_URL = '/models/asl_onnx/sign_to_prediction_index_map.json';
const DEMO_VOCAB_URL = '/models/asl_onnx/demo_vocab.json';
const GLOSS_MAP_URL = '/models/asl_onnx/gloss_map.json';

interface RuntimeAssets {
  face: FaceLandmarker;
  hand: HandLandmarker;
  pose: PoseLandmarker;
  session: ort.InferenceSession;
  inputName: string;
  outputName: string;
  demoWords: string[];
  demoIndices: number[];
  glossMap: Record<string, string>;
}

async function createWithGpuFallback<T>(
  factory: (delegate: 'GPU' | 'CPU') => Promise<T>,
): Promise<T> {
  try {
    return await factory('GPU');
  } catch {
    return await factory('CPU');
  }
}

function extractHandsFromResult(
  res: ReturnType<HandLandmarker['detectForVideo']> | null,
): { left: LandmarkPoint[] | null; right: LandmarkPoint[] | null } {
  if (!res || !res.landmarks || res.landmarks.length === 0) {
    return { left: null, right: null };
  }
  let left: LandmarkPoint[] | null = null;
  let right: LandmarkPoint[] | null = null;
  let leftScore = -1;
  let rightScore = -1;

  for (let i = 0; i < res.landmarks.length; i++) {
    const lm = res.landmarks[i];
    const cat = res.handedness?.[i]?.[0];
    if (!lm || !cat) continue;
    const score = cat.score ?? 1;
    if (cat.categoryName === 'Left' && score > leftScore) {
      leftScore = score;
      left = lm;
    } else if (cat.categoryName === 'Right' && score > rightScore) {
      rightScore = score;
      right = lm;
    }
  }
  return { left, right };
}

export interface LocalSignController {
  predict: SignModelPredictor;
  undo: () => void;
  reset: () => void;
  getDemoWords: () => string[];
  warmup: () => Promise<void>;
}

export function createLocalOnnxSignController(): LocalSignController {
  let assetsPromise: Promise<RuntimeAssets> | null = null;
  let loadedAssets: RuntimeAssets | null = null;

  let captureFeats: CompactHandFeature[] = [];
  let capture543: Float32Array[] = [];
  let captureValidHands: boolean[] = [];
  let words: string[] = [];
  let capturing = false;
  let prevFeat: CompactHandFeature | null = null;
  let prevAnyHand = false;
  let prev543: Float32Array | null = null;
  let lastValidFeat: CompactHandFeature | null = null;
  let lastValid543: Float32Array | null = null;
  let smoothMotion = 0;
  let captureStartSec = 0;
  let lastActiveSec = 0;
  let lastCommitSec = 0;
  let prevTop1Word: string | null = null;
  let t0Ms: number | null = null;
  let lastFrameSec = 0;
  let lastTsMs = 0;
  let lastPrediction: SignPrediction | null = null;

  async function loadAllAssets(): Promise<RuntimeAssets> {
    ort.env.wasm.wasmPaths = '/ort/';
    ort.env.wasm.numThreads = 1;

    const [
      fileset,
      onnxBuf,
      labelMap,
      demoCfg,
      glossMap,
    ] = await Promise.all([
      FilesetResolver.forVisionTasks(MP_WASM_DIR),
      fetch(ASL_ONNX_URL).then((r) => {
        if (!r.ok) throw new Error(`Failed to load ASL model (${r.status})`);
        return r.arrayBuffer();
      }),
      fetch(LABELS_URL).then((r) => r.json() as Promise<Record<string, number>>),
      fetch(DEMO_VOCAB_URL)
        .then((r) => (r.ok ? (r.json() as Promise<{ active?: string[]; backup?: string[]; enable_backup?: boolean }>) : null))
        .catch(() => null),
      fetch(GLOSS_MAP_URL)
        .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
        .catch(() => ({})),
    ]);

    const [face, hand, pose, session] = await Promise.all([
      createWithGpuFallback((delegate) =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.4,
          minFacePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        }),
      ),
      createWithGpuFallback((delegate) =>
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.3,
          minHandPresenceConfidence: 0.3,
          minTrackingConfidence: 0.3,
        }),
      ),
      createWithGpuFallback((delegate) =>
        PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.3,
          minTrackingConfidence: 0.3,
          outputSegmentationMasks: false,
        }),
      ),
      ort.InferenceSession.create(new Uint8Array(onnxBuf), {
        executionProviders: ['wasm'],
      }),
    ]);

    const rawActive =
      Array.isArray(demoCfg?.active) && demoCfg.active.length > 0
        ? demoCfg.active
        : [...DEFAULT_DEMO_WORDS];
    const combined =
      demoCfg?.enable_backup && Array.isArray(demoCfg.backup)
        ? [...rawActive, ...demoCfg.backup]
        : rawActive;
    const demoWords = Array.from(
      new Set(combined.filter((w) => typeof labelMap[w] === 'number')),
    );
    const demoIndices = demoWords.map((w) => labelMap[w]);

    const inputName = session.inputNames[0];
    const outputName = session.outputNames[0];
    if (!inputName || !outputName) {
      throw new Error('ONNX session missing input/output tensor names.');
    }

    const loaded: RuntimeAssets = {
      face,
      hand,
      pose,
      session,
      inputName,
      outputName,
      demoWords,
      demoIndices,
      glossMap,
    };
    loadedAssets = loaded;
    return loaded;
  }

  function ensureAssets(): Promise<RuntimeAssets> {
    if (!assetsPromise) {
      assetsPromise = loadAllAssets().catch((err) => {
        assetsPromise = null;
        throw err;
      });
    }
    return assetsPromise;
  }

  function reset(): void {
    captureFeats = [];
    capture543 = [];
    captureValidHands = [];
    words = [];
    capturing = false;
    prevFeat = null;
    prevAnyHand = false;
    prev543 = null;
    lastValidFeat = null;
    lastValid543 = null;
    smoothMotion = 0;
    lastCommitSec = 0;
    prevTop1Word = null;
    lastPrediction = null;
  }

  function undo(): void {
    if (words.length > 0) {
      words.pop();
    }
    prevTop1Word = null;
    const sentence =
      words.length > 0 && loadedAssets
        ? buildAslSentence(words, loadedAssets.glossMap)
        : '';
    lastPrediction =
      words.length > 0
        ? {
            label: sentence,
            confidence: 0.9,
            glosses: [...words],
          }
        : null;
  }

  const predict: SignModelPredictor = async (frame: SignFrameInput): Promise<SignPrediction> => {
    if (frame.demoLabel) {
      const match = DEMO_ISL_SIGNS.find((item) => item.label === frame.demoLabel);
      return {
        label: frame.demoLabel,
        confidence: match ? match.confidence : 0.9,
      };
    }

    if (!loadedAssets) {
      await ensureAssets();
    }
    const assets = loadedAssets!;

    if (!frame.imageData) {
      return lastPrediction ?? { label: 'Show a sign...', confidence: 0 };
    }

    if (t0Ms === null) {
      t0Ms = frame.timestamp;
    }
    const frameSec = Math.max(
      lastFrameSec + 0.001,
      (frame.timestamp - t0Ms) / 1000,
    );
    lastFrameSec = frameSec;
    const tsMs = Math.max(lastTsMs + 1, Math.round(frameSec * 1000));
    lastTsMs = tsMs;

    const faceRes = assets.face.detectForVideo(frame.imageData, tsMs);
    const handRes = assets.hand.detectForVideo(frame.imageData, tsMs);
    const poseRes = assets.pose.detectForVideo(frame.imageData, tsMs);

    const faceLm = faceRes.faceLandmarks?.[0] ?? null;
    const poseLm = poseRes.landmarks?.[0] ?? null;
    const { left: leftLm, right: rightLm } = extractHandsFromResult(handRes);

    const hasPose = Boolean(poseLm && poseLm.length > 0);
    const hasLh = Boolean(leftLm && leftLm.length > 0);
    const hasRh = Boolean(rightLm && rightLm.length > 0);
    const anyHand = hasLh || hasRh;
    const detection = { lh: hasLh, rh: hasRh, pose: hasPose };

    const frame543 = assemble543Frame(faceLm, leftLm, poseLm, rightLm);
    const feat = extractCompactFeature(poseLm, leftLm, rightLm);
    const rawMotion = computeFrameMotion(prevFeat, feat);
    smoothMotion =
      LOCAL_SIGN_CONFIG.motionEmaAlpha * rawMotion +
      (1 - LOCAL_SIGN_CONFIG.motionEmaAlpha) * smoothMotion;

    const priorFeat = prevFeat;
    const priorAnyHand = prevAnyHand;
    const prior543 = prev543;
    prevFeat = feat;
    prevAnyHand = anyHand;
    prev543 = frame543;

    if (anyHand) {
      lastValidFeat = feat;
      lastValid543 = frame543;
    }

    if (!capturing) {
      if (anyHand && smoothMotion >= LOCAL_SIGN_CONFIG.startMotionThresh) {
        capturing = true;
        if (priorAnyHand && priorFeat && prior543) {
          captureFeats = [priorFeat, feat];
          capture543 = [prior543, frame543];
          captureValidHands = [true, true];
        } else {
          captureFeats = [feat];
          capture543 = [frame543];
          captureValidHands = [true];
        }
        captureStartSec = frameSec;
        lastActiveSec = frameSec;
        return { label: 'Signing...', confidence: 0, detection };
      }

      if (
        words.length > 0 &&
        frameSec - lastCommitSec >= LOCAL_SIGN_CONFIG.sentenceIdleTimeoutSec
      ) {
        const finalizedGlosses = [...words];
        const completedSentence = buildAslSentence(finalizedGlosses, assets.glossMap);
        words = [];
        prevTop1Word = null;
        const finalPred: SignPrediction = {
          label: completedSentence,
          confidence: 0.9,
          isFinal: true,
          glosses: finalizedGlosses,
          detection,
        };
        lastPrediction = finalPred;
        return finalPred;
      }

      return {
        label: 'Show a sign...',
        confidence: 0,
        glosses: [...words],
        detection,
      };
    }

    // Active capture
    if (anyHand) {
      captureFeats.push(feat);
      capture543.push(frame543);
      captureValidHands.push(true);
      if (smoothMotion >= LOCAL_SIGN_CONFIG.stopMotionThresh) {
        lastActiveSec = frameSec;
      }
    } else {
      captureFeats.push(lastValidFeat ?? feat);
      capture543.push(lastValid543 ? new Float32Array(lastValid543) : frame543);
      captureValidHands.push(false);
    }

    const elapsedSec = Math.max(frameSec - captureStartSec, 1e-3);
    const pausedDone = frameSec - lastActiveSec >= LOCAL_SIGN_CONFIG.endPauseSec;
    const timeExceeded = elapsedSec >= LOCAL_SIGN_CONFIG.maxCaptureSec;
    const countExceeded = captureFeats.length >= LOCAL_SIGN_CONFIG.maxCaptureFrames;

    if (!pausedDone && !timeExceeded && !countExceeded) {
      return { label: 'Signing...', confidence: 0, detection };
    }

    capturing = false;
    const totalFrames = captureFeats.length;
    const validCount = captureValidHands.filter(Boolean).length;
    const minCap = LOCAL_SIGN_CONFIG.minCaptureFrames;
    const minTrim = LOCAL_SIGN_CONFIG.minTrimmedFrames;

    if (totalFrames < minCap || validCount === 0) {
      captureFeats = [];
      capture543 = [];
      captureValidHands = [];
      return { label: 'Show a sign...', confidence: 0, detection };
    }

    const filled543 = fillMissing543Frames(capture543, captureValidHands);
    const [trimStart, trimEnd] = activeTrimBounds(
      captureFeats,
      minTrim,
      LOCAL_SIGN_CONFIG.activeHandYMax,
    );

    let firstV = 0;
    let lastV = totalFrames;
    for (let i = 0; i < totalFrames; i++) {
      if (captureValidHands[i]) {
        firstV = i;
        break;
      }
    }
    for (let i = totalFrames - 1; i >= 0; i--) {
      if (captureValidHands[i]) {
        lastV = i + 1;
        break;
      }
    }
    const s543 = Math.max(trimStart, firstV);
    const e543 = Math.min(trimEnd, lastV);
    const slice543 =
      e543 - s543 >= minTrim ? filled543.slice(s543, e543) : filled543.slice(firstV, lastV);

    captureFeats = [];
    capture543 = [];
    captureValidHands = [];

    if (slice543.length < minTrim) {
      return { label: 'Show a sign...', confidence: 0, detection };
    }

    const tLen = slice543.length;
    const flat = new Float32Array(tLen * N_TOTAL_543 * 3);
    for (let i = 0; i < tLen; i++) {
      flat.set(slice543[i], i * N_TOTAL_543 * 3);
    }

    const tensor = new ort.Tensor('float32', flat, [tLen, N_TOTAL_543, 3]);
    const outputs = await assets.session.run({ [assets.inputName]: tensor });
    const logits = outputs[assets.outputName].data as Float32Array;
    const probs250 = softmax(logits);
    const { top3, vocabMass } = restrictAndRenormalize(
      probs250,
      assets.demoWords,
      assets.demoIndices,
      3,
    );
    const { committed, nextPrevTop1 } = evaluateDemoCommitRule(
      top3,
      vocabMass,
      prevTop1Word,
    );
    prevTop1Word = nextPrevTop1;

    if (top3.length === 0) {
      return { label: 'Show a sign...', confidence: 0, detection };
    }

    const top1 = top3[0];
    if (committed) {
      words.push(top1.label);
      lastCommitSec = frameSec;
    }
    const sentence =
      words.length > 0 ? buildAslSentence(words, assets.glossMap) : '';

    const pred: SignPrediction = {
      label: sentence || top1.label,
      confidence: Number(top1.confidence.toFixed(4)),
      committed,
      top3: top3.map((c) => ({
        label: c.label,
        confidence: Number(c.confidence.toFixed(4)),
      })),
      glosses: [...words],
      detection,
    };
    lastPrediction = pred;
    return pred;
  };

  return {
    predict,
    undo,
    reset,
    getDemoWords: () =>
      loadedAssets ? [...loadedAssets.demoWords] : [...DEFAULT_DEMO_WORDS],
    warmup: async () => {
      await ensureAssets();
    },
  };
}
