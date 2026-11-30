import { useEffect, useState } from 'react';

interface ScoreRingProps {
  score: number;
  label: string;
  size?: 'lg' | 'sm';
}

export function getScoreTone(score: number): {
  strokeClass: string;
  trackClass: string;
  fillHaloClass: string;
  textClass: string;
  verdict: string;
} {
  if (score >= 80) {
    return {
      strokeClass: 'stroke-emerald-600',
      trackClass: 'stroke-emerald-100',
      fillHaloClass: 'fill-emerald-50/45',
      textClass: 'text-emerald-700',
      verdict: 'Optimal',
    };
  }
  if (score >= 50) {
    return {
      strokeClass: 'stroke-amber-500',
      trackClass: 'stroke-amber-100',
      fillHaloClass: 'fill-amber-50/45',
      textClass: 'text-amber-700',
      verdict: 'À améliorer',
    };
  }
  return {
    strokeClass: 'stroke-red-500',
    trackClass: 'stroke-red-100',
    fillHaloClass: 'fill-red-50/45',
    textClass: 'text-red-700',
    verdict: 'Critique',
  };
}

export function ScoreRing({ score, label, size = 'lg' }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [displayedScore, setDisplayedScore] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return clamped;
    }
    return 0;
  });

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayedScore(clamped);
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setDisplayedScore(clamped);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [clamped]);

  const radius = size === 'lg' ? 54 : 33;
  const strokeWidth = size === 'lg' ? 9 : 6.5;
  const box = (radius + strokeWidth + 2) * 2;
  const center = box / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (displayedScore / 100) * circumference;
  const tone = getScoreTone(clamped);

  return (
    <div className="flex flex-col items-center">
      <div className="relative inline-flex items-center justify-center">
        <svg
          width={box}
          height={box}
          viewBox={`0 0 ${box} ${box}`}
          className="-rotate-90 drop-shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
          role="img"
          aria-label={`${label} : ${clamped} sur 100 (${tone.verdict})`}
        >
          {/* Soft inner halo */}
          <circle
            cx={center}
            cy={center}
            r={radius - strokeWidth / 2}
            className={tone.fillHaloClass}
          />
          {/* Background track ring */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            className={tone.trackClass}
            strokeWidth={strokeWidth}
          />
          {/* Animated progress arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            className={`${tone.strokeClass} transition-[stroke-dashoffset] duration-700 ease-out`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`font-mono font-bold tracking-tight tabular-nums text-slate-950 ${
              size === 'lg' ? 'text-4xl leading-none' : 'text-xl leading-none'
            }`}
          >
            {clamped}
          </span>
          {size === 'lg' && (
            <span className="mt-1 text-[11px] font-medium text-slate-500">
              sur 100
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 text-center">
        <p
          className={`font-semibold text-slate-900 ${
            size === 'lg' ? 'text-sm' : 'text-xs sm:text-sm'
          }`}
        >
          {label}
        </p>
        <p className={`mt-0.5 text-xs font-semibold ${tone.textClass}`}>
          {tone.verdict}
        </p>
      </div>
    </div>
  );
}
