/**
 * Testes E2E — Contratos / Empenhos
 *
 * Executar (após instalar Playwright):
 *   npx playwright install chromium
 *   npx playwright test e2e/contracts-empenhos.spec.ts
 *
 * Variáveis opcionais:
 *   E2E_EMAIL=gestor@gmail.com E2E_PASSWORD=123456
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { openFirstContractDetail, readContractFinancials } from './helpers/contracts';
import { currencyDigits, decimalDigits, fillMaskedInput } from './helpers/masked-inputs';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Contratos — Empenhos', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Contratos');
    await expectPageHeading(page, 'Contratos');
  });

  test('modal exibe abas Contrato e Empenhos com anexo PDF', async ({ page }) => {
    await openFirstContractDetail(page);
    const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /Contrato / }) });
    await expect(modal.getByRole('button', { name: 'Contrato', exact: true })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Empenhos', exact: true })).toBeVisible();
    await expect(modal.getByText('Anexar PDF do Contrato')).toBeVisible();
  });

  test('lista de empenhos tem contraste legível no tema claro', async ({ page }) => {
    await openFirstContractDetail(page);
    const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /Contrato / }) });
    await modal.getByRole('button', { name: 'Empenhos', exact: true }).click();

    await expect(modal.getByText(/Total em NEs cadastradas/i)).toBeVisible();
    const noteNumber = modal.getByTestId('empenho-note-number').first();
    const empty = modal.getByText('Nenhuma nota de empenho cadastrada');
    if (await empty.isVisible().catch(() => false)) {
      test.skip(true, 'Contrato sem NEs — cadastre uma NE para validar contraste.');
    }

    await expect(noteNumber).toBeVisible();
    const luminance = await noteNumber.evaluate((el) => {
      const c = getComputedStyle(el).color;
      const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return 255;
      const r = Number(m[1]);
      const g = Number(m[2]);
      const b = Number(m[3]);
      return 0.299 * r + 0.587 * g + 0.114 * b;
    });
    // Cores claras (cyan/amber-300) ficam ~200+; texto legível no fundo branco deve ser mais escuro.
    expect(luminance).toBeLessThan(170);

    const value = modal.getByTestId('empenho-note-value').first();
    await expect(value).toBeVisible();
    const valueLuminance = await value.evaluate((el) => {
      const c = getComputedStyle(el).color;
      const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return 255;
      return 0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3]);
    });
    expect(valueLuminance).toBeLessThan(190);
  });

  test('cadastro de NE incrementa empenhado', async ({ page }) => {
    await openFirstContractDetail(page);
    const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /Contrato / }) });
    const before = await readContractFinancials(page);

    await modal.getByRole('button', { name: 'Empenhos', exact: true }).click();
    await modal.getByRole('button', { name: 'Nova Nota de Empenho' }).click();

    const neNumber = `E2E-NE-${Date.now()}`;
    await modal.getByPlaceholder('Ex: 2025NE000192').fill(neNumber);
    const dadosNe = modal.locator('section').filter({ hasText: 'Dados da NE' });
    await dadosNe.locator('input[type="date"]').first().fill('2026-07-28');
    await modal.getByPlaceholder('Descrição do item').fill('Item E2E Playwright');

    const itensSection = modal.locator('section').filter({ hasText: 'Itens da NE' });
    const itemInputs = itensSection.locator('input[type="text"]');
    await fillMaskedInput(itemInputs.nth(1), decimalDigits(2, 2));
    await fillMaskedInput(itemInputs.nth(2), currencyDigits(1500));

    await expect(itensSection.getByText('R$ 3.000,00')).toBeVisible();
    await modal.getByRole('button', { name: 'Salvar Nota de Empenho' }).click();

    await expect(modal.getByText(neNumber)).toBeVisible({ timeout: 10_000 });

    const after = await readContractFinancials(page);
    expect(after.empenhado).toBeCloseTo(before.empenhado + 3000, 2);
    expect(after.saldo).toBeCloseTo(before.saldo, 2);
    expect(after.saldoExecucao).toBeCloseTo(before.saldoExecucao + 3000, 2);
  });

  test('exclusão de NE estorna o empenhado', async ({ page }) => {
    await openFirstContractDetail(page);
    const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /Contrato / }) });
    const before = await readContractFinancials(page);

    await modal.getByRole('button', { name: 'Empenhos', exact: true }).click();
    await modal.getByRole('button', { name: 'Nova Nota de Empenho' }).click();

    const neNumber = `E2E-DEL-${Date.now()}`;
    await modal.getByPlaceholder('Ex: 2025NE000192').fill(neNumber);
    const dadosNe = modal.locator('section').filter({ hasText: 'Dados da NE' });
    await dadosNe.locator('input[type="date"]').first().fill('2026-07-28');
    await modal.getByPlaceholder('Descrição do item').fill('Item para exclusão E2E');

    const itensSection = modal.locator('section').filter({ hasText: 'Itens da NE' });
    const itemInputs = itensSection.locator('input[type="text"]');
    await fillMaskedInput(itemInputs.nth(1), decimalDigits(1, 2));
    await fillMaskedInput(itemInputs.nth(2), currencyDigits(1000));
    await modal.getByRole('button', { name: 'Salvar Nota de Empenho' }).click();
    await expect(modal.getByText(neNumber)).toBeVisible({ timeout: 10_000 });

    const afterCreate = await readContractFinancials(page);
    expect(afterCreate.empenhado).toBeCloseTo(before.empenhado + 1000, 2);

    const noteCard = modal.locator('[data-testid="empenho-note-card"]').filter({ hasText: neNumber });
    await noteCard.getByTestId('empenho-delete').click();
    await page.getByRole('button', { name: 'Excluir empenho' }).click();

    await expect(modal.getByText(neNumber)).not.toBeVisible({ timeout: 10_000 });
    const afterDelete = await readContractFinancials(page);
    expect(afterDelete.empenhado).toBeCloseTo(before.empenhado, 2);
    expect(afterDelete.saldo).toBeCloseTo(before.saldo, 2);
    expect(afterDelete.saldoExecucao).toBeCloseTo(before.saldoExecucao, 2);
  });
});
