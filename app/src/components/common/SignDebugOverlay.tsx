import type { SignDebugInfo } from '../../types';

interface SignDebugOverlayProps {
  debug?: SignDebugInfo;
}

export function SignDebugOverlay({ debug }: SignDebugOverlayProps) {
  if (!debug) return null;

  return (
    <section
      className="surface-card"
      aria-label="Recognition debug overlay"
      style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8125rem' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <strong style={{ color: 'var(--color-teal)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Debug Overlay
        </strong>
        <span className="status-badge status-badge--neutral">
          Reason: {debug.reason}
        </span>
      </div>

      <div className="row-wrap">
        <span className="status-badge status-badge--neutral">
          Frames: {debug.frames} (trimmed {debug.trim_len})
        </span>
        <span className="status-badge status-badge--neutral">
          Hands: {debug.hands_detected}/{debug.frames} ({Math.round(debug.hand_ratio * 100)}%)
        </span>
        <span
          className={`status-badge ${
            debug.vocab_mass >= 0.3 ? 'status-badge--success' : 'status-badge--warning'
          }`}
        >
          vocab_mass: {debug.vocab_mass.toFixed(3)} ({(debug.vocab_mass * 100).toFixed(1)}%)
        </span>
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--color-text-muted)' }}>
          Raw Top-5 (all 250):
        </div>
        <div className="row-wrap">
          {debug.raw_top5.map((c, idx) => (
            <span key={`raw-${c.label}-${idx}`} className="status-badge status-badge--neutral">
              {idx + 1}. {c.label} ({(c.confidence * 100).toFixed(1)}%)
            </span>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--color-text-muted)' }}>
          Restricted Top-3 (demo vocab):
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
              {idx + 1}. {c.label} ({(c.confidence * 100).toFixed(1)}%)
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
