import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import {
  AppNotification,
  URGENT_CATEGORY_META,
  getNotificationPriority,
  getUrgentResolveLabel,
  groupUrgentNotifications,
  isAcknowledgeableNotification,
  navigateToNotification,
} from '../lib/notifications';
import { formatDatetime } from '../lib/utils';

interface UrgentAlertModalProps {
  open: boolean;
  items: AppNotification[];
  onClose: () => void;
  onNavigate: (module: string) => void;
  onAcknowledge?: (notification: AppNotification) => void;
}

export default function UrgentAlertModal({
  open,
  items,
  onClose,
  onNavigate,
  onAcknowledge,
}: UrgentAlertModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) setSelectedId(null);
  }, [open, items]);

  if (!open || items.length === 0) return null;

  const groups = groupUrgentNotifications(items);
  const hasCritical = items.some((n) => getNotificationPriority(n) === 'critical');
  const hasRelease = items.some((n) => n.type === 'orcamento_aprovado');
  const headerUrgent = hasCritical || hasRelease;

  const resolveTarget = (selectedId ? items.find((n) => n.id === selectedId) : null) ?? items[0];
  const resolveLabel = selectedId ? getUrgentResolveLabel(resolveTarget) : 'Ir resolver';

  function handleResolve(n: AppNotification) {
    navigateToNotification(n, onNavigate);
    onClose();
  }

  function handleAcknowledge(n: AppNotification) {
    onAcknowledge?.(n);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" data-testid="urgent-alert-modal">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full max-w-lg rounded-2xl shadow-panel border-2 overflow-hidden ${
        headerUrgent ? 'border-signal-red-600/80 bg-paper' : 'border-amber-500 bg-paper'
      }`}>
        <div className={`flex items-center gap-3 px-5 py-4 ${
          headerUrgent
            ? 'bg-signal-red-600 text-white'
            : 'bg-amber-500 text-amber-950'
        }`}>
          <AlertTriangle size={22} className="shrink-0 animate-pulse text-inherit" />
          <div className="flex-1 min-w-0 text-inherit">
            <p className="font-display font-bold text-base text-inherit">
              {headerUrgent ? 'Pendências importantes' : 'Acompanhar pendências'}
            </p>
            <p className="text-xs mt-0.5 text-inherit opacity-90">
              {items.length === 1
                ? '1 item aguardando sua atenção.'
                : `${items.length} pendências aguardando sua atenção.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg transition-colors ${
              headerUrgent ? 'text-white hover:bg-white/15' : 'text-amber-950 hover:bg-black/10'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 max-h-[min(24rem,60vh)] overflow-y-auto bg-canvas">
          {groups.map(({ category, items: groupItems }) => {
            const meta = URGENT_CATEGORY_META[category];
            return (
              <section key={category} data-testid={`urgent-modal-group-${category}`}>
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-2 ${meta.labelClass}`}>
                  {meta.label}
                </p>
                <div className="space-y-2">
                  {groupItems.map((n) => {
                    const isSelected = selectedId === n.id;
                    return (
                      <div
                        key={n.id}
                        className={`rounded-xl px-3 py-2.5 transition-shadow ${meta.cardClass} ${
                          isSelected ? 'ring-2 ring-brass-500 shadow-sm' : 'hover:shadow-sm'
                        }`}
                        data-testid={`urgent-modal-item-${n.id}`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(n.id)}
                          className="w-full text-left"
                          aria-pressed={isSelected}
                        >
                          <p className="text-sm font-semibold text-ink leading-snug">{n.title}</p>
                          <p className="text-xs text-ink/85 mt-1 leading-relaxed">{n.message}</p>
                          <p className="text-[11px] text-steel-600 mt-1.5">{formatDatetime(n.created_at)}</p>
                        </button>
                        {isAcknowledgeableNotification(n) && onAcknowledge && (
                          <button
                            type="button"
                            onClick={() => handleAcknowledge(n)}
                            className="mt-2 text-xs font-semibold text-steel-600 hover:text-ink underline-offset-2 hover:underline"
                            data-testid={`urgent-modal-acknowledge-${n.id}`}
                          >
                            Ciente — ignorar esta proposta recusada
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 px-5 py-4 border-t border-accent-gray bg-paper">
          <button type="button" onClick={onClose} className="btn-secondary" data-testid="urgent-modal-dismiss">
            Continuar depois
          </button>
          {isAcknowledgeableNotification(resolveTarget) && onAcknowledge && selectedId && (
            <button
              type="button"
              onClick={() => handleAcknowledge(resolveTarget)}
              className="btn-secondary"
              data-testid="urgent-modal-acknowledge-primary"
            >
              Ciente
            </button>
          )}
          <button
            type="button"
            onClick={() => handleResolve(resolveTarget)}
            className={headerUrgent ? 'btn-primary bg-signal-red-600 hover:bg-signal-red-700 border-signal-red-600' : 'btn-primary'}
            data-testid="urgent-modal-resolve"
          >
            {resolveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
