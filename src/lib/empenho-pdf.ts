import { extractPdfTextLines } from './cnpj-pdf';
import { parseEmpenhoNeLines, type EmpenhoNeParseResult } from './empenho-ne-parse';

export type { EmpenhoNeParseResult } from './empenho-ne-parse';

export async function parseEmpenhoNePdf(source: File | Uint8Array | ArrayBuffer): Promise<EmpenhoNeParseResult> {
  if (typeof File !== 'undefined' && source instanceof File
    && source.type !== 'application/pdf' && !source.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Envie a Nota de Empenho em PDF.');
  }

  const data = typeof File !== 'undefined' && source instanceof File
    ? new Uint8Array(await source.arrayBuffer())
    : source instanceof Uint8Array
      ? source
      : new Uint8Array(source as ArrayBuffer);

  let lines: string[];
  try {
    lines = await extractPdfTextLines(data);
  } catch {
    throw new Error('Não consegui ler este PDF. Verifique se é a Nota de Empenho com texto selecionável.');
  }

  return parseEmpenhoNeLines(lines);
}
