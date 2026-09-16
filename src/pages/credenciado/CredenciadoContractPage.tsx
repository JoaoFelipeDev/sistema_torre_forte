import { useEffect, useState } from 'react';
import { CheckCircle, FileText, Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Credenciado, CredenciadoDocCategory } from '../../types';
import CredenciadoAttachmentsPanel from '../../components/credenciados/CredenciadoAttachmentsPanel';
import { formatCurrency, formatDatetime } from '../../lib/utils';
import { DEFAULT_TAX_WITHHOLDING_PERCENT } from '../../lib/credenciado-finance';
import { toast } from '../../lib/toast';
import { useConfirm } from '../../components/ConfirmDialog';

const CONTRACT_DOC_CATEGORIES: CredenciadoDocCategory[] = ['contrato', 'termo_adesao'];

export default function CredenciadoContractPage() {
  const { profile } = useAuth();
  const { confirm } = useConfirm();
  const [cred, setCred] = useState<Credenciado | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [bank, setBank] = useState({
    phone: '',
    contact_name: '',
    email: '',
    address: '',
    city: '',
    state: '',
    payment_methods: '',
    pix_key: '',
    bank_name: '',
    bank_agency: '',
    bank_account: '',
    bank_account_type: '',
  });

  useEffect(() => {
    if (!profile?.credenciado_id) {
      setLoading(false);
      return;
    }
    void load();
  }, [profile?.credenciado_id]);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from('credenciados')
      .select('*')
      .eq('id', profile!.credenciado_id!)
      .maybeSingle();
    const row = (data as Credenciado | null) ?? null;
    setCred(row);
    if (row) {
      setBank({
        phone: row.phone ?? '',
        contact_name: row.contact_name ?? '',
        email: row.email ?? '',
        address: row.address ?? '',
        city: row.city ?? '',
        state: row.state ?? '',
        payment_methods: row.payment_methods ?? '',
        pix_key: row.pix_key ?? '',
        bank_name: row.bank_name ?? '',
        bank_agency: row.bank_agency ?? '',
        bank_account: row.bank_account ?? '',
        bank_account_type: row.bank_account_type ?? '',
      });
    }
    setLoading(false);
  }

  async function handleSaveBank() {
    setSaving(true);
    const { error } = await supabase.rpc('update_own_credenciado_profile', { p_patch: bank });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Dados de contato e pagamento atualizados.');
    void load();
  }

  async function handleAccept() {
    const ok = await confirm({
      title: 'Aceitar contrato e termo',
      description: 'Confirmo que li o contrato e o termo de adesão e aceito as condições (taxa, prazo e manutenção de cadastro).',
      confirmLabel: 'Aceitar',
    });
    if (!ok) return;
    setAccepting(true);
    const { error } = await supabase.rpc('accept_credenciado_agreement');
    setAccepting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Aceite registrado.');
    void load();
  }

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  if (loading || !cred) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <Loader2 className="animate-spin text-brass-500" />
      </div>
    );
  }

  const fee = cred.torre_fee_percent ?? 0;
  const days = cred.payment_days_after_close ?? 45;
  const cadastro = cred.cadastro_fee ?? 0;
  const partsDisc = cred.parts_discount_percent ?? 0;
  const servicesDisc = cred.services_discount_percent ?? 0;
  const simplesNacional = cred.simples_nacional === true;
  const withholdingPct = cred.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT;

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-brass-500/15 rounded-xl flex items-center justify-center">
          <FileText size={20} className="text-brass-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Contrato da oficina</h1>
          <p className="text-steel-400 text-sm mt-0.5">{cred.razao_social}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400">Desconto Gestor × Credenciado</p>
          <p className="text-xl font-bold text-fog-100 mt-1">{fee.toLocaleString('pt-BR')}%</p>
          <p className="text-[11px] text-steel-500 mt-1">Sobre o valor aprovado da OS.</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400">Prazo após fechamento</p>
          <p className="text-xl font-bold text-fog-100 mt-1">{days} dias</p>
          <p className="text-[11px] text-steel-500 mt-1">NF no mês fecha no último dia; o prazo começa daí.</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400">Manutenção de cadastro</p>
          <p className="text-xl font-bold text-fog-100 mt-1">{formatCurrency(cadastro)}</p>
          <p className="text-[11px] text-steel-500 mt-1">1× no mês com serviço faturado. Sem movimento, não cobra e não acumula.</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400">Retenção impostos federais</p>
          {simplesNacional ? (
            <>
              <p className="text-xl font-bold text-fog-100 mt-1">Isento</p>
              <p className="text-[11px] text-steel-500 mt-1">Optante pelo Simples Nacional.</p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold text-fog-100 mt-1">{withholdingPct.toLocaleString('pt-BR')}%</p>
              <p className="text-[11px] text-steel-500 mt-1">IR, PIS, COFINS e CSLL sobre o valor aprovado.</p>
            </>
          )}
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400">Desconto peças</p>
          <p className="text-xl font-bold text-fog-100 mt-1">{partsDisc.toLocaleString('pt-BR')}%</p>
          <p className="text-[11px] text-steel-500 mt-1">Fallback da oficina quando o contrato do cliente não define o desconto.</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400">Desconto serviços / M.O.</p>
          <p className="text-xl font-bold text-fog-100 mt-1">{servicesDisc.toLocaleString('pt-BR')}%</p>
          <p className="text-[11px] text-steel-500 mt-1">Fallback da oficina quando o contrato do cliente não define o desconto.</p>
        </div>
      </div>

      <div className="card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-fog-200">Aceite digital</h2>
            {cred.agreement_accepted_at ? (
              <p className="text-sm text-emerald-400 mt-1 flex items-center gap-1.5">
                <CheckCircle size={15} />
                Aceito em {formatDatetime(cred.agreement_accepted_at)}
              </p>
            ) : (
              <p className="text-sm text-accent-orange mt-1">Pendente — leia o contrato e o termo abaixo e confirme.</p>
            )}
          </div>
          {!cred.agreement_accepted_at && (
            <button type="button" onClick={() => void handleAccept()} disabled={accepting} className="btn-primary gap-2">
              {accepting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
              Aceitar contrato e termo
            </button>
          )}
        </div>
        <CredenciadoAttachmentsPanel
          credenciadoId={cred.id}
          categories={CONTRACT_DOC_CATEGORIES}
        />
      </div>

      <div className="card p-5 space-y-4">
        <h2 className="text-sm font-semibold text-fog-200">Dados de contato e pagamento</h2>
        <p className="text-xs text-steel-500">A oficina pode completar PIX e dados bancários usados no documento formal da OS.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="form-label">Contato</label>
            <input className="form-input" value={bank.contact_name} onChange={(e) => setBank((p) => ({ ...p, contact_name: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Telefone</label>
            <input className="form-input" value={bank.phone} onChange={(e) => setBank((p) => ({ ...p, phone: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">E-mail</label>
            <input className="form-input" value={bank.email} onChange={(e) => setBank((p) => ({ ...p, email: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Meios de pagamento</label>
            <input className="form-input" value={bank.payment_methods} onChange={(e) => setBank((p) => ({ ...p, payment_methods: e.target.value }))} />
          </div>
          <div className="sm:col-span-2">
            <label className="form-label">Endereço</label>
            <input className="form-input" value={bank.address} onChange={(e) => setBank((p) => ({ ...p, address: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Cidade</label>
            <input className="form-input" value={bank.city} onChange={(e) => setBank((p) => ({ ...p, city: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">UF</label>
            <input className="form-input" value={bank.state} onChange={(e) => setBank((p) => ({ ...p, state: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Chave PIX</label>
            <input className="form-input" value={bank.pix_key} onChange={(e) => setBank((p) => ({ ...p, pix_key: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Banco</label>
            <input className="form-input" value={bank.bank_name} onChange={(e) => setBank((p) => ({ ...p, bank_name: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Agência</label>
            <input className="form-input" value={bank.bank_agency} onChange={(e) => setBank((p) => ({ ...p, bank_agency: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Conta</label>
            <input className="form-input" value={bank.bank_account} onChange={(e) => setBank((p) => ({ ...p, bank_account: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Tipo de conta</label>
            <input className="form-input" value={bank.bank_account_type} onChange={(e) => setBank((p) => ({ ...p, bank_account_type: e.target.value }))} placeholder="Corrente / Poupança" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={() => void handleSaveBank()} disabled={saving} className="btn-primary gap-2">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Salvar dados
          </button>
        </div>
      </div>
    </div>
  );
}
