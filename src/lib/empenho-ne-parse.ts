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
  /** Valor global da NE no cabeçalho / total da lista (ComprasNet). */
  declared_total: number;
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
  const compact = rawNumber.replace(/\s/g, '').toUpperCase();
  if (/^\d{4}(NE|ND|NC|OB)\d+$/.test(compact)) return compact;
  const digits = rawNumber.replace(/\D/g, '');
  if (!year || !type || !digits) return compact || rawNumber.trim();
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

function flatten(lines: string[]): string[] {
  return lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function windowText(lines: string[], from: number, size: number): string {
  return lines.slice(from, from + size).join(' ');
}

function takeHeader(text: string): { year: string; type: string; number: string } | null {
  const compact = text.match(/\b(20\d{2})\s*(NE|ND|NC|OB)\s*0*(\d{1,8})\b/i);
  if (compact) {
    return {
      year: compact[1],
      type: compact[2].toUpperCase(),
      number: composeNeNumber(compact[1], compact[2], compact[3]),
    };
  }
  return null;
}

function isClockLine(line: string): boolean {
  return /\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}/.test(line);
}

function takeIssueDate(text: string): string {
  const withKind = text.match(
    /(\d{2}\/\d{2}\/\d{4})\s+(Estimativo|Ordin[aá]rio|Global|Estimativa)/i,
  );
  if (withKind) return brDate(withKind[1]);
  return '';
}

function takeDeclaredTotal(normalized: string[]): number {
  let total = 0;
  for (const line of normalized) {
    const header = line.match(
      /\d{2}\/\d{2}\/\d{4}\s+(?:Estimativo|Ordin[aá]rio|Global|Estimativa)\s+\S+\s+[\d.,]+\s+([\d.]+,\d{2})\s*$/i,
    );
    if (header) total = Math.max(total, brNumber(header[1]));
    const listTotal = line.match(/339030\s*-\s*MATERIAL DE CONSUMO\s+([\d.]+,\d{2})/i)
      ?? line.match(/Total da Lista\s+([\d.]+,\d{2})/i);
    if (listTotal) total = Math.max(total, brNumber(listTotal[1]));
  }
  return total;
}

const QTY_LINE =
  /(\d{2}\/\d{2}\/\d{4})\s+\S+\s+([\d.]+,\d+)\s+([\d.]+,\d+)\s+([\d.]+,\d{2})/;

function parseItemsFromNeLines(normalized: string[]): EmpenhoNeItemParse[] {
  const items: EmpenhoNeItemParse[] = [];
  const seenCompra = new Set<string>();

  for (let i = 0; i < normalized.length; i += 1) {
    const line = normalized[i];

    const withValue = line.match(
      /^(\d{3})\s+([\d.]+,\d{2})\s+Item compra:\s*(\d+)\s*-\s*(.+)$/i,
    );
    const plainItem = !withValue && line.match(/^Item compra:\s*(\d+)\s*-\s*(.+)$/i);

    let compraId: string | null = null;
    let seqTotal = 0;
    let description = '';

    if (withValue) {
      seqTotal = brNumber(withValue[2]);
      compraId = withValue[3];
      description = withValue[4].trim();
    } else if (plainItem) {
      compraId = plainItem[1];
      description = plainItem[2].trim();
    } else {
      const cont = line.match(/^(\d{3})\s+([\d.]+,\d{2})\s+(?!Item compra:)(.+)$/i);
      if (cont && items.length > 0 && cont[3].trim().length > 3) {
        const tail = cont[3].trim();
        const last = items[items.length - 1];
        if (!last.description.toLowerCase().includes(tail.slice(0, 24).toLowerCase())) {
          last.description = `${last.description} ${tail}`.replace(/\s+/g, ' ').trim();
        }
      }
      continue;
    }

    if (!compraId || seenCompra.has(compraId)) continue;

    let quantity = 1;
    let unit_price = 0;
    let lineTotal = seqTotal;

    for (let j = i + 1; j < Math.min(i + 12, normalized.length); j += 1) {
      const next = normalized[j];
      if (/^Item compra:/i.test(next) || /^(\d{3})\s+[\d.]+\s+Item compra:/i.test(next)) break;

      const qty = next.match(QTY_LINE);
      if (qty) {
        quantity = brNumber(qty[2]) || 1;
        unit_price = brNumber(qty[3]);
        lineTotal = brNumber(qty[4]) || seqTotal;
        break;
      }

      if (
        next
        && !isNoiseLine(next)
        && !/^\d{2}\/\d{2}\/\d{4}/.test(next)
        && !/^(\d{3})\s+[\d.]+\s+Item compra:/i.test(next)
        && next.length < 140
      ) {
        if (!description.toLowerCase().includes(next.toLowerCase())) {
          description = `${description} ${next}`.replace(/\s+/g, ' ').trim();
        }
      }
    }

    if (lineTotal > 0 && quantity > 0) {
      const fromUnit = quantity * unit_price;
      if (Math.abs(fromUnit - lineTotal) > 0.05) {
        unit_price = lineTotal / quantity;
      }
    } else if (seqTotal > 0 && quantity > 0) {
      unit_price = seqTotal / quantity;
    }

    if (!description) continue;
    seenCompra.add(compraId);
    items.push({
      description,
      quantity: quantity || 1,
      unit_price: unit_price || seqTotal,
    });
  }

  return items;
}

function takeProcesso(text: string): string {
  const m = text.match(/\b(\d{1,6}\.\d{4,6}\s*\/\s*\d{4}-\d{2})\b/);
  return m ? m[1].replace(/\s/g, '') : '';
}

export function parseEmpenhoNeLines(lines: string[], fileName?: string): EmpenhoNeParseResult {
  const normalized = flatten(lines);
  const blob = normalized.join(' ');

  if (!/nota de empenho|empenho/i.test(blob)) {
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
  const declared_total = takeDeclaredTotal(normalized);

  const header = takeHeader(blob);
  if (header) {
    year = header.year;
    type = header.type;
    number = header.number;
  }

  const fileHint = (fileName ?? '').toUpperCase().match(/(20\d{2})(NE|ND|NC|OB)(\d{3,8})/);
  if (!number && fileHint) {
    year = year || fileHint[1];
    type = fileHint[2];
    number = composeNeNumber(fileHint[1], fileHint[2], fileHint[3]);
  }

  issue_date = takeIssueDate(blob);
  processo = takeProcesso(blob);

  if (!issue_date) {
    const afterLabel = blob.match(/Data de Emiss[aã]o[\s\S]{0,80}?(\d{2}\/\d{2}\/\d{4})/i);
    if (afterLabel && !isClockLine(afterLabel[0])) issue_date = brDate(afterLabel[1]);
  }

  if (!issue_date) {
    for (const line of normalized) {
      if (isClockLine(line) || /consulta|vers[aã]o/i.test(line)) continue;
      const onlyDate = line.match(/^(\d{2}\/\d{2}\/\d{4})(?:\s|$)/);
      if (onlyDate) {
        issue_date = brDate(onlyDate[1]);
        break;
      }
    }
  }

  for (let i = 0; i < normalized.length; i += 1) {
    const line = normalized[i];
    const around = windowText(normalized, i, 3);

    const ug = around.match(/(\d{5,6})\s+(.+?)\s+REAL\b/i);
    if (ug && !ug_emitente) {
      ug_emitente = `${ug[1]} — ${ug[2].trim()}`;
    }

    const celula = line.match(/^(\d)\s+(\d{4,7})\s+(\d{6,12})\s+(\d{6})\s+[-–]?\s*(\S+)?$/);
    const celulaCompras = line.match(/^(\d)\s+(\d{4,7})\s+(\d{10})\s+(3\d{5})\s*-\s*(\S+)/);
    if (celula && !ugr) {
      ugr = celula[2];
      ptres = celula[3];
      natureza = celula[4];
      const tail = (celula[5] ?? '').replace(/^[-–]$/, '');
      if (/^[A-Z0-9]+$/i.test(tail) && tail.length >= 4) plano_interno = tail;
    }
    if (celulaCompras && !ugr) {
      ugr = celulaCompras[2];
      ptres = celulaCompras[3];
      natureza = celulaCompras[4];
      plano_interno = celulaCompras[5];
    }

    const credor = line.match(/^(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})\s+(.+)$/);
    if (credor && !favorecido) {
      favorecido = `${credor[2].trim()} (${credor[1]})`;
    }

    if (/CEP:\s*\d{5}-?\d{3}/i.test(line) && !delivery_location) {
      delivery_location = line;
    }

    if (!licitacao && (/DISPENSA DE LICITAC/i.test(line) || /PREG[AÃ]O|CONCORR[EÊ]NCIA|INEXIGIBILIDADE/i.test(line))) {
      const modality = line.replace(/^\d+\s+/, '').trim();
      const lei = normalized.slice(i, i + 6).find((l) => /LEI\s+\d+/i.test(l));
      const inciso = normalized.slice(i, i + 5).find((l) => /^\d+\s*-\s*[IVX]+/i.test(l));
      licitacao = [modality, lei, inciso].filter(Boolean).join(' · ');
    }

    if (
      favorecido
      && !delivery_location
      && !isNoiseLine(line)
      && !/^\d{2}\.\d{3}\.\d{3}\//.test(line)
      && !/UASG|COMPRASNET|LEI\s+\d+|DISPENSA|PREG[AÃ]O/i.test(line)
      && line.length > 20
    ) {
      descParts.push(line);
    }
  }

  if (!natureza) {
    const nat = blob.match(/\b(3\d{5})\s*-\s*OUTROS SERVICOS/i) || blob.match(/\bNatureza de Despesa\s+(3\d{5})\b/i);
    if (nat) natureza = nat[1];
  }

  if (!year && number) {
    const y = number.match(/^(20\d{2})/);
    if (y) year = y[1];
  }

  const items = parseItemsFromNeLines(normalized);

  const filled = [number, issue_date, favorecido, processo, ug_emitente].filter(Boolean).length;
  if (filled === 0) {
    throw new Error('Não consegui ler os dados desta NE. Confira se o PDF tem texto selecionável (não é só imagem).');
  }
  if (!number && !issue_date) {
    throw new Error('Não encontrei número e data de emissão neste PDF. Confira se é a Nota de Empenho completa.');
  }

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
    complementary_info: descParts.join(' ').replace(/\s+/g, ' ').trim(),
    declared_total,
    items,
  };
}

export function scoreEmpenhoParse(parsed: EmpenhoNeParseResult): number {
  let score = [
    parsed.number,
    parsed.issue_date,
    parsed.favorecido,
    parsed.processo,
    parsed.ug_emitente,
    parsed.natureza,
    parsed.declared_total > 0 ? '1' : '',
    parsed.items.length > 0 ? '1' : '',
  ].filter(Boolean).length;
  if (parsed.declared_total > 0 && parsed.items.length > 0) {
    const sum = parsed.items.reduce((acc, item) => acc + item.quantity * item.unit_price, 0);
    if (Math.abs(sum - parsed.declared_total) <= 0.1) score += 2;
  }
  return score;
}

export function sumEmpenhoItems(items: EmpenhoNeItemParse[]): number {
  return items.reduce((acc, item) => acc + item.quantity * item.unit_price, 0);
}

export type EmpenhoAiReason = 'parse_failed' | 'empty' | 'mismatch' | 'sem_texto' | null;

export function shouldUseEmpenhoAi(
  parsed: EmpenhoNeParseResult | null,
  extractedText?: string | null,
): { use: boolean; reason: EmpenhoAiReason } {
  if (!String(extractedText ?? '').trim()) {
    return { use: true, reason: 'sem_texto' };
  }
  if (!parsed) return { use: true, reason: 'parse_failed' };
  if (parsed.items.length === 0 && parsed.declared_total === 0) {
    return { use: true, reason: 'empty' };
  }
  if (parsed.declared_total > 0 && Math.abs(sumEmpenhoItems(parsed.items) - parsed.declared_total) > 0.05) {
    return { use: true, reason: 'mismatch' };
  }
  return { use: false, reason: null };
}
