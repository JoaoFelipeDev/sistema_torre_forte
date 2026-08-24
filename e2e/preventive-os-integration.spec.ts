/**
 * E2E — Integração Plano Preventivo ↔ OS
 *
 * Cenário: plano com próx. venc. 100h → OS aberta → orçamento aprovado →
 * execução → finalização com 105h → plano recalculado para 205h.
 *
 * Requer: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, usuário gestor (E2E_EMAIL)
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateSidebar, dismissUrgentModalIfPresent } from './helpers/navigation';
import { decimalDigits, fillMaskedInput } from './helpers/masked-inputs';
import {
  E2E_EXPECTED_NEXT_DUE,
  E2E_METER_AT_COMPLETION,
  E2E_METER_AT_OPEN,
  E2E_PREVENTIVE_PLAN_TITLE,
  E2E_PREVENTIVE_OS_TITLE_PREFIX,
  cleanupPreventiveOsFixture,
  fastForwardOsToApproved,
  findOsIdByPlanId,
  getOsMeterAtCompletion,
  getPlanNextDueValue,
  hasServiceRoleEnv,
  setupPreventiveOsFixture,
} from './helpers/preventive-os';

test.describe('Preventiva ↔ OS — recálculo na conclusão', () => {
  let planId: string;
  let credenciadoId: string;

  test.beforeAll(async () => {
    if (!hasServiceRoleEnv()) return;
    const fixture = await setupPreventiveOsFixture();
    if (!fixture) return;
    planId = fixture.planId;
    credenciadoId = fixture.credenciadoId;
  });

  test.afterAll(async () => {
    if (planId) await cleanupPreventiveOsFixture(planId);
  });

  test('OS preventiva finalizada recalcula plano com horímetro real (105h → próx. 205h)', async ({ page }) => {
    if (!hasServiceRoleEnv() || !planId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY e embarcação/contrato/credenciado na base.');
    }

    await loginAsGestor(page);

    await navigateSidebar(page, 'Preventiva');
    await expectPageHeading(page, 'Manutenção Preventiva');

    const planRow = page.locator('tbody tr').filter({ hasText: E2E_PREVENTIVE_PLAN_TITLE }).first();
    await expect(planRow).toBeVisible({ timeout: 15_000 });
    await dismissUrgentModalIfPresent(page);
    await planRow.locator('button[title="Abrir OS preventiva"]').click();

    await expect(page.getByRole('heading', { name: 'Nova Ordem de Serviço' })).toBeVisible({ timeout: 10_000 });

    await expect(page.getByTestId('os-meter-at-open')).toHaveValue(
      E2E_METER_AT_OPEN.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    );

    await dismissUrgentModalIfPresent(page);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('heading', { name: 'Nova Ordem de Serviço' })).not.toBeVisible({ timeout: 15_000 });

    const osId = await findOsIdByPlanId(planId);
    expect(osId, 'OS criada com preventive_plan_id').toBeTruthy();

    const budgetId = await fastForwardOsToApproved(osId!, credenciadoId);
    expect(budgetId, 'approve_budget via RPC').toBeTruthy();

    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');

    const osRow = page.locator('tbody tr').filter({ hasText: E2E_PREVENTIVE_OS_TITLE_PREFIX }).first();
    await expect(osRow).toBeVisible({ timeout: 15_000 });
    await osRow.getByRole('button', { name: 'Ver' }).click();

    await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();

    const emExecucaoBtn = page.getByTestId('os-status-em_execucao');
    await expect(emExecucaoBtn).toBeEnabled({ timeout: 10_000 });
    await emExecucaoBtn.click();
    await expect(page.getByTestId('os-status-em_execucao')).toHaveClass(/bg-brass-500/, { timeout: 10_000 });

    const finalizarBtn = page.getByTestId('os-status-finalizada');
    await expect(finalizarBtn).toBeEnabled();
    await finalizarBtn.click();

    await expect(page.getByRole('heading', { name: /Finalizar OS-/ })).toBeVisible();
    await fillMaskedInput(page.getByTestId('os-completion-meter'), decimalDigits(E2E_METER_AT_COMPLETION, 1));
    await page.getByTestId('os-confirm-finalize').click();

    await expect(page.getByText(/plano preventivo recalculado/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('os-status-finalizada')).toHaveClass(/bg-brass-500/);

    const nextDue = await getPlanNextDueValue(planId);
    expect(nextDue).toBe(E2E_EXPECTED_NEXT_DUE);

    const completionMeter = await getOsMeterAtCompletion(osId!);
    expect(completionMeter).toBe(E2E_METER_AT_COMPLETION);
  });

  test('backend bloqueia em_execucao sem orçamento aprovado', async ({ page }) => {
    if (!hasServiceRoleEnv() || !planId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY.');
    }

    await setupPreventiveOsFixture();
    await loginAsGestor(page);

    await navigateSidebar(page, 'Preventiva');
    const planRow = page.locator('tbody tr').filter({ hasText: E2E_PREVENTIVE_PLAN_TITLE }).first();
    await dismissUrgentModalIfPresent(page);
    await planRow.locator('button[title="Abrir OS preventiva"]').click();
    await dismissUrgentModalIfPresent(page);
    await page.getByRole('button', { name: 'Salvar' }).click();

    await navigateSidebar(page, 'Ordens de Serviço');
    const osRow = page.locator('tbody tr').filter({ hasText: E2E_PREVENTIVE_OS_TITLE_PREFIX }).first();
    await osRow.getByRole('button', { name: 'Ver' }).click();

    const emExecucaoBtn = page.getByTestId('os-status-em_execucao');
    await expect(emExecucaoBtn).toBeDisabled();
  });
});
