import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { parseCnpjCardLines, type CnpjCardParseResult } from './cnpj-card-parse';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type { CnpjCardParseResult } from './cnpj-card-parse';

/** Extrai as linhas de texto de um PDF (agrupando itens pela posição vertical). */
export async function extractPdfTextLines(data: Uint8Array, yTolerance = 2): Promise<string[]> {
  const doc = await pdfjs.getDocument({ data }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let current = '';
    let lastY: number | null = null;
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = (item as { transform?: number[] }).transform?.[5] ?? null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > yTolerance && current.trim()) {
        lines.push(current.trim());
        current = '';
      }
      current += (current && !current.endsWith(' ') ? ' ' : '') + item.str;
      lastY = y;
    }
    if (current.trim()) lines.push(current.trim());
  }
  void doc.destroy();
  return lines.filter(Boolean);
}

/** Lê o Cartão CNPJ (PDF da Receita Federal) e devolve os dados cadastrais encontrados. */
export async function parseCnpjCardPdf(source: File | Uint8Array | ArrayBuffer): Promise<CnpjCardParseResult> {
  if (typeof File !== 'undefined' && source instanceof File
    && source.type !== 'application/pdf' && !source.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Envie o cartão CNPJ em PDF (comprovante da Receita Federal).');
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
    throw new Error('Não consegui ler este PDF. Verifique se é o cartão CNPJ com texto selecionável.');
  }

  return parseCnpjCardLines(lines);
}
