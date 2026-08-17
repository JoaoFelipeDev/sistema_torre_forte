export interface CnpjCompany {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  contactName: string;
  situacaoCadastral: string;
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCnpj(value: string): string {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const calc = (base: string, factors: number[]) => {
    const sum = factors.reduce((acc, factor, i) => acc + Number(base[i]) * factor, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  const d1 = calc(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

function formatPhone(raw?: string | null): string {
  const d = onlyDigits(raw ?? '');
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  return (raw ?? '').trim();
}

function joinAddress(parts: {
  tipo?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
}): string {
  const street = [parts.tipo, parts.logradouro].filter(Boolean).join(' ').trim();
  const number = (parts.numero ?? '').trim();
  const complemento = (parts.complemento ?? '').trim();
  const bairro = (parts.bairro ?? '').trim();
  return [
    street && number ? `${street}, ${number}` : street || number,
    complemento,
    bairro,
  ].filter(Boolean).join(' — ');
}

interface BrasilApiCnpj {
  cnpj?: string;
  razao_social?: string;
  nome_fantasia?: string;
  email?: string | null;
  ddd_telefone_1?: string | null;
  descricao_tipo_logradouro?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  descricao_situacao_cadastral?: string | null;
  qsa?: { nome_socio?: string }[];
}

interface MinhaReceitaCnpj {
  cnpj?: string;
  razao_social?: string;
  nome?: string;
  nome_fantasia?: string;
  fantasia?: string;
  email?: string | null;
  ddd_telefone_1?: string | null;
  telefone?: string | null;
  descricao_tipo_logradouro?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  descricao_situacao_cadastral?: string | null;
  situacao?: string | null;
  qsa?: { nome_socio?: string; nome?: string }[];
}

function mapCompany(raw: MinhaReceitaCnpj, fallbackCnpj: string): CnpjCompany {
  const razao = (raw.razao_social || raw.nome || '').trim();
  const qsaName = raw.qsa?.[0]?.nome_socio || raw.qsa?.[0]?.nome || '';
  return {
    cnpj: formatCnpj(raw.cnpj || fallbackCnpj),
    razaoSocial: razao,
    nomeFantasia: (raw.nome_fantasia || raw.fantasia || '').trim(),
    email: (raw.email ?? '').trim(),
    phone: formatPhone(raw.ddd_telefone_1 || raw.telefone),
    address: joinAddress({
      tipo: raw.descricao_tipo_logradouro,
      logradouro: raw.logradouro,
      numero: raw.numero,
      complemento: raw.complemento,
      bairro: raw.bairro,
    }),
    city: (raw.municipio ?? '').trim(),
    state: (raw.uf ?? '').trim().toUpperCase().slice(0, 2),
    contactName: qsaName.trim(),
    situacaoCadastral: (raw.descricao_situacao_cadastral || raw.situacao || '').trim(),
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (res.status === 404) throw new Error('CNPJ não encontrado na Receita Federal.');
  if (res.status === 429) throw new Error('Muitas consultas em pouco tempo. Aguarde um instante e tente de novo.');
  if (!res.ok) throw new Error(`Consulta indisponível (${res.status}).`);
  return res.json();
}

export async function lookupCnpj(value: string): Promise<CnpjCompany> {
  const digits = onlyDigits(value);
  if (digits.length !== 14) {
    throw new Error('Informe um CNPJ com 14 dígitos.');
  }
  if (!isValidCnpj(digits)) {
    throw new Error('CNPJ inválido. Confira os dígitos e tente novamente.');
  }

  const sources = [
    `https://brasilapi.com.br/api/cnpj/v1/${digits}`,
    `https://minhareceita.org/${digits}`,
  ];

  let lastError: Error | null = null;
  for (const url of sources) {
    try {
      const json = await fetchJson(url) as BrasilApiCnpj & MinhaReceitaCnpj;
      const company = mapCompany(json, digits);
      if (!company.razaoSocial) {
        throw new Error('CNPJ encontrado, mas sem razão social.');
      }
      return company;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Falha ao consultar CNPJ.');
      if (lastError.message.includes('não encontrado') || lastError.message.includes('inválido')) {
        throw lastError;
      }
    }
  }

  throw lastError ?? new Error('Não foi possível consultar o CNPJ agora. Preencha os dados manualmente.');
}
