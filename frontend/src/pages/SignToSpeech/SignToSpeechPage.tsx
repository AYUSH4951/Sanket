import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { SignDebugOverlay } from '../../components/common/SignDebugOverlay';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { useHindiVoiceMissing } from '../../hooks/useHindiVoiceMissing';
import { resolveServiceError } from '../../i18n/errorMessage';
import { translateSignWord } from '../../i18n/signWords';
import {
  SIGN_CAMERA_CONFIG,
  captureVideoFrame,
  isCameraSupported,
  startCameraStream,
  stopCameraStream,
} from '../../services/camera/cameraService';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import {
  DEMO_ISL_SIGNS,
  clearSignSession,
  isSignModelConnected,
  predictSign,
  undoLastSignWord,
} from '../../services/signRecognition/signRecognitionService';
import {
  isTtsSupported,
  speakText,
  stopSpeaking,
} from '../../services/textToSpeech/ttsService';
import type {
  PermissionStateValue,
  SignDetectionInfo,
  SignPrediction,
} from '../../types';

const SIGN_STATUS_KEYS: Record<string, string> = {
  'not recognised': 'signToSpeech.statusNotRecognised',
  'Signing...': 'signToSpeech.statusSigning',
  'Processing...': 'signToSpeech.statusProcessing',
  'Connecting to sign server...': 'signToSpeech.statusConnecting',
  'Show a sign...': 'signToSpeech.statusShowSign',
};

export function SignToSpeechPage() {
  const { navigate, settings } = useApp();
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const loopActiveRef = useRef(false);
  const inFlightRef = useRef(false);
  const lastSpokenFinalRef = useRef<string | null>(null);

  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraActive, setCameraActive] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [prediction, setPrediction] = useState<SignPrediction | null>(null);
  const [detection, setDetection] = useState<SignDetectionInfo | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [predictionSource, setPredictionSource] = useState<
    'model' | 'demo' | null
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [speakFeedback, setSpeakFeedback] = useState<string | null>(null);
  const [ttsFallbackActive, setTtsFallbackActive] = useState(false);
  const [glosses, setGlosses] = useState<string[]>([]);
  const [backendMode, setBackendMode] = useState<'asl_onnx' | 'isl'>('asl_onnx');
  const [activeWords, setActiveWords] = useState<string[]>([]);

  const modelConnected = isSignModelConnected();
  const cameraSupported = isCameraSupported();
  const languageOption = getLanguageOption(settings.language);
  const hindiVoiceMissing = useHindiVoiceMissing(settings.language);

  const localizeStatus = (raw: string): string => {
    const key = SIGN_STATUS_KEYS[raw];
    return key ? t(key) : raw;
  };

  const stopRecognitionLoop = useCallback(() => {
    loopActiveRef.current = false;
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    inFlightRef.current = false;
    lastSpokenFinalRef.current = null;
    setLiveStatus(null);
    setDetection(null);
    setRecognizing(false);
  }, []);

  const stopCamera = useCallback(() => {
    stopRecognitionLoop();
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, [stopRecognitionLoop]);

  useEffect(() => {
    void queryMediaPermission('camera').then(setPermission);
    if (modelConnected) {
      void fetch('/api/words')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { mode?: string; demo_mode?: boolean; words?: string[] } | null) => {
          if (data?.mode === 'isl' || data?.mode === 'asl_onnx') {
            setBackendMode(data.mode);
          }
          if (data?.demo_mode && Array.isArray(data.words)) {
            setActiveWords(data.words);
          }
        })
        .catch(() => {
          // Backend optional
        });
    }
    return () => {
      stopCamera();
      stopSpeaking();
    };
  }, [modelConnected, stopCamera]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setStatusError(null);
      stopCamera();

      try {
        const stream = await startCameraStream(mode);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Autoplay may resolve cleanly once metadata loads
          });
        }
        setCameraActive(true);
        setPermission('granted');
      } catch (err) {
        setStatusError(
          resolveServiceError(t, err, 'signToSpeech.cameraStartFailed'),
        );
        const state = await queryMediaPermission('camera');
        setPermission(state);
      }
    },
    [facingMode, stopCamera, t],
  );

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopCamera();
    } else {
      void startCamera();
    }
  };

  const handleFlipCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (cameraActive) {
      void startCamera(nextMode);
    }
  };

  const speakOutLoud = useCallback(
    (text: string, englishFallback?: string) => {
      if (!text.trim()) return;
      if (!settings.voiceOutput) {
        setSpeakFeedback(t('signToSpeech.voiceOffNotice'));
        return;
      }
      if (!isTtsSupported()) {
        setSpeakFeedback(t('signToSpeech.ttsUnsupportedNotice'));
        return;
      }

      const useEnglishFallback =
        settings.language === 'hi-IN' &&
        hindiVoiceMissing &&
        Boolean(englishFallback?.trim());
      const spoken = useEnglishFallback && englishFallback ? englishFallback : text;

      setTtsFallbackActive(false);
      setSpeakFeedback(null);
      speakText(spoken, {
        lang: useEnglishFallback ? 'en-IN' : languageOption.ttsLang,
        onStart: () => setSpeakFeedback(t('signToSpeech.speakingAloud')),
        onEnd: () => setSpeakFeedback(null),
        onVoiceFallback: () => setTtsFallbackActive(true),
        onError: (reason) =>
          setSpeakFeedback(
            resolveServiceError(t, reason, 'errors.tts.playFailed'),
          ),
      });
    },
    [hindiVoiceMissing, languageOption.ttsLang, settings.language, settings.voiceOutput, t],
  );

  const handleToggleRecognition = async () => {
    setStatusError(null);
    if (recognizing) {
      stopRecognitionLoop();
      return;
    }

    if (!cameraActive) {
      setStatusError(t('signToSpeech.startCameraFirst'));
      return;
    }

    setRecognizing(true);
    loopActiveRef.current = true;

    if (!modelConnected) {
      return;
    }

    const runSingleInference = async () => {
      if (!loopActiveRef.current || inFlightRef.current || !videoRef.current || !canvasRef.current) {
        return;
      }
      const frame = captureVideoFrame(
        videoRef.current,
        canvasRef.current,
        SIGN_CAMERA_CONFIG.targetWidth,
        SIGN_CAMERA_CONFIG.targetHeight,
      );
      if (!frame) return;
      inFlightRef.current = true;
      try {
        const result = await predictSign(frame);
        if (result.detection) {
          setDetection(result.detection);
        }
        if (Array.isArray(result.glosses)) {
          setGlosses(result.glosses);
        }
        if (result.confidence > 0 || result.rejected || (result.top3 && result.top3.length > 0)) {
          setPrediction(result);
          setPredictionSource('model');
          setLiveStatus(
            result.rejected && result.label !== 'not recognised'
              ? t('signToSpeech.statusLastNotRecognised')
              : null,
          );
          if (result.isFinal) {
            if (
              settings.voiceOutput &&
              isTtsSupported() &&
              lastSpokenFinalRef.current !== result.label
            ) {
              lastSpokenFinalRef.current = result.label;
              speakOutLoud(
                translateSignWord(result.label, settings.language),
                result.label,
              );
            }
          } else {
            lastSpokenFinalRef.current = null;
          }
        } else {
          if (
            Array.isArray(result.glosses) &&
            result.glosses.length === 0 &&
            result.label === 'Show a sign...'
          ) {
            setPrediction(null);
          }
          if (result.label === 'Signing...') {
            lastSpokenFinalRef.current = null;
          }
          setLiveStatus(result.label);
        }
      } catch (err) {
        setStatusError(
          resolveServiceError(t, err, 'signToSpeech.predictionFailed'),
        );
        stopRecognitionLoop();
      } finally {
        inFlightRef.current = false;
      }
    };

    const scheduleLoop = async () => {
      if (!loopActiveRef.current) return;
      const t0 = performance.now();
      await runSingleInference();
      if (!loopActiveRef.current) return;
      const elapsed = performance.now() - t0;
      const delay = Math.max(8, SIGN_CAMERA_CONFIG.frameIntervalMs - elapsed);
      loopTimerRef.current = window.setTimeout(() => {
        void scheduleLoop();
      }, delay);
    };

    void scheduleLoop();
  };

  const handleDemoSample = async (label: string) => {
    setStatusError(null);
    const frame =
      videoRef.current && canvasRef.current && cameraActive
        ? captureVideoFrame(videoRef.current, canvasRef.current)
        : null;

    const result = await predictSign({
      imageData: frame?.imageData,
      width: frame?.width ?? 640,
      height: frame?.height ?? 480,
      timestamp: Date.now(),
      demoLabel: label,
    });
    setPrediction(result);
    setPredictionSource('demo');
  };

  const handleUndoGloss = () => {
    undoLastSignWord();
    lastSpokenFinalRef.current = null;
    setGlosses((prev) => prev.slice(0, -1));
  };

  const handleClearPrediction = () => {
    clearSignSession();
    lastSpokenFinalRef.current = null;
    setPrediction(null);
    setGlosses([]);
    setLiveStatus(null);
    setPredictionSource(null);
    setSpeakFeedback(null);
  };

  const handleSpeakPrediction = () => {
    if (!prediction?.label) return;
    speakOutLoud(
      translateSignWord(prediction.label, settings.language),
      prediction.label,
    );
  };

  const showHindiVoiceNotice =
    settings.voiceOutput &&
    isTtsSupported() &&
    (hindiVoiceMissing || (settings.language === 'hi-IN' && ttsFallbackActive));

  const modeShort = backendMode === 'asl_onnx' ? 'ASL' : 'ISL';

  const recognitionStatusLabel = !cameraSupported
    ? t('signToSpeech.statusCameraUnsupported')
    : recognizing
      ? modelConnected
        ? t('signToSpeech.statusRecognizing', { mode: modeShort })
        : t('signToSpeech.statusDemoReady')
      : cameraActive
        ? t('signToSpeech.statusCameraActive')
        : t('signToSpeech.statusCameraStopped');

  const displayPrediction = prediction
    ? translateSignWord(prediction.label, settings.language)
    : null;

  return (
    <AppShell
      header={
        <TopBar
          title={t('signToSpeech.title')}
          subtitle={
            backendMode === 'asl_onnx'
              ? t('signToSpeech.subtitleAsl')
              : t('signToSpeech.subtitleIsl')
          }
          onBack={() => navigate('talk-mode')}
          backLabel={t('common.backToTalkMode')}
          rightSlot={
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={() => navigate('settings')}
              aria-label={t('common.openSettings')}
            >
              <Icon name="settings" size={20} />
            </button>
          }
        />
      }
    >
      <div className="row-wrap">
        <StatusBadge
          label={recognitionStatusLabel}
          tone={recognizing ? 'success' : cameraActive ? 'neutral' : 'warning'}
          live={recognizing}
        />
        <StatusBadge
          label={
            modelConnected
              ? t('signToSpeech.modeConnected', { mode: modeShort })
              : t('common.demoMode')
          }
          tone={modelConnected ? 'success' : 'coral'}
        />
        <StatusBadge
          label={t('common.cameraStatus', {
            state: t(`permissions.${permission}`),
          })}
          tone={
            permission === 'granted'
              ? 'success'
              : permission === 'denied'
                ? 'danger'
                : 'neutral'
          }
        />
        <StatusBadge
          label={
            settings.voiceOutput
              ? t('signToSpeech.autoSpeakOn')
              : t('signToSpeech.autoSpeakOff')
          }
          tone={settings.voiceOutput ? 'success' : 'neutral'}
        />
      </div>

      <div className="camera-frame" aria-label={t('signToSpeech.cameraPreviewAria')}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`camera-frame__video${
            facingMode === 'user' ? ' camera-frame__video--mirrored' : ''
          }`}
          style={{ display: cameraActive ? 'block' : 'none' }}
        />
        <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />

        {!cameraActive && (
          <div className="camera-frame__placeholder">
            <Icon name="camera" size={40} />
            <p style={{ fontWeight: 700, fontSize: '1rem' }}>
              {cameraSupported
                ? t('signToSpeech.cameraOff')
                : t('signToSpeech.cameraUnavailable')}
            </p>
            <p style={{ fontSize: '0.875rem', opacity: 0.85 }}>
              {t('signToSpeech.cameraHint')}
            </p>
          </div>
        )}

        {cameraActive && (
          <div className="camera-frame__overlay-badge">
            <StatusBadge label={t('signToSpeech.liveOnDevice')} tone="success" live />
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={handleFlipCamera}
              aria-label={t('signToSpeech.flipCameraAria')}
              style={{ pointerEvents: 'auto' }}
            >
              <Icon name="flip" size={18} />
            </button>
          </div>
        )}
      </div>

      {recognizing && detection && (
        <div className="row-wrap" aria-label={t('signToSpeech.detectionAria')}>
          <StatusBadge
            label={t('signToSpeech.poseLabel', {
              state: detection.pose ? t('signToSpeech.detected') : '--',
            })}
            tone={detection.pose ? 'success' : 'warning'}
          />
          <StatusBadge
            label={t('signToSpeech.leftHandLabel', {
              state: detection.lh ? t('signToSpeech.detected') : '--',
            })}
            tone={detection.lh ? 'success' : 'neutral'}
          />
          <StatusBadge
            label={t('signToSpeech.rightHandLabel', {
              state: detection.rh ? t('signToSpeech.detected') : '--',
            })}
            tone={detection.rh ? 'success' : 'neutral'}
          />
        </div>
      )}

      {statusError && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {statusError}
        </div>
      )}

      <div className="row-actions">
        <ActionButton
          variant={cameraActive ? 'danger' : 'primary'}
          onClick={handleToggleCamera}
          disabled={!cameraSupported}
        >
          <Icon name={cameraActive ? 'camera-off' : 'camera'} size={20} />
          <span>
            {cameraActive
              ? t('signToSpeech.stopCamera')
              : t('signToSpeech.startCamera')}
          </span>
        </ActionButton>

        <ActionButton
          variant={recognizing ? 'outline' : 'teal'}
          onClick={() => void handleToggleRecognition()}
          disabled={!cameraActive}
        >
          <Icon name="sign" size={20} />
          <span>
            {recognizing
              ? t('signToSpeech.stopRecognition')
              : t('signToSpeech.startRecognition')}
          </span>
        </ActionButton>
      </div>

      {activeWords.length > 0 && (
        <p
          style={{
            fontSize: '0.8125rem',
            color: 'var(--color-text-muted)',
            fontWeight: 600,
          }}
        >
          {t('signToSpeech.demoVocabulary', {
            count: activeWords.length,
            words: activeWords
              .map((word) => translateSignWord(word, settings.language))
              .join(', '),
          })}
        </p>
      )}

      <section className="prediction-box" aria-live="polite">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontSize: '0.8125rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--color-teal)',
            }}
          >
            {t('signToSpeech.predictedText')}
          </span>
          {prediction && (
            <span className="status-badge status-badge--neutral">
              {t('signToSpeech.confidence', {
                value: Math.round(prediction.confidence * 100),
              })}
              {prediction.isFinal ? ` • ${t('signToSpeech.complete')}` : ''}
              {prediction.committed === false
                ? ` • ${t('signToSpeech.topGuess')}`
                : ''}
              {predictionSource === 'demo' ? ` • ${t('common.demo')}` : ''}
            </span>
          )}
        </div>

        {glosses.length > 0 && (
          <p
            style={{
              fontSize: '0.8125rem',
              fontWeight: 700,
              color: 'var(--color-text-muted)',
            }}
          >
            {t('signToSpeech.rawGlosses', {
              glosses: glosses
                .map((gloss) => translateSignWord(gloss, settings.language))
                .join(' + '),
            })}
          </p>
        )}

        <p className="prediction-box__text">
          {displayPrediction ??
            (liveStatus ? localizeStatus(liveStatus) : t('signToSpeech.waiting'))}
        </p>
        {prediction?.top3 && prediction.top3.length > 0 && (
          <div className="row-wrap" aria-label={t('signToSpeech.top3Aria')}>
            {prediction.top3.map((cand, index) => (
              <span
                key={`${cand.label}-${index}`}
                className={`status-badge ${
                  index === 0 && prediction.committed
                    ? 'status-badge--success'
                    : 'status-badge--neutral'
                }`}
              >
                #{index + 1}{' '}
                {translateSignWord(cand.label, settings.language)} (
                {Math.round(cand.confidence * 100)}%)
              </span>
            ))}
          </div>
        )}
        {prediction && liveStatus && (
          <p
            style={{
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--color-text-muted)',
            }}
          >
            {localizeStatus(liveStatus)}
          </p>
        )}

        <div className="row-actions">
          <ActionButton
            variant="coral"
            onClick={handleSpeakPrediction}
            disabled={!prediction}
          >
            <Icon name="volume" size={20} />
            <span>{t('signToSpeech.speakText')}</span>
          </ActionButton>
          <ActionButton
            variant="outline"
            onClick={handleUndoGloss}
            disabled={glosses.length === 0}
          >
            <span>{t('signToSpeech.undo')}</span>
          </ActionButton>
          <ActionButton
            variant="ghost"
            onClick={handleClearPrediction}
            disabled={!prediction && glosses.length === 0}
          >
            <Icon name="refresh" size={18} />
            <span>{t('signToSpeech.clear')}</span>
          </ActionButton>
        </div>

        {speakFeedback && (
          <p
            style={{
              fontSize: '0.875rem',
              fontWeight: 600,
              color: 'var(--color-deep-teal)',
            }}
          >
            {speakFeedback}
          </p>
        )}
        {showHindiVoiceNotice && (
          <p
            style={{
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--color-text-muted)',
            }}
          >
            {t('errors.tts.hindiVoiceFallback')}
          </p>
        )}
      </section>

      <SignDebugOverlay debug={prediction?.debug} />

      {(!modelConnected || statusError) && (
        <section
          className="surface-card surface-card--coral"
          aria-label={t('signToSpeech.demoAria')}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="warning" size={20} />
            <h2 style={{ fontSize: '1rem', fontWeight: 800 }}>
              {modelConnected
                ? t('signToSpeech.demoFallbackTitle')
                : t('signToSpeech.demoTitle')}
            </h2>
          </div>
          <p style={{ fontSize: '0.875rem', lineHeight: 1.45 }}>
            {t('signToSpeech.demoBodyPrefix')}{' '}
            <code>predictSign(frame)</code>{' '}
            {t('signToSpeech.demoBodySuffix')}
          </p>
          <div className="row-wrap">
            {DEMO_ISL_SIGNS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="chip-btn"
                onClick={() => void handleDemoSample(item.label)}
              >
                {translateSignWord(item.label, settings.language)}
              </button>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
