import { AlertTriangle } from 'lucide-react';
import {
  AppNotification,
  getNotificationPriority,
  isAcknowledgeableNotification,
  isOsProntaFaturarNotification,
  navigateToNotification,
} from '../lib/notifications';

interface UrgentAlertsBannerProps {
  items: AppNotification[];
  onNavigate: (module: string) => void;
  /** Abre o modal de pendências (em vez de navegar direto). */
  onOpenModal?: () => void;
  onAcknowledge?: (notification: AppNotification) => void;
}

function bannerSummary(items: AppNotification[]): string {
  const counts = {
    liberarGestor: items.filter((n) => n.type === 'orcamento_aprovado').length,
    iniciarCred: items.filter((n) => n.type === 'os_liberada_execucao').length,
    faturar: items.filter((n) => isOsProntaFaturarNotification(n)).length,
    newOs: items.filter((n) => n.type === 'os_aberta' || n.type === 'os_encaminhada').length,
    quotes: items.filter((n) => n.type === 'orcamento_enviado').length,
  };
  const parts: string[] = [];
  if (counts.newOs) parts.push(`${counts.newOs} chamado${counts.newOs > 1 ? 's' : ''} novo${counts.newOs > 1 ? 's' : ''}`);
  if (counts.liberarGestor) parts.push(`${counts.liberarGestor} para liberar`);
  if (counts.iniciarCred) {
    parts.push(
      counts.iniciarCred === 1
        ? '1 liberada para execução'
        : `${counts.iniciarCred} liberadas para execução`,
    );
  }
  if (counts.faturar) {
    parts.push(
      counts.faturar === 1
        ? '1 para enviar NF e faturar'
        : `${counts.faturar} para enviar NF e faturar`,
    );
  }
  if (counts.quotes) parts.push(`${counts.quotes} cotação${counts.quotes > 1 ? 'ões' : ''} aguardando cliente`);
  if (parts.length > 0) return parts.join(' · ');
  return `${items.length} pendência${items.length > 1 ? 's' : ''}`;
}

export default function UrgentAlertsBanner({ items, onNavigate, onOpenModal, onAcknowledge }: UrgentAlertsBannerProps) {
  if (items.length === 0) return null;

  const hasCritical = items.some((n) => getNotificationPriority(n) === 'critical');
  const primary = items[0];

  const tickerText = items
    .map((n) => `${n.title} — ${n.message}`)
    .join('   •   ');
  const summary = bannerSummary(items);

  return (
    <div
      data-testid="urgent-alerts-banner"
      className={`relative overflow-hidden shrink-0 border-b text-white ${
        hasCritical
          ? 'bg-signal-red-600 border-signal-red-700'
          : 'bg-accent-orange border-accent-orange'
      }`}
    >
      <div className="flex items-stretch min-h-[36px]">
        <div className={`flex items-center gap-2 px-3 shrink-0 font-semibold text-xs uppercase tracking-wide ${
          hasCritical ? 'bg-signal-red-700/80' : 'bg-black/15'
        }`}>
          <AlertTriangle size={16} className="shrink-0 animate-pulse" />
          <span className="hidden sm:inline">Pendência{items.length > 1 ? 's' : ''}</span>
          <span className="hidden md:inline text-[10px] font-normal normal-case opacity-90 ml-1">({summary})</span>
          <span className="sm:hidden">!</span>
        </div>

        <div className="flex-1 overflow-hidden flex items-center py-1.5">
          <div className="urgent-marquee-track flex whitespace-nowrap text-sm font-medium">
            <span className="px-4">{tickerText}</span>
            <span className="px-4" aria-hidden="true">{tickerText}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 shrink-0">
          {isAcknowledgeableNotification(primary) && onAcknowledge && (
            <button
              type="button"
              data-testid="urgent-banner-acknowledge"
              onClick={() => onAcknowledge(primary)}
              className="text-xs font-bold px-3 py-1 rounded-md transition-colors border border-white/80 text-white hover:bg-white/15"
            >
              Ciente
            </button>
          )}
          <button
            type="button"
            data-testid="urgent-banner-resolve"
            onClick={() => (onOpenModal ? onOpenModal() : navigateToNotification(primary, onNavigate))}
            className={`text-xs font-bold px-3 py-1 rounded-md transition-colors ${
              hasCritical
                ? 'bg-white text-signal-red-600 hover:bg-red-50'
                : 'bg-white text-accent-orange hover:bg-fog-100'
            }`}
          >
            Resolver agora
          </button>
        </div>
      </div>
    </div>
  );
}
