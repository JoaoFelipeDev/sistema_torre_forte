import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  AppNotification,
  countUnreadNotifications,
  fetchNotifications,
  getNotificationPriority,
  isActionRequiredNotification,
  markAllNotificationsRead,
  markNotificationRead,
  navigateToNotification,
} from '../lib/notifications';
import { formatDatetime } from '../lib/utils';

interface NotificationBellProps {
  onNavigate?: (module: string) => void;
}

const TYPE_LABELS: Record<string, string> = {
  orcamento_aprovado: 'Orçamento aprovado',
  orcamento_reprovado: 'Orçamento reprovado',
  orcamento_enviado: 'Orçamento enviado',
  os_aberta: 'OS aberta',
  os_encaminhada: 'OS encaminhada',
  os_liberada_execucao: 'Liberada para execução',
  os_concluida: 'Serviço concluído',
  os_faturada: 'OS faturada',
  os_paga: 'Pagamento registrado',
  preventiva_vencendo: 'Preventiva vencendo',
  abastecimento: 'Abastecimento',
  contrato_alerta: 'Contrato no limite',
  os_atualizada: 'OS atualizada',
};

const TYPE_COLORS: Record<string, string> = {
  orcamento_aprovado: 'bg-signal-green-600/10 text-signal-green-600',
  orcamento_reprovado: 'bg-signal-red-600/10 text-signal-red-600',
  orcamento_enviado: 'bg-brass-500/10 text-brass-500',
  os_aberta: 'bg-orange-500/15 text-orange-400',
  os_encaminhada: 'bg-brass-500/15 text-brass-500',
  os_liberada_execucao: 'bg-accent-orange/15 text-accent-orange',
  os_concluida: 'bg-signal-green-600/10 text-signal-green-600',
  os_faturada: 'bg-purple-500/10 text-purple-400',
  os_paga: 'bg-emerald-500/10 text-emerald-400',
  preventiva_vencendo: 'bg-accent-orange/15 text-accent-orange',
  abastecimento: 'bg-chart-5/10 text-brass-500',
  contrato_alerta: 'bg-signal-red-600/10 text-signal-red-600',
  os_atualizada: 'bg-steel-600/10 text-steel-600',
};

export default function NotificationBell({ onNavigate }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  async function load() {
    const [list, count] = await Promise.all([fetchNotifications(), countUnreadNotifications()]);
    setItems(list);
    setUnread(count);
  }

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 30000);
    const onUpdate = () => void load();
    window.addEventListener('notifications-updated', onUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('notifications-updated', onUpdate);
    };
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  async function handleClick(n: AppNotification) {
    if (!n.read_at && !isActionRequiredNotification(n)) {
      await markNotificationRead(n.id);
      setUnread((u) => Math.max(0, u - 1));
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, read_at: new Date().toISOString() } : i)));
    }
    if (onNavigate) {
      navigateToNotification(n, onNavigate);
      setOpen(false);
    }
  }

  async function handleMarkAll() {
    await markAllNotificationsRead();
    setItems((prev) => {
      const next = prev.map((i) => (
        isActionRequiredNotification(i) ? i : { ...i, read_at: i.read_at ?? new Date().toISOString() }
      ));
      setUnread(next.filter((i) => !i.read_at).length);
      return next;
    });
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => { setOpen(!open); if (!open) load(); }}
        className="relative p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-canvas transition-colors"
        aria-label="Notificações"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-signal-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-paper border border-accent-gray rounded-xl shadow-panel z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-accent-gray bg-canvas">
            <p className="text-sm font-display font-semibold text-fog-100">Notificações</p>
            {items.some((i) => !i.read_at && !isActionRequiredNotification(i)) && (
              <button type="button" onClick={handleMarkAll} className="text-xs text-brass-500 hover:text-brass-400 flex items-center gap-1">
                <CheckCheck size={14} /> Marcar todas
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-steel-600">Nenhuma notificação.</p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleClick(n)}
                  className={`w-full text-left px-4 py-3 border-b border-steel-600/5 hover:bg-navy-800 transition-colors ${!n.read_at ? 'bg-brass-500/5' : ''}`}
                >
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 shrink-0 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${TYPE_COLORS[n.type] ?? 'bg-navy-800 text-steel-400'}`}>
                      {TYPE_LABELS[n.type] ?? n.type.replace(/_/g, ' ')}
                    </span>
                    {!n.read_at && getNotificationPriority(n) === 'critical' && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-signal-red-600 text-white shrink-0">
                        Urgente
                      </span>
                    )}
                    {!n.read_at && getNotificationPriority(n) === 'warning' && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-accent-orange text-ink shrink-0">
                        Atenção
                      </span>
                    )}
                    {!n.read_at && getNotificationPriority(n) === 'normal' && (
                      <span className="w-2 h-2 rounded-full bg-brass-500 shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-fog-100 mt-1">{n.title}</p>
                  <p className="text-xs text-steel-600 mt-0.5 line-clamp-2">{n.message}</p>
                  <p className="text-[10px] text-steel-600 mt-1">{formatDatetime(n.created_at)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
