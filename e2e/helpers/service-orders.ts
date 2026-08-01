import { expect, Page } from '@playwright/test';
import { formatCurrencyBRL } from './currency';
import { expectPageHeading, navigateSidebar } from './navigation';

const PROPOSAL_UNIT_PRICE = 1_800;

export async function openFirstServiceOrderDetail(page: Page) {
  await navigateSidebar(page, 'Ordens de Serviço');
  await expectPageHeading(page, 'Ordens de Serviço');

  const verBtn = page.locator('tbody tr').first().getByRole('button', { name: 'Ver' });
  if (await verBtn.count() === 0) {
    return null;
  }

  const osNumber = (await page.locator('tbody tr').first().locator('td').nth(0).textContent())?.trim() ?? '';
  await verBtn.click();
  await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();
  return osNumber;
}

/** Fluxo 1 gestor: convida credenciado(s) para cotar na OS aberta. */
export async function forwardFirstOsToCredenciados(page: Page, count = 1): Promise<string | null> {
  const osNumber = await openFirstServiceOrderDetail(page);
  if (!osNumber) return null;

  const checkboxes = page.locator('.fixed.inset-0 input[type="checkbox"]');
  if (await checkboxes.count() === 0) {
    await page.keyboard.press('Escape');
    return osNumber;
  }

  const toCheck = Math.min(count, await checkboxes.count());
  for (let i = 0; i < toCheck; i++) {
    await checkboxes.nth(i).check();
  }

  const forwardBtn = page.getByRole('button', { name: /Direcionar cotação/ });
  if (await forwardBtn.isEnabled()) {
    await forwardBtn.click();
    await expect(page.getByText('Aguard. Orçamento').first()).toBeVisible({ timeout: 15_000 });
  }

  await page.keyboard.press('Escape');
  return osNumber;
}

export async function credenciadoSubmitProposal(page: Page, osNumber?: string) {
  await navigateSidebar(page, 'Solicitações');
  await expectPageHeading(page, 'Minhas Solicitações');

  await page.getByRole('button', { name: 'Aguardando Orçamento' }).click();

  const card = osNumber
    ? page.locator('.card').filter({ hasText: osNumber }).first()
    : page.locator('.card').filter({ hasText: /^OS-/ }).first();

  if (await card.count() === 0) {
    return false;
  }

  await card.click();
  const sendBtn = card.getByRole('button', { name: 'Enviar Proposta' });
  if (await sendBtn.count() === 0) {
    return false;
  }

  await sendBtn.click();
  await expect(page.getByRole('heading', { name: /^Proposta —/ })).toBeVisible();

  await page.getByPlaceholder('Ex: Filtro de óleo').fill(`Item E2E ${Date.now()}`);
  await page.locator('input[type="number"]').nth(1).fill(String(PROPOSAL_UNIT_PRICE));
  await expect(page.getByText(formatCurrencyBRL(PROPOSAL_UNIT_PRICE)).first()).toBeVisible();

  await page.getByRole('button', { name: 'Enviar Proposta' }).last().click();
  await expect(page.getByRole('heading', { name: /^Proposta —/ })).not.toBeVisible({ timeout: 15_000 });

  await expect(card.getByText('Proposta enviada')).toBeVisible({ timeout: 10_000 });
  return true;
}

export async function clientChooseFirstProposal(page: Page, osNumber: string) {
  await navigateSidebar(page, 'Cotações');
  await expectPageHeading(page, 'Cotações e Propostas');

  await expect(page.locator('.animate-spin')).toHaveCount(0, { timeout: 15_000 });

  const group = page.locator('.card').filter({ hasText: osNumber }).first();
  if (await group.count() === 0) {
    return false;
  }

  await expect(group).toBeVisible({ timeout: 10_000 });
  await group.getByRole('button').first().click();
  const chooseBtn = group.getByRole('button', { name: 'Escolher' }).first();
  await expect(chooseBtn).toBeVisible({ timeout: 10_000 });
  await chooseBtn.click();
  await page.getByRole('button', { name: 'Escolher esta proposta' }).click();
  await page.getByRole('button', { name: 'Confirmar escolha' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar escolha' })).not.toBeVisible({ timeout: 15_000 });
  return true;
}
