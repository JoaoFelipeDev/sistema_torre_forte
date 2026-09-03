import { ReactNode, useEffect, useRef } from 'react';
import { animate } from 'animejs';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface KpiCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  suffix?: string;
  subtitle?: string;
  format?: 'number' | 'currency' | 'percent';
  accent?: 'lime' | 'green' | 'purple' | 'steel' | 'orange';
  onClick?: () => void;
  selected?: boolean;
  testId?: string;
}

const accentStyles = {
  lime: 'text-brass-500 bg-brass-500/15 border-brass-500/30',
  green: 'text-brass-500 bg-brass-500/15 border-brass-500/30',
  purple: 'text-accent-purple bg-accent-purple/15 border-accent-purple/30',
  orange: 'text-accent-orange bg-accent-orange/15 border-accent-orange/30',
  steel: 'text-steel-400 bg-accent-gray/40 border-accent-gray',
};

function formatValue(value: number, format: KpiCardProps['format']): string {
  if (format === 'currency') {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);
  }
  if (format === 'percent') return `${value.toFixed(1)}%`;
  return value.toLocaleString('pt-BR');
}

export default function KpiCard({
  label,
  value,
  icon,
  suffix,
  subtitle,
  format = 'number',
  accent = 'lime',
  onClick,
  selected = false,
  testId,
}: KpiCardProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const prev = useRef(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) {
      el.textContent = formatValue(value, format);
      prev.current = value;
      return;
    }
    const obj = { val: prev.current };
    animate(obj, {
      val: value,
      duration: 900,
      ease: 'outExpo',
      onUpdate: () => {
        if (el) el.textContent = formatValue(obj.val, format);
      },
      onComplete: () => { prev.current = value; },
    });
  }, [value, format, reduced]);

  const className = [
    'kpi-card group text-ink',
    onClick ? 'cursor-pointer text-left w-full' : '',
    selected ? 'ring-2 ring-brass-500 border-brass-500/60' : '',
  ].filter(Boolean).join(' ');

  const body = (
    <>
      <div className="absolute inset-0 bg-gradient-to-br from-brass-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${accentStyles[accent]}`}>
        {icon}
      </div>
      <div className="mt-3 min-w-0">
        <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold leading-snug">{label}</p>
        <p className="text-2xl font-mono font-bold text-ink mt-1.5 tabular-nums leading-tight">
          <span ref={ref} className="text-ink">{formatValue(value, format)}</span>
          {suffix && <span className="text-sm text-ink-muted font-sans ml-1">{suffix}</span>}
        </p>
        {subtitle && <p className="text-[10px] text-ink-muted mt-1">{subtitle}</p>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        data-testid={testId}
        className={className}
      >
        {body}
      </button>
    );
  }

  return (
    <div className={className} data-testid={testId}>
      {body}
    </div>
  );
}
