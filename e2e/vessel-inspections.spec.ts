/**
 * E2E — Checklist de inspeção de embarcação (gestor)
 *
 * Executar:
 *   npm run test:e2e -- e2e/vessel-inspections.spec.ts
 */

import { test, expect } from '@playwright/test';
import { loginAsClient, loginAsCredenciado, loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateMeuNegocio } from './helpers/navigation';
import {
  validateInspectionDraft,
  validateInspectionForFinalize,
  VESSEL_INSPECTION_TEMPLATE,
} from '../src/lib/vessel-inspection';

const RUN_ID = Date.now().toString(36);

test.describe('Inspeção de embarcação — regras', () => {
  test('validação exige identificação e todos os itens', () => {
    const header = {
      vessel_id: '',
      inspection_date: '',
      inspection_time: '',
      location: '',
      inspector_name: '',
      hour_meter: null,
      final_result: null,
      general_observation: '',
    };
    const draftErrors = validateInspectionDraft(header);
    expect(draftErrors.length).toBeGreaterThan(0);

    const items = VESSEL_INSPECTION_TEMPLATE.map((item) => ({
      itemKey: item.itemKey,
      status: null,
      observation: '',
    }));
    const completeHeader = {
      ...header,
      vessel_id: 'vessel-1',
      inspection_date: '2026-09-23',
      inspection_time: '09:00',
      location: 'Angra',
      inspector_name: 'Gestor',
      final_result: 'aprovada' as const,
    };
    const missingStatus = validateInspectionForFinalize(completeHeader, items);
    expect(missingStatus.some((error) => error.includes('status'))).toBeTruthy();

    const withNok = items.map((item, index) => ({
      ...item,
      status: index === 0 ? 'nok' as const : 'ok' as const,
      observation: '',
    }));
    const nokErrors = validateInspectionForFinalize(completeHeader, withNok);
    expect(nokErrors.some((error) => error.toLowerCase().includes('nok'))).toBeTruthy();

    const validItems = withNok.map((item) => ({
      ...item,
      observation: item.status === 'nok' ? 'Vazamento no casco' : '',
    }));
    expect(validateInspectionForFinalize(completeHeader, validItems)).toEqual([]);
  });
});

test.describe('Inspeção de embarcação — gestor', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Checklist Embarcação');
    await expectPageHeading(page, 'Checklist Embarcação');
  });

  test('lista inspeções e abre formulário', async ({ page }) => {
    await expect(page.getByTestId('vessel-inspections-page')).toBeVisible();
    await page.getByTestId('inspection-new').click();
    await expect(page.getByTestId('vessel-inspection-form')).toBeVisible();
    await expect(page.getByText('Informações da inspeção')).toBeVisible();
    await expect(page.getByText('Documentação')).toBeVisible();
    await expect(page.getByText('Comandos e navegação')).toBeVisible();
  });

  test('não finaliza sem status e exige observação em NOK', async ({ page }) => {
    await page.getByTestId('inspection-new').click();
    await page.getByTestId('inspection-finalize').click();
    await expect(page.getByText(/Selecione a embarcação|Informe o local|status/i).first()).toBeVisible();

    const vesselSelect = page.getByTestId('inspection-vessel');
    const options = vesselSelect.locator('option');
    if (await options.count() < 2) {
      test.skip(true, 'Nenhuma embarcação cadastrada para testar a inspeção.');
    }
    await vesselSelect.selectOption({ index: 1 });
    await page.locator('label').filter({ hasText: 'Local' }).locator('input').fill(`Cais E2E ${RUN_ID}`);

    const firstNok = page.getByRole('button', { name: 'NOK', exact: true }).first();
    await firstNok.click();
    await page.getByTestId('inspection-finalize').click();
    await expect(page.getByText(/status|NOK|observação/i).first()).toBeVisible();
  });

  test('cria, consulta e exporta PDF de uma inspeção', async ({ page }) => {
    await page.getByTestId('inspection-new').click();
    const vesselSelect = page.getByTestId('inspection-vessel');
    if (await vesselSelect.locator('option').count() < 2) {
      test.skip(true, 'Nenhuma embarcação cadastrada para testar a inspeção.');
    }
    await vesselSelect.selectOption({ index: 1 });
    await page.locator('label').filter({ hasText: 'Local' }).locator('input').fill(`Marina E2E ${RUN_ID}`);

    const okButtons = page.getByRole('button', { name: 'OK', exact: true });
    const count = await okButtons.count();
    for (let i = 0; i < count; i += 1) {
      await okButtons.nth(i).click();
    }
    await page.getByRole('button', { name: 'Aprovada para operação' }).click();
    await page.getByTestId('inspection-finalize').click();
    const confirm = page.getByRole('button', { name: 'Finalizar', exact: true });
    if (await confirm.isVisible().catch(() => false)) {
      await confirm.click();
    }

    await expect(page.getByTestId('vessel-inspection-detail')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Aprovada para operação').first()).toBeVisible();
    await expect(page.getByTestId('inspection-pdf')).toBeVisible();
  });
});

test.describe('Inspeção de embarcação — isolamento', () => {
  test('cliente não vê checklist de embarcação', async ({ page }) => {
    await loginAsClient(page);
    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Checklist Embarcação', exact: true })).toHaveCount(0);
  });

  test('credenciado não vê checklist de embarcação', async ({ page }) => {
    await loginAsCredenciado(page);
    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Checklist Embarcação', exact: true })).toHaveCount(0);
  });
});
