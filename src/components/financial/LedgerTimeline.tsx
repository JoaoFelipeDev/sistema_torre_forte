import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FinancialTransaction } from '../../types';
import { formatCurrency, formatDatetime } from '../../lib/utils';
import { FINANCIAL_TRANSACTION_COLORS, FINANCIAL_TRANSACTION_LABELS } from '../../lib/finance';
import { useReducedMotion } from '../../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface LedgerTimelineProps {
  transactions: FinancialTransaction[];
  loading?: boolean;
}

export default function LedgerTimeline({ transactions, loading }: LedgerTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced || !containerRef.current || transactions.length === 0) return;

    const items = containerRef.current.querySelectorAll('.ledger-item');
    gsap.fromTo(
      items,
      { opacity: 0, x: -20 },
      {
        opacity: 1,
        x: 0,
        duration: 0.4,
        stagger: 0.08,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 85%',
        },
      }
    );

    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, [transactions, reduced]);

  if (loading) {
    return (
      <div className="panel p-8 flex justify-center">
        <div className="w-6 h-6 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="panel p-8 text-center">
        <p className="text-steel-600 text-sm">Nenhuma movimentação registrada ainda.</p>
        <p className="text-steel-600/60 text-xs mt-1">Aprovações e transições de OS aparecerão aqui.</p>
      </div>
    );
  }

  return (
    <div className="panel p-5" ref={containerRef}>
      <h3 className="text-sm font-display font-semibold text-navy-950 mb-4 uppercase tracking-wide">
        Histórico de Movimentações
      </h3>
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {transactions.map((tx) => (
          <div
            key={tx.id}
            className={`ledger-item flex items-center justify-between gap-4 p-3 rounded-lg border ${FINANCIAL_TRANSACTION_COLORS[tx.transaction_type] ?? 'border-steel-600/20'}`}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-navy-950">
                {FINANCIAL_TRANSACTION_LABELS[tx.transaction_type] ?? tx.transaction_type}
              </p>
              <p className="text-xs text-steel-600">{formatDatetime(tx.created_at)}</p>
              {tx.notes && <p className="text-xs text-steel-600/80 mt-0.5 truncate">{tx.notes}</p>}
            </div>
            <div className="text-right flex-shrink-0">
              <p className="font-mono font-bold text-sm">{formatCurrency(tx.amount)}</p>
              <p className="text-[10px] text-steel-600 font-mono">
                {formatCurrency(tx.balance_before)} → {formatCurrency(tx.balance_after)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
