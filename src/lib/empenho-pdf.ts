import { extractPdfTextLines } from './cnpj-pdf';
import { supabase } from './supabase';
import { parseEmpenhoNeLines, scoreEmpenhoParse, type EmpenhoNeParseResult } from './empenho-ne-parse';

export type { EmpenhoNeParseResult } from './empenho-ne-parse';

function toBytes(source: File | Uint8Array | ArrayBuffer): Promise<Uint8Array> | Uint8Array {
  if (typeof File !== 'undefined' && source instanceof File) {
    return source.arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  return source instanceof Uint8Array ? source : new Uint8Array(source as ArrayBuffer);
}

function fileNameOf(source: File | Uint8Array | ArrayBuffer): string | undefined {
  return typeof File !== 'undefined' && source instanceof File ? source.name : undefined;
}

export async function extractEmpenhoText(source: File | Uint8Array | ArrayBuffer): Promise<string> {
  const data = await toBytes(source);
  for (const tolerance of [2, 6, 12]) {
    try {
      const lines = await extractPdfTextLines(data, tolerance);
      if (lines.length) return lines.join('\n');
    } catch {
      // tenta o próximo agrupamento
    }
  }
  return '';
}

export async function parseEmpenhoNePdf(source: File | Uint8Array | ArrayBuffer): Promise<EmpenhoNeParseResult> {
  if (typeof File !== 'undefined' && source instanceof File
    && source.type !== 'application/pdf' && !source.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Envie a Nota de Empenho em PDF.');
  }

  const data = await toBytes(source);
  const fileName = fileNameOf(source);
  const attempts: EmpenhoNeParseResult[] = [];

  for (const tolerance of [2, 6, 12]) {
    let lines: string[];
    try {
      lines = await extractPdfTextLines(data, tolerance);
    } catch {
      continue;
    }
    try {
      attempts.push(parseEmpenhoNeLines(lines, fileName));
    } catch {
      // tenta o próximo agrupamento de linhas
    }
  }

  if (attempts.length === 0) {
    throw new Error('Não consegui ler este PDF. Verifique se é a Nota de Empenho com texto selecionável.');
  }

  return attempts.sort((a, b) => scoreEmpenhoParse(b) - scoreEmpenhoParse(a))[0];
}

export async function parseEmpenhoNeWithAi(text: string, fileName?: string): Promise<EmpenhoNeParseResult> {
  const { data, error } = await supabase.functions.invoke('parse-empenho-ne-ai', {
    body: { text, file_name: fileName ?? null },
  });
  if (error) throw new Error(error.message || 'Não consegui ler a NE com IA.');
  const payload = data as { error?: string; parsed?: EmpenhoNeParseResult };
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.parsed) throw new Error('A IA não devolveu os dados da NE.');
  return payload.parsed;
}
