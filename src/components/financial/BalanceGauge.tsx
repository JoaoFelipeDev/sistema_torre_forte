import { Suspense, lazy, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useReducedMotion, useIsMobile } from '../../hooks/useReducedMotion';
import { ALERT_THRESHOLD } from '../../lib/finance';

const BalanceGauge3D = lazy(() => import('./BalanceGauge3D'));

interface BalanceGaugeProps {
  pctCommitted: number;
  size?: number;
  label?: string;
}

function BalanceGauge2D({ pctCommitted, size = 160, label = 'Consumo' }: BalanceGaugeProps) {
  const needleRef = useRef<SVGLineElement>(null);
  const reduced = useReducedMotion();
  const clamped = Math.min(100, Math.max(0, pctCommitted));
  const angle = -135 + (clamped / 100) * 270;
  const isAlert = clamped >= ALERT_THRESHOLD;
  const cx = size / 2;
  const cy = size * 0.55;
  const r = size * 0.38;

  useEffect(() => {
    if (!needleRef.current || reduced) return;
    gsap.fromTo(
      needleRef.current,
      { attr: { x2: cx, y2: cy - r * 0.1 } },
      {
        attr: { x2: cx + r * 0.75 * Math.cos((angle * Math.PI) / 180), y2: cy + r * 0.75 * Math.sin((angle * Math.PI) / 180) },
        duration: 1.4,
        ease: 'power3.out',
      }
    );
  }, [angle, cx, cy, r, reduced]);

  const nx = cx + r * 0.75 * Math.cos((angle * Math.PI) / 180);
  const ny = cy + r * 0.75 * Math.sin((angle * Math.PI) / 180);

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 0.65} viewBox={`0 0 ${size} ${size * 0.65}`} aria-hidden>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="text-steel-600/20"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeDasharray={`${(clamped / 100) * Math.PI * r} ${Math.PI * r}`}
          className={isAlert ? 'text-signal-red-600' : 'text-brass-500'}
        />
        <circle cx={cx} cy={cy} r="4" className="fill-navy-950" />
        <line
          ref={needleRef}
          x1={cx}
          y1={cy}
          x2={reduced ? nx : cx}
          y2={reduced ? ny : cy - r * 0.1}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="text-navy-950"
        />
        {[0, 25, 50, 75, 100].map((tick) => {
          const a = -135 + (tick / 100) * 270;
          const tx = cx + (r + 8) * Math.cos((a * Math.PI) / 180);
          const ty = cy + (r + 8) * Math.sin((a * Math.PI) / 180);
          return (
            <text key={tick} x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" className="fill-steel-600 text-[8px] font-mono">
              {tick}
            </text>
          );
        })}
      </svg>
      <p className="text-xs text-steel-600 uppercase tracking-wider font-display mt-1">{label}</p>
      <p className={`text-2xl font-mono font-bold ${isAlert ? 'text-signal-red-600' : 'text-navy-950'}`}>
        {clamped.toFixed(1)}%
      </p>
    </div>
  );
}

export default function BalanceGauge(props: BalanceGaugeProps) {
  const mobile = useIsMobile();
  const reduced = useReducedMotion();

  if (mobile || reduced) {
    return <BalanceGauge2D {...props} />;
  }

  return (
    <Suspense fallback={<BalanceGauge2D {...props} />}>
      <BalanceGauge3D {...props} />
    </Suspense>
  );
}
