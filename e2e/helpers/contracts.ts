import { expect, Page } from '@playwright/test';
import { parseCurrencyBRL } from './currency';

export interface ContractFinancialSnapshot {
  empenhado: number;
  saldo: number;
}

export async function openFirstContractDetail(page: Page) {
  await page.getByTestId('open-contract-detail').first().click();
  await expect(page.getByRole('heading', { name: /Contrato / })).toBeVisible({ timeout: 10_000 });
}

export async function readContractFinancials(page: Page): Promise<ContractFinancialSnapshot> {
  const empenhadoText = await page.getByTestId('contract-empenhado').textContent();
  const saldoText = await page.getByTestId('contract-saldo').textContent();
  return {
    empenhado: parseCurrencyBRL(empenhadoText),
    saldo: parseCurrencyBRL(saldoText),
  };
}

export async function closeContractDetail(page: Page) {
  const modal = page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: /Contrato / }),
  });
  await modal.locator('.border-b button').click();
  await expect(page.getByRole('heading', { name: /Contrato / })).not.toBeVisible();
}
