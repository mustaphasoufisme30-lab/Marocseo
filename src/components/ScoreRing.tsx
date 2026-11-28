interface ScoreRingProps {
  score: number;
  label: string;
  size?: 'lg' | 'sm';
}

export function getScoreTone(score: number): {
  strokeClass: string;
  textClass: string;
  verdict: string;
} {
  if (score >= 80) {
    return {
      strokeClass: 'stroke-emerald-600',
      textClass: 'text-emerald-700',
      verdict: 'Bon',
    };
  }
  if (score >= 60) {
    return {
      strokeClass: 'stroke-amber-600',
      textClass: 'text-amber-700',
      verdict: 'À améliorer',
    };
  }
  return {
    strokeClass: 'stroke-red-600',
    textClass: 'text-red-700',
    verdict: 'Critique',
  };
}

export function ScoreRing({ score, label, size = 'lg' }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = size === 'lg' ? 48 : 30;
  const strokeWidth = size === 'lg' ? 8 : 6;
  const box = (radius + strokeWidth) * 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const tone = getScoreTone(clamped);

  return (
    <div className="flex flex-col items-center">
      <div className="relative inline-flex items-center justify-center">
        <svg
          width={box}
          height={box}
          viewBox={`0 0 ${box} ${box}`}
          className="-rotate-90"
          role="img"
          aria-label={`${label} : ${clamped} sur 100 (${tone.verdict})`}
        >
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            className="stroke-slate-200"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            className={`${tone.strokeClass} transition-all duration-300`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`font-mono font-semibold tabular-nums text-slate-950 ${
              size === 'lg' ? 'text-3xl' : 'text-lg'
            }`}
          >
            {clamped}
          </span>
          {size === 'lg' && (
            <span className="text-xs font-medium text-slate-500">/ 100</span>
          )}
        </div>
      </div>
      <div className="mt-2 text-center">
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className={`text-xs font-medium ${tone.textClass}`}>{tone.verdict}</p>
      </div>
    </div>
  );
}
