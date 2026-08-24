import type { Locator } from '@playwright/test';

/** Preenche input mascarado (moeda, decimal, inteiro) digitando apenas números. */
export async function fillMaskedInput(locator: Locator, digits: string) {
  await locator.click({ clickCount: 3 });
  await locator.fill(digits);
}

/** Dígitos para máscara de moeda (centavos): R$ 1.500,00 → "150000" */
export function currencyDigits(reais: number): string {
  return String(Math.round(reais * 100));
}

/** Dígitos para máscara decimal: valor 2,00 com 2 casas → "200" */
export function decimalDigits(value: number, fractionDigits: number): string {
  return String(Math.round(value * 10 ** fractionDigits));
}

/** Dígitos para máscara inteira: 50.000 → "50000" */
export function integerDigits(value: number): string {
  return String(Math.trunc(value));
}
