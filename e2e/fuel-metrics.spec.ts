/**
 * E2E — Métricas de abastecimento (modelo do vídeo)
 * Embarcação: 1000 L / 50 h / R$ 7,22 → 20 L/h, R$ 144,40/h, autonomia 50 h
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';
import { createSignedInClient, hasSupabaseEnv } from './helpers/supabase-client';
import { GESTOR_EMAIL, GESTOR_PASSWORD } from './helpers/auth';

async function fillNumber(locator: ReturnType<import('@playwright/test').Page['getByTestId']>, value: string) {
  await locator.click({ clickCount: 3 });
  await locator.fill(value);
}

test.describe('Abastecimentos — métricas', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Abastecimentos');
    await expectPageHeading(page, 'Abastecimentos');
  });

  test('exibe KPIs de consumo, custo operacional e autonomia', async ({ page }) => {
    await expect(page.getByText(/Consumo Médio/i).first()).toBeVisible();
    await expect(page.getByText(/Custo Médio \(R\$\/km\)|Custo Médio \(R\$\/h\)/i).first()).toBeVisible();
    await expect(page.getByText(/Autonomia Média/i).first()).toBeVisible();
    await expect(page.getByRole('main').getByRole('columnheader', { name: 'R$/Km', exact: true })).toBeVisible();
  });

  test('preview do modal calcula L/h, R$/h e autonomia (exemplo do vídeo)', async ({ page }) => {
    await page.getByRole('main').getByRole('button', { name: 'Embarcações' }).click();
    await page.getByRole('button', { name: 'Novo Abastecimento' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeVisible();
    await expect(page.getByTestId('fuel-odometer-start')).toBeVisible();

    await fillNumber(page.getByTestId('fuel-odometer-start'), '150');
    await fillNumber(page.getByTestId('fuel-odometer-end'), '200');
    await fillNumber(page.getByTestId('fuel-liters'), '1000');
    await fillNumber(page.getByTestId('fuel-price-per-liter'), '7.22');
    await fillNumber(page.getByTestId('fuel-tank-capacity'), '1000');

    await expect(page.getByTestId('fuel-usage-delta')).toContainText('50');
    await expect(page.getByTestId('fuel-metrics-preview')).toBeVisible();
    await expect(page.getByTestId('fuel-metric-consumption')).toHaveText('20,00');
    await expect(page.getByTestId('fuel-metric-total-cost')).toContainText('7.220');
    await expect(page.getByTestId('fuel-metric-cost-rate')).toContainText('144');
    await expect(page.getByTestId('fuel-metric-autonomy')).toHaveText('50,00');
  });

  test('salva abastecimento de embarcação com métricas persistidas', async ({ page }) => {
    test.skip(!hasSupabaseEnv(), 'Sem credenciais Supabase');

    const sb = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
    test.skip(!sb, 'Login gestor via API falhou');

    const { data: vessels, error } = await sb!
      .from('vessels')
      .select('id, name, client_id')
      .eq('status', 'ativo')
      .limit(1);
    test.skip(!!error || !vessels?.length, 'Nenhuma embarcação ativa na base');

    const vessel = vessels![0];
    const stamp = Date.now();
    const marker = `E2E-FUEL-${stamp}`;

    await page.getByRole('main').getByRole('button', { name: 'Embarcações' }).click();
    await page.getByRole('button', { name: 'Novo Abastecimento' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeVisible();
    await expect(page.getByTestId('fuel-vessel')).toBeVisible();

    await page.getByTestId('fuel-client').selectOption({ value: vessel.client_id });
    await page.getByTestId('fuel-vessel').selectOption({ value: vessel.id });

    await fillNumber(page.getByTestId('fuel-odometer-start'), '150');
    await fillNumber(page.getByTestId('fuel-odometer-end'), '200');
    await fillNumber(page.getByTestId('fuel-liters'), '1000');
    await fillNumber(page.getByTestId('fuel-price-per-liter'), '7.22');
    await fillNumber(page.getByTestId('fuel-tank-capacity'), '1000');

    await page.locator('textarea').fill(marker);

    await expect(page.getByTestId('fuel-metric-consumption')).toHaveText('20,00');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeHidden({ timeout: 15_000 });

    // Confirma no banco
    const { data: saved, error: saveErr } = await sb!
      .from('fuel_supplies')
      .select('id, liters, fuel_consumption, operating_cost_rate, tank_capacity_liters, odometer_start, odometer_reading, notes')
      .eq('notes', marker)
      .maybeSingle();

    expect(saveErr).toBeNull();
    expect(saved).toBeTruthy();
    expect(Number(saved!.liters)).toBe(1000);
    expect(Number(saved!.odometer_start)).toBe(150);
    expect(Number(saved!.odometer_reading)).toBe(200);
    expect(Number(saved!.fuel_consumption)).toBeCloseTo(20, 2);
    expect(Number(saved!.operating_cost_rate)).toBeCloseTo(144.4, 1);
    expect(Number(saved!.tank_capacity_liters)).toBe(1000);

    // Cleanup
    if (saved?.id) {
      await sb!.from('fuel_supplies').delete().eq('id', saved.id);
    }
  });
});
