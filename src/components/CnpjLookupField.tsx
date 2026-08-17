import { useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { formatCnpj, lookupCnpj, onlyDigits, type CnpjCompany } from '../lib/cnpj';
import { toast } from '../lib/toast';

interface CnpjLookupFieldProps {
  value: string;
  onChange: (cnpj: string) => void;
  onFound: (company: CnpjCompany) => void;
}

export default function CnpjLookupField({ value, onChange, onFound }: CnpjLookupFieldProps) {
  const [loading, setLoading] = useState(false);
  const lastAutoLookup = useRef('');

  async function runLookup(raw: string, force: boolean) {
    const digits = onlyDigits(raw);
    if (digits.length !== 14) {
      if (force) toast.error('Informe um CNPJ com 14 dígitos.');
      return;
    }
    if (!force && lastAutoLookup.current === digits) return;

    setLoading(true);
    try {
      const company = await lookupCnpj(digits);
      lastAutoLookup.current = digits;
      onChange(company.cnpj);
      onFound(company);
      const extra = company.situacaoCadastral ? ` (${company.situacaoCadastral})` : '';
      toast.success(`Dados preenchidos: ${company.razaoSocial}${extra}`);
    } catch (err) {
      lastAutoLookup.current = digits;
      toast.error(err instanceof Error ? err.message : 'Falha ao consultar CNPJ.');
    } finally {
      setLoading(false);
    }
  }

  function handleChange(next: string) {
    const formatted = formatCnpj(next);
    onChange(formatted);
    if (onlyDigits(formatted).length === 14) {
      void runLookup(formatted, false);
    }
  }

  return (
    <div>
      <label className="form-label">CNPJ</label>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => void runLookup(value, false)}
          className="form-input font-mono"
          placeholder="00.000.000/0000-00"
          inputMode="numeric"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => void runLookup(value, true)}
          disabled={loading || onlyDigits(value).length !== 14}
          className="btn-secondary shrink-0 px-3"
          title="Buscar dados na Receita Federal"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          <span className="hidden sm:inline">{loading ? 'Buscando...' : 'Buscar'}</span>
        </button>
      </div>
      <p className="text-[11px] text-steel-500 mt-1">
        Ao informar o CNPJ, buscamos razão social, endereço e contato na Receita Federal.
      </p>
    </div>
  );
}
