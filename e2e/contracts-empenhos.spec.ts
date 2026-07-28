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

import { test, expect, Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'gestor@gmail.com';
const PASSWORD = process.env.E2E_PASSWORD ?? '123456';
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

async function loginAsGestor(page: Page) {
  await page.goto(`${BASE}/login`);
  const acessar = page.getByRole('button', { name: 'Acessar o sistema' });
  if (await acessar.count()) await acessar.first().click();
  const entrarHeader = page.getByRole('button', { name: 'Entrar' });
  if (await entrarHeader.count()) await entrarHeader.first().click();
  await page.getByRole('textbox', { name: 'seunome@gmail.com' }).fill(EMAIL);
  await page.getByRole('textbox', { name: '••••••••' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Painel operacional')).toBeVisible({ timeout: 15000 });
}

async function goToContratos(page: Page) {
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Contratos')
    );
    btn?.click();
  });
  await expect(page.getByRole('heading', { name: 'Contratos', level: 1 })).toBeVisible();
}

async function openFirstContractDetail(page: Page) {
  await page.getByTestId('open-contract-detail').first().click();
  await expect(page.getByRole('heading', { name: /Contrato / })).toBeVisible({ timeout: 5000 });
}

test.describe('Contratos — Empenhos', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await goToContratos(page);
  });

  test('modal exibe abas Contrato e Empenhos com anexo PDF', async ({ page }) => {
    await openFirstContractDetail(page);
    await expect(page.getByRole('button', { name: 'Contrato' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Empenhos' })).toBeVisible();
    await expect(page.getByText('Anexar PDF do Contrato')).toBeVisible();
  });

  test('cadastro de NE incrementa empenhado (item laranja)', async ({ page }) => {
    await openFirstContractDetail(page);

    const empenhadoBefore = await page.locator('.fixed .text-amber-700.font-bold').first().textContent();

    await page.getByRole('button', { name: 'Empenhos' }).click();
    await page.getByRole('button', { name: 'Nova Nota de Empenho' }).click();

    const neNumber = `E2E-NE-${Date.now()}`;
    await page.getByPlaceholder('Ex: 2025NE000192').fill(neNumber);
    await page.locator('input[type="date"]').first().fill('2026-07-28');
    await page.getByPlaceholder('Descrição do item').fill('Item E2E Playwright');

    const itensSection = page.locator('section').filter({ hasText: 'Itens da NE' });
    await itensSection.locator('input[type="number"]').nth(0).fill('2');
    await itensSection.locator('input[type="number"]').nth(1).fill('1500');

    await expect(page.getByText('R$ 3.000,00')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar Nota de Empenho' }).click();

    await expect(page.getByText(neNumber)).toBeVisible({ timeout: 10000 });
    const empenhadoAfter = await page.locator('.fixed .text-amber-700.font-bold').first().textContent();

    expect(empenhadoAfter).not.toBe(empenhadoBefore);
    expect(empenhadoAfter).toContain('3.000');
  });
});
