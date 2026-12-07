import type { StoryDrawStroke } from '../../lib/storyMedia';

export function StoryEffectOverlay({ effectId }: { effectId: string }) {
  if (!effectId || effectId === 'none') return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-[4]">
      {effectId === 'aurora' && <div className="absolute inset-0 story-aurora-overlay mix-blend-screen" />}
      {effectId === 'vhs' && (
        <>
          <div className="absolute inset-0 story-vhs-lines opacity-75" />
          <div className="absolute top-3 left-3 font-mono text-[10px] tracking-widest text-white/75 bg-black/35 px-2 py-0.5 rounded">
            REC ● SP 2040
          </div>
        </>
      )}
      {effectId === 'vignette' && (
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at center, transparent 48%, rgba(0,0,0,0.72) 100%)',
          }}
        />
      )}
      {effectId === 'lightleak' && (
        <div
          className="absolute inset-0 mix-blend-screen opacity-65"
          style={{
            background:
              'linear-gradient(115deg, rgba(249,115,22,0.55) 0%, rgba(236,72,153,0.18) 32%, transparent 62%, rgba(168,85,247,0.35) 100%)',
          }}
        />
      )}
      {effectId === 'prism' && (
        <div
          className="absolute inset-0 mix-blend-screen opacity-55"
          style={{
            background:
              'conic-gradient(from 45deg at 82% 20%, rgba(56,189,248,0.45), rgba(236,72,153,0.45), rgba(250,204,21,0.35), transparent 55%)',
          }}
        />
      )}
      {effectId === 'sparkles' && (
        <div className="absolute inset-0">
          {[
            { left: '14%', top: '20%', size: 'text-base', delay: '0s' },
            { left: '80%', top: '16%', size: 'text-lg', delay: '0.7s' },
            { left: '24%', top: '72%', size: 'text-sm', delay: '1.1s' },
            { left: '76%', top: '64%', size: 'text-xl', delay: '0.4s' },
            { left: '52%', top: '28%', size: 'text-xs', delay: '1.5s' },
          ].map((sp, i) => (
            <span
              key={i}
              className={`absolute text-white/85 drop-shadow-[0_0_8px_rgba(255,255,255,0.9)] animate-pulse ${sp.size}`}
              style={{ left: sp.left, top: sp.top, animationDelay: sp.delay }}
            >
              ✦
            </span>
          ))}
        </div>
      )}
      {effectId === 'sunset_wash' && (
        <div
          className="absolute inset-0 mix-blend-soft-light opacity-80"
          style={{
            background: 'linear-gradient(180deg, rgba(251,146,60,0.65) 0%, rgba(236,72,153,0.45) 100%)',
          }}
        />
      )}
      {effectId === 'neon_edge' && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow:
              'inset 0 0 42px rgba(168,85,247,0.75), inset 0 0 18px rgba(236,72,153,0.65)',
          }}
        />
      )}
      {effectId === 'rain_glass' && (
        <div
          className="absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(circle at 20% 25%, rgba(255,255,255,0.4) 0 1px, transparent 2px), radial-gradient(circle at 75% 40%, rgba(255,255,255,0.35) 0 1.5px, transparent 3px), radial-gradient(circle at 42% 78%, rgba(255,255,255,0.3) 0 1px, transparent 2px)',
            backgroundSize: '90px 120px',
          }}
        />
      )}
    </div>
  );
}

export function StoryDrawOverlay({ strokes }: { strokes: StoryDrawStroke[] }) {
  if (!strokes || strokes.length === 0) return null;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full z-[6]"
    >
      {strokes.map((st) => {
        if (st.points.length < 2) return null;
        const d = st.points
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${(pt.x * 100).toFixed(2)} ${(pt.y * 100).toFixed(2)}`)
          .join(' ');
        const isGlow = st.tool === 'neon';
        const isHi = st.tool === 'highlighter';
        return (
          <g key={st.id}>
            {isGlow && (
              <path
                d={d}
                fill="none"
                stroke={st.color}
                strokeWidth={st.size * 0.46}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.35}
              />
            )}
            <path
              d={d}
              fill="none"
              stroke={st.tool === 'eraser' ? 'rgba(0,0,0,0.01)' : st.color}
              strokeWidth={st.size * (isHi ? 0.55 : 0.24)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={isHi ? 0.45 : 1}
            />
          </g>
        );
      })}
    </svg>
  );
}
