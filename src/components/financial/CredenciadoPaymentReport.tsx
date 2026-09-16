import { Fragment } from 'react';
import { ChevronDown, FileText } from 'lucide-react';
import { formatCurrency, getOsStatusLabel, OS_STATUS_COLORS } from '../../lib/utils';
import {
  DEFAULT_CADASTRO_FEE,
  formatISODateBR,
  osLineFinance,
  type MonthlySettlement,
  type SettlementTotals,
} from '../../lib/credenciado-finance';
import HorizontalScrollArea from '../ui/HorizontalScrollArea';
import type { ServiceOrder } from '../../types';

type OsRow = ServiceOrder & {
  clients?: { razao_social: string };
};

function moneyCell(value: number, deduct = false) {
  if (deduct && value > 0) {
    return <span className="text-accent-orange">− {formatCurrency(value)}</span>;
  }
  return formatCurrency(value);
}

interface CredenciadoPaymentReportProps {
  credName: string;
  credCnpj?: string | null;
  cadastroFee: number;
  feePct: number;
  withholdingPct: number;
  simplesNacional: boolean;
  rows: MonthlySettlement[];
  totals: SettlementTotals;
  ordersByPeriod: Record<string, OsRow[]>;
  expandedKey: string | null;
  onToggle: (periodKey: string) => void;
}

export default function CredenciadoPaymentReport({
  credName,
  credCnpj,
  cadastroFee,
  feePct,
  withholdingPct,
  simplesNacional,
  rows,
  totals,
  ordersByPeriod,
  expandedKey,
  onToggle,
}: CredenciadoPaymentReportProps) {
  const cadastroLabel = formatCurrency(cadastroFee || DEFAULT_CADASTRO_FEE);

  return (
    <div className="card overflow-hidden" data-testid="credenciado-pagamentos-tabela">
      <div className="px-5 py-4 border-b border-steel-600/20 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText size={16} className="text-brass-500" />
            <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-fog-100">
              Pagamentos do estabelecimento
            </h2>
          </div>
          <p className="text-xs text-steel-400 mt-1">
            {credName}
            {credCnpj ? ` · CNPJ ${credCnpj}` : ''}
          </p>
          <p className="text-[11px] text-steel-500 mt-1.5 max-w-3xl leading-relaxed">
            A manutenção de cadastro ({cadastroLabel}) entra <strong className="text-steel-400">1 vez no mês em que houver serviço faturado</strong>.
            Se não houver OS na competência, a taxa não é cobrada e <strong className="text-steel-400">não acumula</strong> — não é assinatura.
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-steel-500">Líquido a receber</p>
          <p className="text-xl font-bold text-fog-100 font-mono">{formatCurrency(totals.net)}</p>
          <p className="text-[11px] text-steel-500 mt-0.5">
            Bruto {formatCurrency(totals.gross)} · Descontos {formatCurrency(totals.discounts)}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-steel-500">
          Nenhum pagamento no período. A competência só aparece quando houver OS faturada, em validação ou paga.
        </p>
      ) : (
        <HorizontalScrollArea>
          <table className="w-full min-w-[1280px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/60 border-b border-steel-600/20">
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase w-8" />
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Código</th>
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Parc.</th>
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Início</th>
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Fim</th>
                <th className="text-left px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Previsão pgto</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Valor bruto</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Taxa ADM</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Total após taxa</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Retenção</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Manut. cadastro</th>
                <th className="text-right px-3 py-3 text-[10px] font-semibold text-steel-400 uppercase">Líquido a receber</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const open = expandedKey === row.periodKey;
                const detail = ordersByPeriod[row.periodKey] ?? [];
                return (
                  <Fragment key={row.periodKey}>
                    <tr
                      className="table-row-hover cursor-pointer"
                      onClick={() => onToggle(row.periodKey)}
                    >
                      <td className="px-3 py-3">
                        <ChevronDown
                          size={14}
                          className={`text-steel-500 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono text-xs text-brass-500 font-semibold">{row.invoiceCode}</p>
                        <p className="text-[10px] text-steel-500">{row.osCount} OS · {row.periodLabel}</p>
                      </td>
                      <td className="px-3 py-3 text-steel-400">{row.parcel}</td>
                      <td className="px-3 py-3 text-steel-400 text-xs whitespace-nowrap">{formatISODateBR(row.startDate)}</td>
                      <td className="px-3 py-3 text-steel-400 text-xs whitespace-nowrap">{formatISODateBR(row.endDate)}</td>
                      <td className="px-3 py-3 text-fog-100 text-xs font-mono whitespace-nowrap">{formatISODateBR(row.paymentDue)}</td>
                      <td className="px-3 py-3 text-right font-mono text-fog-100">{formatCurrency(row.gross)}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs">
                        <p className="text-steel-400">{row.feePct.toLocaleString('pt-BR')}%</p>
                        <p>{moneyCell(row.fee, true)}</p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-fog-100">{formatCurrency(row.afterFee)}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs">
                        {simplesNacional ? (
                          <p className="text-steel-400">Isento</p>
                        ) : (
                          <>
                            <p className="text-steel-400">{row.withholdingPct.toLocaleString('pt-BR')}%</p>
                            <p>{moneyCell(row.withholding, true)}</p>
                          </>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs">
                        {row.cadastro > 0 ? moneyCell(row.cadastro, true) : (
                          <span className="text-steel-500">{formatCurrency(0)}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-fog-100">
                        {formatCurrency(row.net)}
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-navy-900/40">
                        <td colSpan={12} className="px-4 py-3">
                          <p className="text-[10px] uppercase tracking-wider text-steel-500 mb-2">
                            OS da competência {row.periodLabel}
                            {row.invoiceNumbers.length > 0 ? ` · NF ${row.invoiceNumbers.join(', ')}` : ''}
                          </p>
                          <div className="rounded-lg border border-steel-600/20 overflow-hidden">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="bg-navy-800/80 text-steel-400">
                                  <th className="text-left px-3 py-2 font-semibold">OS</th>
                                  <th className="text-left px-3 py-2 font-semibold">Cliente</th>
                                  <th className="text-left px-3 py-2 font-semibold">Serviço</th>
                                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                                  <th className="text-left px-3 py-2 font-semibold">NF</th>
                                  <th className="text-right px-3 py-2 font-semibold">Bruto</th>
                                  <th className="text-right px-3 py-2 font-semibold">Taxa</th>
                                  <th className="text-right px-3 py-2 font-semibold">Retenção</th>
                                  <th className="text-right px-3 py-2 font-semibold">Líquido OS</th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.map((os) => {
                                  const line = osLineFinance(
                                    os.approved_value ?? 0,
                                    feePct,
                                    withholdingPct,
                                    simplesNacional,
                                  );
                                  return (
                                    <tr key={os.id} className="border-t border-steel-600/15">
                                      <td className="px-3 py-2 os-ref">{os.os_number}</td>
                                      <td className="px-3 py-2 text-steel-400">{os.clients?.razao_social ?? '—'}</td>
                                      <td className="px-3 py-2 text-fog-200 max-w-xs truncate">{os.title}</td>
                                      <td className="px-3 py-2">
                                        <span className={`badge ${OS_STATUS_COLORS[os.status] ?? ''}`}>
                                          {getOsStatusLabel(os.status, 'credenciado')}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-steel-400">{os.invoice_number ?? '—'}</td>
                                      <td className="px-3 py-2 text-right font-mono">{formatCurrency(line.gross)}</td>
                                      <td className="px-3 py-2 text-right font-mono">{moneyCell(line.fee, true)}</td>
                                      <td className="px-3 py-2 text-right font-mono">
                                        {simplesNacional ? 'Isento' : moneyCell(line.withholding, true)}
                                      </td>
                                      <td className="px-3 py-2 text-right font-mono text-fog-100">{formatCurrency(line.net)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          <p className="text-[11px] text-steel-500 mt-2">
                            O líquido da OS ainda não desconta a manutenção de cadastro — ela entra uma vez na linha da competência, acima.
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-navy-800/80 border-t border-steel-600/30 font-semibold">
                <td className="px-3 py-3 text-[10px] uppercase tracking-wider text-steel-400" colSpan={6}>
                  Totalizador
                </td>
                <td className="px-3 py-3 text-right font-mono text-fog-100">{formatCurrency(totals.gross)}</td>
                <td className="px-3 py-3 text-right font-mono">{moneyCell(totals.fee, true)}</td>
                <td className="px-3 py-3 text-right font-mono text-fog-100">{formatCurrency(totals.afterFee)}</td>
                <td className="px-3 py-3 text-right font-mono">
                  {simplesNacional ? 'Isento' : moneyCell(totals.withholding, true)}
                </td>
                <td className="px-3 py-3 text-right font-mono">{moneyCell(totals.cadastro, true)}</td>
                <td className="px-3 py-3 text-right font-mono text-fog-100">{formatCurrency(totals.net)}</td>
              </tr>
            </tfoot>
          </table>
        </HorizontalScrollArea>
      )}
    </div>
  );
}
