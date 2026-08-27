import { AlertTriangle, X } from 'lucide-react';
import { AppNotification, getNotificationPriority, isAcknowledgeableNotification, navigateToNotification } from '../lib/notifications';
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
  if (!open || items.length === 0) return null;

  const primary = items[0];
  const isCritical = getNotificationPriority(primary) === 'critical';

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
      <div className={`relative w-full max-w-md rounded-2xl shadow-panel border-2 overflow-hidden ${
        isCritical ? 'border-signal-red-600 bg-paper' : 'border-amber-500 bg-paper'
      }`}>
        <div className={`flex items-center gap-3 px-5 py-4 ${
          isCritical ? 'bg-signal-red-600 text-white' : 'bg-amber-500 text-amber-950'
        }`}>
          <AlertTriangle size={22} className="shrink-0 animate-pulse" />
          <div className="flex-1 min-w-0">
            <p className="font-display font-bold text-base">
              {isCritical ? 'Ação urgente necessária' : 'Pendência importante'}
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              {items.length === 1
                ? 'Resolva antes de continuar operando.'
                : `${items.length} pendências aguardando sua atenção.`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-black/10 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 max-h-64 overflow-y-auto">
          {items.slice(0, 5).map((n) => (
            <div
              key={n.id}
              className="rounded-lg border border-accent-gray bg-canvas px-3 py-2.5"
              data-testid={`urgent-modal-item-${n.id}`}
            >
              <button
                type="button"
                onClick={() => handleResolve(n)}
                className="w-full text-left hover:opacity-90 transition-opacity"
              >
                <p className="text-sm font-semibold text-ink">{n.title}</p>
                <p className="text-xs text-ink-muted mt-1">{n.message}</p>
                <p className="text-[10px] text-steel-500 mt-1">{formatDatetime(n.created_at)}</p>
              </button>
              {isAcknowledgeableNotification(n) && onAcknowledge && (
                <button
                  type="button"
                  onClick={() => handleAcknowledge(n)}
                  className="mt-2 text-xs font-semibold text-steel-500 hover:text-ink underline-offset-2 hover:underline"
                  data-testid={`urgent-modal-acknowledge-${n.id}`}
                >
                  Ciente — ignorar esta proposta recusada
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 px-5 py-4 border-t border-accent-gray bg-canvas">
          <button type="button" onClick={onClose} className="btn-secondary" data-testid="urgent-modal-dismiss">
            Continuar depois
          </button>
          {isAcknowledgeableNotification(primary) && onAcknowledge && (
            <button
              type="button"
              onClick={() => handleAcknowledge(primary)}
              className="btn-secondary"
              data-testid="urgent-modal-acknowledge-primary"
            >
              Ciente
            </button>
          )}
          <button
            type="button"
            onClick={() => handleResolve(primary)}
            className={isCritical ? 'btn-primary bg-signal-red-600 hover:bg-signal-red-700 border-signal-red-600' : 'btn-primary'}
            data-testid="urgent-modal-resolve"
          >
            Ir resolver
          </button>
        </div>
      </div>
    </div>
  );
}
