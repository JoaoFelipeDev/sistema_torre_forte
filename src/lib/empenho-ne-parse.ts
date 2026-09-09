export interface EmpenhoNeItemParse {
  description: string;
  quantity: number;
  unit_price: number;
}

export interface EmpenhoNeParseResult {
  year: string;
  type: string;
  number: string;
  ug_emitente: string;
  favorecido: string;
  processo: string;
  licitacao: string;
  issue_date: string;
  ptres: string;
  fonte: string;
  natureza: string;
  ugr: string;
  plano_interno: string;
  delivery_location: string;
  complementary_info: string;
  items: EmpenhoNeItemParse[];
}

function brNumber(raw: string): number {
  const cleaned = raw.replace(/\./g, '').replace(',', '.').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function brDate(raw: string): string {
  const m = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function composeNeNumber(year: string, type: string, rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, '');
  if (!year || !type || !digits) return rawNumber.trim();
  if (/^\d{4}NE\d+$/i.test(rawNumber.replace(/\s/g, ''))) return rawNumber.replace(/\s/g, '').toUpperCase();
  return `${year}${type.toUpperCase()}${digits.padStart(6, '0')}`;
}

function isNoiseLine(line: string): boolean {
  const n = line.trim();
  return (
    /^(Data e hora da consulta|Usuário|Impressão Completa|Nota de Empenho|Código\s+Nome|Ano\s+Tipo|Célula Orçamentária|Descrição|Local da Entrega|Informação Complementar|Favorecido|Endereço|CEP|Município|UF|Telefone|CNPJ|UG Emitente|Sistema de Origem|Amparo Legal|Artigo|Parágrafo|Alínea|Incíso|Modalidade de Licitação|Lista de Itens|Total da Lista|Assinaturas|Ordenador de Despesa|Gestor Financeiro|Operação|Versão|--- page)/i.test(n)
    || /^\*{3}/.test(n)
    || /^\d+\s+de\s+\d+/.test(n)
  );
}

export function parseEmpenhoNeLines(lines: string[]): EmpenhoNeParseResult {
  const joined = lines.join('\n');
  if (!/nota de empenho/i.test(joined)) {
    throw new Error('Não reconheci uma Nota de Empenho neste PDF. Envie o PDF da NE (Siafi/ComprasNet).');
  }

  let year = '';
  let type = 'NE';
  let number = '';
  let ug_emitente = '';
  let favorecido = '';
  let processo = '';
  let licitacao = '';
  let issue_date = '';
  let ptres = '';
  let fonte = '';
  let natureza = '';
  let ugr = '';
  let plano_interno = '';
  let delivery_location = '';
  const descParts: string[] = [];
  const items: EmpenhoNeItemParse[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].replace(/\s+/g, ' ').trim();

    const header = line.match(/^(\d{4})\s+(NE|ND|NC|OB)\s+(\d+)$/i);
    if (header) {
      year = header[1];
      type = header[2].toUpperCase();
      number = composeNeNumber(year, type, header[3]);
      continue;
    }

    const ug = line.match(/^(\d{5,6})\s+(.+?)\s+REAL\b/i);
    if (ug) {
      ug_emitente = `${ug[1]} — ${ug[2].trim()}`;
      continue;
    }

    const celula = line.match(/^(\d)\s+(\d{4,7})\s+(\d{6,12})\s+(\d{6})\s+[-–]?\s*(\S+)?$/);
    if (celula && !ugr) {
      ugr = celula[2];
      ptres = celula[3];
      natureza = celula[4];
      const tail = (celula[5] ?? '').replace(/^[-–]$/, '');
      if (/^[A-Z0-9]+$/i.test(tail) && tail.length >= 4) plano_interno = tail;
      continue;
    }

    const emissao = line.match(
      /^(\d{2}\/\d{2}\/\d{4})\s+\S+\s+(\d[\d.]*\/\d{4}-\d{2})\s+[\d,.]+\s+([\d.]+,\d{2})$/,
    );
    if (emissao) {
      issue_date = brDate(emissao[1]);
      processo = emissao[2];
      continue;
    }

    const credor = line.match(/^(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})\s+(.+)$/);
    if (credor && !favorecido) {
      favorecido = `${credor[2].trim()} (${credor[1]})`;
      continue;
    }

    if (/CEP:\s*\d{5}-?\d{3}/i.test(line) && !delivery_location) {
      delivery_location = line;
      continue;
    }

    if (/DISPENSA DE LICITAC/i.test(line) || /PREGAO|PREGÃO|CONCORRENCIA|INEXIGIBILIDADE/i.test(line)) {
      const modality = line.replace(/^\d+\s+/, '').trim();
      const lei = lines.slice(i, i + 6).find((l) => /LEI\s+\d+/i.test(l));
      const inciso = lines.slice(i, i + 5).find((l) => /^\d+\s*-\s*[IVX]+/i.test(l.replace(/\s+/g, ' ').trim()));
      licitacao = [modality, lei?.replace(/\s+/g, ' ').trim(), inciso?.replace(/\s+/g, ' ').trim()]
        .filter(Boolean)
        .join(' · ');
      continue;
    }

    const itemCompra = line.match(/Item compra:\s*\d+\s*-\s*(.+)$/i);
    if (itemCompra) {
      let description = itemCompra[1].replace(/\s*-\s*$/, '').trim();
      const next = (lines[i + 1] ?? '').replace(/\s+/g, ' ').trim();
      if (next && !/Data\s+Opera/i.test(next) && !/^\d{2}\/\d{2}\/\d{4}/.test(next) && next.length < 120) {
        if (!description.toLowerCase().includes(next.toLowerCase())) {
          description = `${description} ${next}`.trim();
        } else {
          description = next;
        }
      }
      let quantity = 1;
      let unit_price = 0;
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j += 1) {
        const qty = lines[j].replace(/\s+/g, ' ').trim().match(
          /^\d{2}\/\d{2}\/\d{4}\s+\S+\s+([\d.]+,\d+)\s+([\d.]+,\d+)\s+([\d.]+,\d{2})$/,
        );
        if (qty) {
          quantity = brNumber(qty[1]);
          unit_price = brNumber(qty[2]);
          break;
        }
      }
      if (description) items.push({ description, quantity: quantity || 1, unit_price });
      continue;
    }

    if (
      favorecido
      && !delivery_location
      && !isNoiseLine(line)
      && !/^\d{2}\.\d{3}\.\d{3}\//.test(line)
      && !/UASG|COMPRASNET|LEI\s+\d+|DISPENSA|PREGAO/i.test(line)
      && line.length > 20
    ) {
      descParts.push(line);
    }
  }

  if (!number) {
    const fileLike = joined.match(/\b(20\d{2}NE\d{4,})\b/i);
    if (fileLike) number = fileLike[1].toUpperCase();
  }
  if (!year && number) {
    const y = number.match(/^(20\d{2})/);
    if (y) year = y[1];
  }

  if (!number || !issue_date) {
    throw new Error('Não encontrei número e data de emissão neste PDF. Confira se é a Nota de Empenho completa.');
  }

  const complementary_info = descParts.join(' ').replace(/\s+/g, ' ').trim();

  return {
    year: year || String(new Date().getFullYear()),
    type,
    number,
    ug_emitente,
    favorecido,
    processo,
    licitacao,
    issue_date,
    ptres,
    fonte,
    natureza,
    ugr,
    plano_interno,
    delivery_location,
    complementary_info,
    items,
  };
}
