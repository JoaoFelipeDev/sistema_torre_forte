import { expect, Page } from '@playwright/test';

export const TEST_CHECKLIST_LOCATION_PREFIX = 'Checklist Teste E2E';

export function testChecklistLocation(runId: string): string {
  return `${TEST_CHECKLIST_LOCATION_PREFIX} ${runId}`;
}

export async function requireVesselForInspection(page: Page): Promise<boolean> {
  const vesselSelect = page.getByTestId('inspection-vessel');
  const count = await vesselSelect.locator('option').count();
  return count >= 2;
}

/** Preenche cabeçalho mínimo para salvar rascunho ou finalizar. */
export async function fillInspectionHeader(page: Page, location: string): Promise<void> {
  const vesselSelect = page.getByTestId('inspection-vessel');
  await vesselSelect.selectOption({ index: 1 });
  await page.locator('label').filter({ hasText: 'Local' }).locator('input').fill(location);
  const inspector = page.locator('label').filter({ hasText: 'Responsável' }).locator('input');
  const current = (await inspector.inputValue()).trim();
  if (!current) {
    await inspector.fill('Gestor E2E Teste');
  }
}

/** Marca todos os itens como OK (desktop + mobile duplicam botões — nth percorre todos). */
export async function markAllInspectionItemsOk(page: Page): Promise<void> {
  const okButtons = page.getByRole('button', { name: 'OK', exact: true });
  const count = await okButtons.count();
  for (let i = 0; i < count; i += 1) {
    await okButtons.nth(i).click();
  }
}

export async function finalizeInspectionAsApproved(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Aprovada para operação' }).click();
  await page.getByTestId('inspection-finalize').click();
  const confirm = page.getByRole('button', { name: 'Finalizar', exact: true });
  await expect(confirm).toBeVisible({ timeout: 5_000 });
  await confirm.click();
}

export async function saveInspectionDraft(page: Page): Promise<void> {
  await page.getByTestId('inspection-save-draft').click();
}
