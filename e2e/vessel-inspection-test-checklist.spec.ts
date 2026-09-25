/**
 * Cria uma inspeção de teste real no Supabase (gestor).
 *
 * Executar:
 *   npm run test:e2e -- e2e/vessel-inspection-test-checklist.spec.ts
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor, GESTOR_EMAIL, GESTOR_PASSWORD } from './helpers/auth';
import { expectPageHeading, navigateMeuNegocio } from './helpers/navigation';
import { createSignedInClient, hasSupabaseEnv } from './helpers/supabase-client';
import {
  fillInspectionHeader,
  finalizeInspectionAsApproved,
  markAllInspectionItemsOk,
  requireVesselForInspection,
  testChecklistLocation,
} from './helpers/vessel-inspection';

const RUN_ID = `${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}`;
const LOCATION = testChecklistLocation(RUN_ID);

test.describe('Checklist de teste (seed via UI)', () => {
  test('cria inspeção finalizada de teste e confirma gravação', async ({ page }) => {
    test.setTimeout(120_000);

    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Checklist Embarcação');
    await expectPageHeading(page, 'Checklist Embarcação');

    await page.getByTestId('inspection-new').click();
    await expect(page.getByTestId('vessel-inspection-form')).toBeVisible();

    if (!(await requireVesselForInspection(page))) {
      test.skip(true, 'Cadastre ao menos uma embarcação em Frota para gerar o checklist de teste.');
    }

    await fillInspectionHeader(page, LOCATION);
    await markAllInspectionItemsOk(page);
    await finalizeInspectionAsApproved(page);

    await expect(page.getByTestId('vessel-inspection-detail')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(LOCATION)).toBeVisible();
    await expect(page.getByText('Finalizada').first()).toBeVisible();
    await expect(page.getByText('Aprovada para operação').first()).toBeVisible();

    if (hasSupabaseEnv()) {
      const sb = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
      expect(sb).not.toBeNull();
      const { data: rows, error } = await sb!
        .from('vessel_inspections')
        .select('id, location, status, final_result, vessel_inspection_items(id, status)')
        .eq('location', LOCATION)
        .limit(1);
      expect(error).toBeNull();
      expect(rows?.length).toBe(1);
      const inspection = rows![0];
      expect(inspection.status).toBe('finalizada');
      expect(inspection.final_result).toBe('aprovada');
      const items = inspection.vessel_inspection_items as { id: string; status: string | null }[] | null;
      expect(items?.length ?? 0).toBeGreaterThan(40);
      expect(items?.every((item) => item.status === 'ok')).toBeTruthy();
    }

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByTestId('vessel-inspections-page')).toBeVisible();
    await page.getByPlaceholder(/Buscar por embarcação/i).fill('Checklist Teste E2E');
    await expect(page.getByTestId('vessel-inspections-page').locator('tbody').getByText('Finalizada').first())
      .toBeVisible({ timeout: 10_000 });
  });
});
