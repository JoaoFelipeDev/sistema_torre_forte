import { formatCnpj, isValidCnpj, onlyDigits, type CnpjCompany } from './cnpj';

/**
 * Lógica pura de parsing do "Comprovante de Inscrição e de Situação Cadastral"
 * (Cartão CNPJ — Receita Federal), a partir das linhas de texto extraídas do PDF.
 * Rótulos e valores costumam vir em linhas separadas (rótulo acima, valor abaixo).
 */

const LABELS = {
  razaoSocial: ['NOME EMPRESARIAL'],
  nomeFantasia: ['TÍTULO DO ESTABELECIMENTO', 'NOME DE FANTASIA'],
  logradouro: ['LOGRADOURO'],
  numero: ['NÚMERO', 'NUMERO'],
  complemento: ['COMPLEMENTO'],
  bairro: ['BAIRRO/DISTRITO', 'BAIRRO'],
  municipio: ['MUNICÍPIO', 'MUNICIPIO'],
  uf: ['UF'],
  cep: ['CEP'],
  telefone: ['TELEFONE', 'TELEFONES'],
  email: ['ENDEREÇO ELETRÔNICO', 'ENDERECO ELETRONICO'],
  situacao: ['SITUAÇÃO CADASTRAL', 'SITUACAO CADASTRAL'],
  porte: ['PORTE'],
  naturezaJuridica: ['CÓDIGO E DESCRIÇÃO DA NATUREZA JURÍDICA', 'CODIGO E DESCRICAO DA NATUREZA JURIDICA', 'NATUREZA JURÍDICA', 'NATUREZA JURIDICA'],
  cnaePrincipal: ['CÓDIGO E DESCRIÇÃO DA ATIVIDADE ECONÔMICA PRINCIPAL', 'CODIGO E DESCRICAO DA ATIVIDADE ECONOMICA PRINCIPAL', 'ATIVIDADE ECONÔMICA PRINCIPAL'],
  cnaesSecundarios: ['CÓDIGO E DESCRIÇÃO DAS ATIVIDADES ECONÔMICAS SECUNDÁRIAS', 'CODIGO E DESCRICAO DAS ATIVIDADES ECONOMICAS SECUNDARIAS'],
  openingDate: ['DATA DE ABERTURA'],
  situacaoData: ['DATA DA SITUAÇÃO CADASTRAL', 'DATA DA SITUACAO CADASTRAL'],
  situacaoMotivo: ['MOTIVO DE SITUAÇÃO CADASTRAL', 'MOTIVO DE SITUACAO CADASTRAL'],
  situacaoEspecial: ['SITUAÇÃO ESPECIAL', 'SITUACAO ESPECIAL'],
  situacaoEspecialData: ['DATA DA SITUAÇÃO ESPECIAL', 'DATA DA SITUACAO ESPECIAL'],
  efr: ['ENTE FEDERATIVO RESPONSÁVEL', 'ENTE FEDERATIVO RESPONSAVEL', 'EFR'],
} as const;

/** Rótulos que NÃO são campo de endereço, para não confundir "NÚMERO" com "NÚMERO DE INSCRIÇÃO". */
const NON_FIELD_PREFIXES = ['NÚMERO DE INSCRIÇÃO', 'NUMERO DE INSCRICAO'];

/** Rótulos que podem aparecer combinados no FIM de uma linha (ex.: "ENDEREÇO ELETRÔNICO  TELEFONE"). */
const SUFFIX_MATCH_LABELS = ['TELEFONE', 'TELEFONES', 'ENDEREÇO ELETRÔNICO', 'ENDERECO ELETRONICO'];

function normalizeLabel(line: string): string {
  return line
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim();
}

function nextValueLine(lines: string[], fromIndex: number): string {
  for (let j = fromIndex + 1; j < lines.length; j++) {
    const candidate = lines[j].trim();
    if (candidate) return candidate;
  }
  return '';
}

/** Valor de um campo: resto da linha do rótulo ou a próxima linha não-vazia. */
function fieldValue(lines: string[], labels: readonly string[]): string {
  for (let i = 0; i < lines.length; i++) {
    const norm = normalizeLabel(lines[i]);
    if (NON_FIELD_PREFIXES.some((p) => norm.startsWith(normalizeLabel(p)))) continue;
    for (const label of labels) {
      const normLabel = normalizeLabel(label);
      if (norm === normLabel) {
        return nextValueLine(lines, i);
      }
      if (norm.startsWith(`${normLabel} `) || norm.startsWith(`${normLabel}:`)) {
        const raw = lines[i].slice(lines[i].toUpperCase().indexOf(label.toUpperCase()) + label.length);
        const value = raw.replace(/^[:\s]+/, '').trim();
        // Resto entre parênteses é continuação do rótulo (ex.: "(NOME DE FANTASIA)").
        if (value && !value.startsWith('(')) return value;
        return nextValueLine(lines, i);
      }
      // Rótulo combinado no fim da linha (ex.: "ENDEREÇO ELETRÔNICO  TELEFONE").
      if (SUFFIX_MATCH_LABELS.includes(label) && norm.endsWith(normLabel) && norm !== normLabel) {
        return nextValueLine(lines, i);
      }
    }
  }
  return '';
}

function buildAddress(logradouro: string, numero: string, complemento: string, bairro: string): string {
  const street = numero ? `${logradouro}, ${numero}` : logradouro;
  return [street, complemento, bairro].filter(Boolean).join(' — ');
}

function formatPhoneFromCard(raw: string): string {
  let d = onlyDigits(raw);
  // Cartão antigo da Receita: "(0021) 0613-9999" — prefixo de operadora "00" antes do DDD.
  if (d.length === 12 && d.startsWith('00')) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw.trim();
}

export interface CnpjCardParseResult {
  company: Partial<CnpjCompany> & { cnpj: string };
  rawLines: number;
}

export function parseCnpjCardLines(lines: string[]): CnpjCardParseResult {
  const fullText = lines.join('\n');
  const cnpjMatch = fullText.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
  if (!cnpjMatch || !isValidCnpj(onlyDigits(cnpjMatch[0]))) {
    throw new Error('CNPJ não encontrado ou inválido neste PDF. Confira se é o cartão CNPJ da Receita.');
  }

  const logradouro = fieldValue(lines, LABELS.logradouro);
  const numero = fieldValue(lines, LABELS.numero);
  const complemento = fieldValue(lines, LABELS.complemento);
  const bairro = fieldValue(lines, LABELS.bairro);
  const cepRaw = fieldValue(lines, LABELS.cep);
  const telefoneRaw = fieldValue(lines, LABELS.telefone);

  const company: CnpjCardParseResult['company'] = {
    cnpj: formatCnpj(cnpjMatch[0]),
    razaoSocial: fieldValue(lines, LABELS.razaoSocial),
    nomeFantasia: fieldValue(lines, LABELS.nomeFantasia),
    address: buildAddress(logradouro, numero, complemento, bairro),
    city: fieldValue(lines, LABELS.municipio),
    state: fieldValue(lines, LABELS.uf).toUpperCase().slice(0, 2),
    situacaoCadastral: fieldValue(lines, LABELS.situacao),
    porte: fieldValue(lines, LABELS.porte),
    naturezaJuridica: fieldValue(lines, LABELS.naturezaJuridica),
    cnaePrincipal: fieldValue(lines, LABELS.cnaePrincipal),
    cnaesSecundarios: fieldValue(lines, LABELS.cnaesSecundarios),
    openingDate: fieldValue(lines, LABELS.openingDate),
    situacaoCadastralData: fieldValue(lines, LABELS.situacaoData),
    situacaoCadastralMotivo: fieldValue(lines, LABELS.situacaoMotivo),
    situacaoEspecial: fieldValue(lines, LABELS.situacaoEspecial),
    situacaoEspecialData: fieldValue(lines, LABELS.situacaoEspecialData),
    enteFederativoResponsavel: fieldValue(lines, LABELS.efr),
  };

  if (company.nomeFantasia && !/^[*]+$/.test(company.nomeFantasia.trim())) {
    // mantém nome fantasia real
  } else {
    company.nomeFantasia = '';
  }

  const cepDigits = onlyDigits(cepRaw);
  if (cepDigits.length === 8) {
    company.cep = `${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}`;
    company.address = [company.address, `CEP ${company.cep}`]
      .filter(Boolean)
      .join(' — ');
  }

  if (onlyDigits(telefoneRaw).length >= 10) {
    company.phone = formatPhoneFromCard(telefoneRaw);
  }

  const emailMatch = fullText.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (emailMatch) {
    company.email = emailMatch[0].toLowerCase();
  }

  return { company, rawLines: lines.length };
}
