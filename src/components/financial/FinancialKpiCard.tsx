import { ReactNode, useEffect, useRef } from 'react';
import { animate } from 'animejs';
import { HelpCircle } from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface FinancialKpiCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  tooltip: string;
  subtitle?: string;
  format?: 'number' | 'currency' | 'percent';
  accent?: 'lime' | 'green' | 'purple' | 'steel' | 'orange';
  onHelpClick: () => void;
  testId?: string;
}

const accentStyles = {
  lime: 'text-brass-500 bg-brass-500/15 border-brass-500/30',
  green: 'text-signal-green-600 bg-signal-green-600/15 border-signal-green-600/30',
  purple: 'text-accent-purple bg-accent-purple/15 border-accent-purple/30',
  orange: 'text-accent-orange bg-accent-orange/15 border-accent-orange/30',
  steel: 'text-steel-400 bg-accent-gray/40 border-accent-gray',
};

function formatValue(value: number, format: FinancialKpiCardProps['format']): string {
  if (format === 'currency') {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);
  }
  if (format === 'percent') return `${value.toFixed(1)}%`;
  return value.toLocaleString('pt-BR');
}

export default function FinancialKpiCard({
  label,
  value,
  icon,
  tooltip,
  subtitle,
  format = 'currency',
  accent = 'lime',
  onHelpClick,
  testId,
}: FinancialKpiCardProps) {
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

  return (
    <div
      className="kpi-card group text-ink overflow-visible"
      data-testid={testId}
      title={tooltip}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-brass-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onHelpClick(); }}
        className="absolute top-3 right-3 z-10 p-1 rounded-lg text-ink-muted hover:text-brass-500 hover:bg-brass-500/10 transition-colors"
        aria-label={`Como chegamos em ${label}?`}
        data-testid={testId ? `${testId}-help` : undefined}
      >
        <HelpCircle size={16} />
      </button>

      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${accentStyles[accent]}`}>
        {icon}
      </div>

      <div className="mt-3 min-w-0 pr-6">
        <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold leading-snug">{label}</p>
        <p className="text-2xl font-mono font-bold text-ink mt-1.5 tabular-nums leading-tight">
          <span ref={ref} className="text-ink">{formatValue(value, format)}</span>
        </p>
        {subtitle && <p className="text-[10px] text-ink-muted mt-1 leading-snug">{subtitle}</p>}
      </div>

      <div
        role="tooltip"
        className="pointer-events-none absolute left-3 right-3 bottom-full mb-2 z-20 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 transition-all duration-200"
      >
        <div className="rounded-lg border border-accent-gray bg-paper shadow-panel px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
          {tooltip}
        </div>
      </div>
    </div>
  );
}
