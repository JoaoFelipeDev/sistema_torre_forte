import { useEffect, useRef } from 'react';
import { animate } from 'animejs';
import { formatCurrency } from '../../lib/utils';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface AnimatedCurrencyProps {
  value: number;
  className?: string;
  duration?: number;
}

export default function AnimatedCurrency({ value, className = '', duration = 800 }: AnimatedCurrencyProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const prev = useRef(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (reduced) {
      el.textContent = formatCurrency(value);
      prev.current = value;
      return;
    }

    const from = prev.current;
    const obj = { val: from };
    animate(obj, {
      val: value,
      duration,
      ease: 'outExpo',
      onUpdate: () => {
        if (el) el.textContent = formatCurrency(obj.val);
      },
      onComplete: () => {
        prev.current = value;
      },
    });
  }, [value, duration, reduced]);

  return (
    <span ref={ref} className={`font-mono tabular-nums ${className}`}>
      {formatCurrency(value)}
    </span>
  );
}
