/**
 * E2E — Aprovação de orçamento → atualização de saldo contratual
 *
 * Fluxo:
 *   1. Gestor garante orçamento pendente (ou usa existente)
 *   2. Gestor registra empenhado/saldo do contrato
 *   3. Cliente escolhe proposta (RPC approve_budget)
 *   4. Gestor verifica empenhado ↑ e saldo ↓ pelo valor do orçamento
 *
 * Pré-requisitos:
 *   - Supabase configurado (.env) com usuários gestor + cliente vinculados
 *   - Pelo menos 1 contrato, 1 OS e 1 credenciado na base
 *
 * Variáveis:
 *   E2E_EMAIL / E2E_PASSWORD           — gestor (padrão gestor@gmail.com / 123456)
 *   E2E_CLIENT_EMAIL / E2E_CLIENT_PASSWORD — cliente (padrão cliente@gmail.com)
 */

import { test, expect, Page } from '@playwright/test';
import { loginAsClient, loginAsGestor, logout } from './helpers/auth';
import { openFirstContractDetail, readContractFinancials, closeContractDetail } from './helpers/contracts';
import { formatCurrencyBRL, parseCurrencyBRL } from './helpers/currency';
import { currencyDigits, fillMaskedInput } from './helpers/masked-inputs';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

const BUDGET_UNIT_PRICE = 2_500;

async function goToOrcamentos(page: Page) {
  await navigateSidebar(page, 'Orçamentos');
  await expectPageHeading(page, 'Orçamentos');
}

async function filterBudgetsByStatus(page: Page, statusLabel: string) {
  await page.locator('select.form-select').first().selectOption({ label: statusLabel });
}

async function findPendingBudgetRow(page: Page) {
  return page.locator('tbody tr').filter({ hasText: 'Pendente' }).first();
}

async function ensurePendingBudget(page: Page): Promise<{ osNumber: string; total: number }> {
  await goToOrcamentos(page);
  await filterBudgetsByStatus(page, 'Pendente');

  const existing = await findPendingBudgetRow(page);
  if (await existing.count()) {
    const osNumber = (await existing.locator('td').nth(0).textContent())?.trim() ?? '';
    const totalText = await existing.locator('td').nth(7).textContent();
    const total = parseCurrencyBRL(totalText);
    expect(osNumber).toBeTruthy();
    expect(total).toBeGreaterThan(0);
    return { osNumber, total };
  }

  await navigateSidebar(page, 'Ordens de Serviço');
  await expectPageHeading(page, 'Ordens de Serviço');

  const osRow = page.locator('tbody tr').first();
  if (!(await osRow.count())) {
    test.skip(true, 'Nenhuma OS na base — cadastre uma OS antes de rodar este teste.');
  }

  const osNumber = (await osRow.locator('td').nth(0).textContent())?.trim() ?? '';
  await osRow.getByRole('button', { name: 'Ver' }).click();

  const statusBtn = page.getByRole('button', { name: 'Aguard. Orçamento', exact: true });
  if (await statusBtn.isEnabled()) {
    await statusBtn.click();
    await expect(page.getByText('Aguard. Orçamento').first()).toBeVisible();
  }

  await page.locator('.fixed.inset-0 button').first().click();

  await goToOrcamentos(page);
  await page.getByRole('button', { name: 'Novo Orçamento' }).click();
  await expect(page.getByRole('heading', { name: 'Novo Orçamento' })).toBeVisible();

  const osSelect = page.locator('select.form-select').first();
  const osOptions = osSelect.locator('option:not([value=""])');
  if ((await osOptions.count()) === 0) {
    test.skip(true, 'Nenhuma OS elegível para orçamento — ajuste status da OS para Aguard. Orçamento.');
  }

  const osValue = await osOptions.first().getAttribute('value');
  await osSelect.selectOption(osValue!);

  const credSelect = page.locator('select.form-select').nth(1);
  const credOptions = credSelect.locator('option:not([value=""])');
  if ((await credOptions.count()) === 0) {
    test.skip(true, 'Nenhum credenciado ativo — cadastre um credenciado.');
  }
  await credSelect.selectOption(await credOptions.first().getAttribute('value')!);

  await page.getByPlaceholder('Descrição...').fill(`Item E2E ${Date.now()}`);
  await fillMaskedInput(page.getByPlaceholder('R$ unit.'), currencyDigits(BUDGET_UNIT_PRICE));

  await expect(page.getByText(formatCurrencyBRL(BUDGET_UNIT_PRICE))).toBeVisible();
  await page.getByRole('button', { name: 'Salvar Orçamento' }).click();
  await expect(page.getByRole('heading', { name: 'Novo Orçamento' })).not.toBeVisible({ timeout: 15_000 });

  await filterBudgetsByStatus(page, 'Pendente');
  const created = await findPendingBudgetRow(page);
  await expect(created).toBeVisible();

  const selectedOs = (await created.locator('td').nth(0).textContent())?.trim() ?? osNumber;
  const totalText = await created.locator('td').nth(7).textContent();
  const total = parseCurrencyBRL(totalText);

  return { osNumber: selectedOs, total: total || BUDGET_UNIT_PRICE };
}

async function clientApproveBudget(page: Page, osNumber: string) {
  await navigateSidebar(page, 'Cotações');
  await expectPageHeading(page, 'Cotações e Propostas');

  const group = page.locator('.card').filter({ hasText: osNumber }).first();
  if (!(await group.count())) {
    test.skip(true, `Cliente não vê proposta pendente para OS ${osNumber} — verifique vínculo client_id.`);
  }

  await group.click();
  await group.getByRole('button', { name: 'Escolher' }).first().click();

  await page.getByRole('button', { name: 'Escolher esta proposta' }).click();
  await page.getByRole('button', { name: 'Confirmar escolha' }).click();

  await expect(page.getByRole('button', { name: 'Confirmar escolha' })).not.toBeVisible({ timeout: 15_000 });
}

test.describe('Financeiro — aprovação de orçamento', () => {
  test('cliente aprova orçamento e saldo para execução é debitado', async ({ page }) => {
    await loginAsGestor(page);

    const { osNumber, total } = await ensurePendingBudget(page);

    await navigateSidebar(page, 'Contratos');
    await expectPageHeading(page, 'Contratos');
    await openFirstContractDetail(page);
    const before = await readContractFinancials(page);
    await closeContractDetail(page);

    await logout(page);

    await loginAsClient(page);
    await clientApproveBudget(page, osNumber);
    await logout(page);

    await loginAsGestor(page);
    await navigateSidebar(page, 'Contratos');
    await openFirstContractDetail(page);
    const after = await readContractFinancials(page);
    await closeContractDetail(page);

    expect(after.empenhado).toBeCloseTo(before.empenhado + total, 2);
    expect(after.saldo).toBeCloseTo(before.saldo, 2);
    expect(after.saldoExecucao).toBeCloseTo(before.saldoExecucao - total, 2);

    await goToOrcamentos(page);
    await filterBudgetsByStatus(page, 'Aprovado');
    const approvedRow = page.locator('tbody tr').filter({ hasText: osNumber }).first();
    await expect(approvedRow).toBeVisible();
    await expect(approvedRow.getByText('Aprovado')).toBeVisible();
  });
});
