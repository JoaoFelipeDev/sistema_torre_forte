import * as XLSX from 'xlsx';

export interface ImportedLeadRow {
  fantasia?: string;
  razao_social?: string;
  cnpj?: string;
  inscricao_estadual?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  address?: string;
  address_number?: string;
  neighborhood?: string;
  zip?: string;
  city?: string;
  state?: string;
  country?: string;
  source?: string;
}

const HEADER_ALIASES: Record<string, keyof ImportedLeadRow> = {
  fantasia: 'fantasia',
  'nome fantasia': 'fantasia',
  'razao social': 'razao_social',
  'razão social': 'razao_social',
  cnpj: 'cnpj',
  'inscricao_estadual': 'inscricao_estadual',
  'inscrição_estadual': 'inscricao_estadual',
  'inscricao estadual': 'inscricao_estadual',
  'e-mail': 'email',
  email: 'email',
  telefone: 'phone',
  phone: 'phone',
  celular: 'mobile',
  mobile: 'mobile',
  'endereco': 'address',
  'endereço': 'address',
  numero: 'address_number',
  'número': 'address_number',
  bairro: 'neighborhood',
  cep: 'zip',
  cidade: 'city',
  uf: 'state',
  estado: 'state',
  pais: 'country',
  'país': 'country',
};

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function cell(value: unknown): string {
  if (value == null) return '';
  return String(value).trim();
}

export function parseFornecedoresWorkbook(buffer: ArrayBuffer): ImportedLeadRow[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  let headerIdx = -1;
  let map: Partial<Record<number, keyof ImportedLeadRow>> = {};

  for (let i = 0; i < Math.min(matrix.length, 40); i += 1) {
    const row = matrix[i] ?? [];
    const next: Partial<Record<number, keyof ImportedLeadRow>> = {};
    row.forEach((value, col) => {
      const key = HEADER_ALIASES[normalizeHeader(value)];
      if (key) next[col] = key;
    });
    const fields = new Set(Object.values(next));
    if (fields.has('fantasia') && (fields.has('cnpj') || fields.has('email'))) {
      headerIdx = i;
      map = next;
      break;
    }
  }

  if (headerIdx < 0) return [];

  const rows: ImportedLeadRow[] = [];
  for (let i = headerIdx + 1; i < matrix.length; i += 1) {
    const raw = matrix[i] ?? [];
    const item: ImportedLeadRow = { source: 'planilha' };
    let hasValue = false;
    for (const [col, field] of Object.entries(map)) {
      if (!field) continue;
      const text = cell(raw[Number(col)]);
      if (!text || /^n\/?a$/i.test(text)) continue;
      item[field] = text;
      hasValue = true;
    }
    if (hasValue) rows.push(item);
  }
  return rows;
}

export function chunkRows<T>(rows: T[], size = 400): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}
