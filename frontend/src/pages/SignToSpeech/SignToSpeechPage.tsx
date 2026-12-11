import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import {
  captureVideoFrame,
  isCameraSupported,
  startCameraStream,
  stopCameraStream,
} from '../../services/camera/cameraService';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import {
  DEMO_ISL_SIGNS,
  isSignModelConnected,
  predictSign,
} from '../../services/signRecognition/signRecognitionService';
import {
  isTtsSupported,
  speakText,
  stopSpeaking,
} from '../../services/textToSpeech/ttsService';
import type { PermissionStateValue, SignPrediction } from '../../types';

export function SignToSpeechPage() {
  const { navigate, settings } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const lastSpokenFinalRef = useRef<string | null>(null);

  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraActive, setCameraActive] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [prediction, setPrediction] = useState<SignPrediction | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [predictionSource, setPredictionSource] = useState<
    'model' | 'demo' | null
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [speakFeedback, setSpeakFeedback] = useState<string | null>(null);

  const modelConnected = isSignModelConnected();
  const cameraSupported = isCameraSupported();
  const languageOption = getLanguageOption(settings.language);

  const stopRecognitionLoop = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    inFlightRef.current = false;
    lastSpokenFinalRef.current = null;
    setLiveStatus(null);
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
    return () => {
      stopCamera();
      stopSpeaking();
    };
  }, [stopCamera]);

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
        const message =
          err instanceof Error ? err.message : 'Unable to start camera.';
        setStatusError(message);
        const state = await queryMediaPermission('camera');
        setPermission(state);
      }
    },
    [facingMode, stopCamera],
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
    (text: string) => {
      if (!text.trim()) return;
      if (!settings.voiceOutput) {
        setSpeakFeedback('Voice output is turned off in Settings.');
        return;
      }
      if (!isTtsSupported()) {
        setSpeakFeedback('Text-to-speech is not supported in this browser.');
        return;
      }

      setSpeakFeedback(null);
      speakText(text, {
        lang: languageOption.ttsLang,
        onStart: () => setSpeakFeedback('Speaking aloud...'),
        onEnd: () => setSpeakFeedback(null),
        onError: (reason) => setSpeakFeedback(reason),
      });
    },
    [languageOption.ttsLang, settings.voiceOutput],
  );

  const handleToggleRecognition = async () => {
    setStatusError(null);
    if (recognizing) {
      stopRecognitionLoop();
      return;
    }

    if (!cameraActive) {
      setStatusError('Start the camera first before beginning sign recognition.');
      return;
    }

    setRecognizing(true);

    if (!modelConnected) {
      return;
    }

    const runSingleInference = async () => {
      if (inFlightRef.current || !videoRef.current || !canvasRef.current) return;
      const frame = captureVideoFrame(videoRef.current, canvasRef.current);
      if (!frame) return;
      inFlightRef.current = true;
      try {
        const result = await predictSign(frame);
        if (result.confidence > 0) {
          setPrediction(result);
          setPredictionSource('model');
          setLiveStatus(null);
          if (result.isFinal) {
            if (
              settings.voiceOutput &&
              isTtsSupported() &&
              lastSpokenFinalRef.current !== result.label
            ) {
              lastSpokenFinalRef.current = result.label;
              speakOutLoud(result.label);
            }
          } else {
            lastSpokenFinalRef.current = null;
          }
        } else {
          if (result.label === 'Signing...') {
            lastSpokenFinalRef.current = null;
          }
          setLiveStatus(result.label);
        }
      } catch (err) {
        setStatusError(
          err instanceof Error ? err.message : 'Sign prediction failed.',
        );
        stopRecognitionLoop();
      } finally {
        inFlightRef.current = false;
      }
    };

    await runSingleInference();
    loopTimerRef.current = window.setInterval(() => {
      void runSingleInference();
    }, 110);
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

  const handleSpeakPrediction = () => {
    if (!prediction?.label) return;
    speakOutLoud(prediction.label);
  };

  const recognitionStatusLabel = !cameraSupported
    ? 'Camera Unsupported'
    : recognizing
      ? modelConnected
        ? 'Recognizing ISL'
        : 'Demo Ready (No ML Model)'
      : cameraActive
        ? 'Camera Active'
        : 'Camera Stopped';

  return (
    <AppShell
      header={
        <TopBar
          title="Sign to Speech"
          subtitle="Indian Sign Language translator"
          onBack={() => navigate('talk-mode')}
          backLabel="Back to Talk Mode"
          rightSlot={
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={() => navigate('settings')}
              aria-label="Open Settings"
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
          label={modelConnected ? 'ISL Model Connected' : 'Demo Mode'}
          tone={modelConnected ? 'success' : 'coral'}
        />
        <StatusBadge
          label={`Camera: ${permission}`}
          tone={
            permission === 'granted'
              ? 'success'
              : permission === 'denied'
                ? 'danger'
                : 'neutral'
          }
        />
        <StatusBadge
          label={settings.voiceOutput ? 'Auto-Speak On' : 'Auto-Speak Off'}
          tone={settings.voiceOutput ? 'success' : 'neutral'}
        />
      </div>

      <div className="camera-frame" aria-label="Live camera preview">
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
                ? 'Camera preview is off'
                : 'Camera is unavailable in this browser'}
            </p>
            <p style={{ fontSize: '0.875rem', opacity: 0.85 }}>
              Tap &ldquo;Start Camera&rdquo; to grant permission and position
              your hands in view. Video stays on-device.
            </p>
          </div>
        )}

        {cameraActive && (
          <div className="camera-frame__overlay-badge">
            <StatusBadge label="Live On-Device" tone="success" live />
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={handleFlipCamera}
              aria-label="Switch front or rear camera"
              style={{ pointerEvents: 'auto' }}
            >
              <Icon name="flip" size={18} />
            </button>
          </div>
        )}
      </div>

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
          <span>{cameraActive ? 'Stop Camera' : 'Start Camera'}</span>
        </ActionButton>

        <ActionButton
          variant={recognizing ? 'outline' : 'teal'}
          onClick={() => void handleToggleRecognition()}
          disabled={!cameraActive}
        >
          <Icon name="sign" size={20} />
          <span>{recognizing ? 'Stop Recognition' : 'Start Recognition'}</span>
        </ActionButton>
      </div>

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
            Predicted Text
          </span>
          {prediction && (
            <span className="status-badge status-badge--neutral">
              {Math.round(prediction.confidence * 100)}% confidence
              {predictionSource === 'demo' ? ' • Demo' : ''}
            </span>
          )}
        </div>

        <p className="prediction-box__text">
          {prediction
            ? prediction.label
            : liveStatus || 'Waiting for sign input...'}
        </p>
        {prediction && liveStatus && (
          <p
            style={{
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--color-text-muted)',
            }}
          >
            {liveStatus}
          </p>
        )}

        <div className="row-actions">
          <ActionButton
            variant="coral"
            onClick={handleSpeakPrediction}
            disabled={!prediction}
          >
            <Icon name="volume" size={20} />
            <span>Speak Text</span>
          </ActionButton>
          <ActionButton
            variant="ghost"
            onClick={() => {
              lastSpokenFinalRef.current = null;
              setPrediction(null);
              setLiveStatus(null);
              setPredictionSource(null);
              setSpeakFeedback(null);
            }}
            disabled={!prediction}
          >
            <Icon name="refresh" size={18} />
            <span>Clear</span>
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
      </section>

      {(!modelConnected || statusError) && (
        <section
          className="surface-card surface-card--coral"
          aria-label="ISL Demo Mode"
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="warning" size={20} />
            <h2 style={{ fontSize: '1rem', fontWeight: 800 }}>
              {modelConnected
                ? 'Demo Fallback — Sign Server Offline'
                : 'Demo Mode — ISL Model Not Yet Connected'}
            </h2>
          </div>
          <p style={{ fontSize: '0.875rem', lineHeight: 1.45 }}>
            Live sign classification activates once the teammates&rsquo; ML model
            is registered via <code>predictSign(frame)</code>. Tap a sample sign
            below to preview the output and speech pipeline:
          </p>
          <div className="row-wrap">
            {DEMO_ISL_SIGNS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="chip-btn"
                onClick={() => void handleDemoSample(item.label)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
