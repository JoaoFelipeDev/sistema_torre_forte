import { useRef, useState } from 'react';
import { FileUp, Loader2, Search } from 'lucide-react';
import { formatCnpj, lookupCnpj, onlyDigits, type CnpjCompany } from '../lib/cnpj';
import { toast } from '../lib/toast';

interface CnpjLookupFieldProps {
  value: string;
  onChange: (cnpj: string) => void;
  onFound: (company: CnpjCompany) => void;
}

const EMPTY_COMPANY: CnpjCompany = {
  cnpj: '',
  razaoSocial: '',
  nomeFantasia: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  contactName: '',
  situacaoCadastral: '',
};

export default function CnpjLookupField({ value, onChange, onFound }: CnpjLookupFieldProps) {
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const lastAutoLookup = useRef('');
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  async function handlePdfFile(file: File) {
    setImporting(true);
    try {
      // Lazy-load: pdfjs-dist é pesado e só é necessário quando o usuário importa um PDF.
      const { parseCnpjCardPdf } = await import('../lib/cnpj-pdf');
      const { company } = await parseCnpjCardPdf(file);
      const fromPdf: CnpjCompany = { ...EMPTY_COMPANY, ...company };
      lastAutoLookup.current = onlyDigits(company.cnpj);
      onChange(company.cnpj);
      onFound(fromPdf);
      toast.success(`Cartão CNPJ lido: ${fromPdf.razaoSocial || fromPdf.cnpj}`);

      // Enriquece com a consulta online (e-mail, contato) sem sobrescrever o que o PDF trouxe.
      try {
        const online = await lookupCnpj(company.cnpj);
        const merged = { ...fromPdf };
        (Object.keys(online) as (keyof CnpjCompany)[]).forEach((key) => {
          if (!merged[key] && online[key]) merged[key] = online[key];
        });
        merged.email = online.email || merged.email;
        merged.contactName = online.contactName || merged.contactName;
        merged.situacaoCadastral = online.situacaoCadastral || merged.situacaoCadastral;
        onFound(merged);
      } catch {
        // Sem internet ou API indisponível: os dados do PDF já estão preenchidos.
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao ler o PDF.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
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
          disabled={loading || importing || onlyDigits(value).length !== 14}
          className="btn-secondary shrink-0 px-3"
          title="Buscar dados na Receita Federal"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          <span className="hidden sm:inline">{loading ? 'Buscando...' : 'Buscar'}</span>
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing || loading}
          className="btn-secondary shrink-0 px-3"
          title="Importar cartão CNPJ em PDF (comprovante da Receita Federal)"
        >
          {importing ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />}
          <span className="hidden sm:inline">{importing ? 'Lendo...' : 'Cartão PDF'}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handlePdfFile(file);
          }}
        />
      </div>
      <p className="text-[11px] text-steel-500 mt-1">
        Informe o CNPJ para buscar na Receita Federal ou importe o cartão CNPJ em PDF para preencher automaticamente.
      </p>
    </div>
  );
}
