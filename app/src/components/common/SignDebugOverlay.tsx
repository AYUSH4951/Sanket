import { useTranslation } from 'react-i18next';
import { useApp } from '../../hooks/useApp';
import { translateSignWord } from '../../i18n/signWords';
import type { SignDebugInfo } from '../../types';

interface SignDebugOverlayProps {
  debug?: SignDebugInfo;
}

export function SignDebugOverlay({ debug }: SignDebugOverlayProps) {
  const { t } = useTranslation();
  const { settings } = useApp();

  if (!debug) return null;

  return (
    <section
      className="surface-card"
      aria-label={t('debugOverlay.ariaLabel')}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8125rem' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ color: 'var(--color-teal)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {t('debugOverlay.title')}
        </strong>
        <span className="status-badge status-badge--neutral">
          {t('debugOverlay.reason', { reason: debug.reason })}
        </span>
      </div>

      <div className="row-wrap">
        <span className="status-badge status-badge--neutral">
          {t('debugOverlay.frames', { frames: debug.frames, trimmed: debug.trim_len })}
        </span>
        <span className="status-badge status-badge--neutral">
          {t('debugOverlay.hands', {
            detected: debug.hands_detected,
            total: debug.frames,
            percent: Math.round(debug.hand_ratio * 100),
          })}
        </span>
        <span
          className={`status-badge ${
            debug.vocab_mass >= 0.3 ? 'status-badge--success' : 'status-badge--warning'
          }`}
        >
          {t('debugOverlay.vocabMass', {
            mass: debug.vocab_mass.toFixed(3),
            percent: (debug.vocab_mass * 100).toFixed(1),
          })}
        </span>
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--color-text-muted)' }}>
          {t('debugOverlay.rawTop5')}
        </div>
        <div className="row-wrap">
          {debug.raw_top5.map((c, idx) => (
            <span key={`raw-${c.label}-${idx}`} className="status-badge status-badge--neutral">
              {idx + 1}. {translateSignWord(c.label, settings.language)} ({(c.confidence * 100).toFixed(1)}%)
            </span>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--color-text-muted)' }}>
          {t('debugOverlay.restrictedTop3')}
        </div>
        <div className="row-wrap">
          {debug.restricted_top3.map((c, idx) => (
            <span
              key={`res-${c.label}-${idx}`}
              className={`status-badge ${
                idx === 0 && debug.reason.startsWith('demo_')
                  ? 'status-badge--success'
                  : 'status-badge--neutral'
              }`}
            >
              {idx + 1}. {translateSignWord(c.label, settings.language)} ({(c.confidence * 100).toFixed(1)}%)
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
