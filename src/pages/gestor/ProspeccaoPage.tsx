import { useEffect, useState } from 'react';
import { FlaskConical, Inbox, ListChecks, Megaphone, Settings, Users } from 'lucide-react';
import ProspeccaoLeadsTab from '../../components/prospeccao/ProspeccaoLeadsTab';
import ProspeccaoCampaignsTab from '../../components/prospeccao/ProspeccaoCampaignsTab';
import ProspeccaoInboxTab from '../../components/prospeccao/ProspeccaoInboxTab';
import ProspeccaoApprovalTab from '../../components/prospeccao/ProspeccaoApprovalTab';
import ProspeccaoSettingsPanel from '../../components/prospeccao/ProspeccaoSettingsPanel';
import ProspeccaoSandboxTab from '../../components/prospeccao/ProspeccaoSandboxTab';
import { consumeOpenProspeccaoLeadId } from '../../contexts/NavigationContext';

type Tab = 'leads' | 'campanhas' | 'inbox' | 'aprovacao' | 'sandbox' | 'config';

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'campanhas', label: 'Campanhas', icon: Megaphone },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'aprovacao', label: 'Fila de aprovação', icon: ListChecks },
  { id: 'sandbox', label: 'Sandbox', icon: FlaskConical },
  { id: 'config', label: 'Configurações', icon: Settings },
];

export default function ProspeccaoPage() {
  const [tab, setTab] = useState<Tab>('leads');
  const [focusLeadId, setFocusLeadId] = useState<string | null>(null);

  useEffect(() => {
    const leadId = consumeOpenProspeccaoLeadId();
    if (leadId) {
      setFocusLeadId(leadId);
      setTab('inbox');
    }
  }, []);

  return (
    <div className="p-6 space-y-6" data-testid="prospeccao-page">
      <div>
        <h1 className="text-2xl font-bold text-ink">Prospecção</h1>
        <p className="text-ink-muted text-sm mt-0.5">
          Importe a base, converse por e-mail e WhatsApp e libere o cadastro só depois da avaliação.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seções de prospecção">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`prospeccao-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'border-brass-500 bg-brass-500/10 text-brass-500'
                  : 'border-accent-gray bg-paper text-ink-muted hover:border-brass-500/40'
              }`}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'leads' && <ProspeccaoLeadsTab />}
      {tab === 'campanhas' && <ProspeccaoCampaignsTab />}
      {tab === 'inbox' && <ProspeccaoInboxTab initialLeadId={focusLeadId} />}
      {tab === 'aprovacao' && <ProspeccaoApprovalTab />}
      {tab === 'sandbox' && <ProspeccaoSandboxTab />}
      {tab === 'config' && <ProspeccaoSettingsPanel />}
    </div>
  );
}
