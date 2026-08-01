/** Converte "R$ 1.234,56" → 1234.56 */
export function parseCurrencyBRL(text: string | null | undefined): number {
  if (!text) return NaN;
  const normalized = text
    .replace(/\u00a0/g, '')
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  return Number.parseFloat(normalized);
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}
