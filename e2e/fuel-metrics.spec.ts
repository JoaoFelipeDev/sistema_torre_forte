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

async function fillDecimal(locator: ReturnType<import('@playwright/test').Page['getByTestId']>, digits: string) {
  await locator.click({ clickCount: 3 });
  await locator.fill(digits);
}

async function fillCurrency(locator: ReturnType<import('@playwright/test').Page['getByTestId']>, cents: string) {
  await locator.click({ clickCount: 3 });
  await locator.fill(cents);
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

  test('modal de export permite escolher tipo e equipamento', async ({ page }) => {
    await page.getByRole('button', { name: 'Exportar' }).click();
    await expect(page.getByRole('heading', { name: 'Exportar Relatório' })).toBeVisible();
    await expect(page.getByTestId('export-filter-tipo')).toBeVisible();
    await expect(page.getByTestId('export-filter-equipamento')).toBeVisible();

    await page.getByTestId('export-filter-tipo').selectOption('embarcacao');
    await expect(page.getByText('FleetManager - Embarcações')).toBeVisible();
    await expect(page.getByText(/Consumo Médio \(l\/h\)/i).last()).toBeVisible();

    await page.getByTestId('export-filter-tipo').selectOption('veiculo');
    await expect(page.getByText('FleetManager - Veículos')).toBeVisible();
    await expect(page.getByText(/Consumo Médio \(km\/l\)/i).last()).toBeVisible();

    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('preview do modal calcula L/h, R$/h e autonomia (exemplo do vídeo)', async ({ page }) => {
    await page.getByRole('main').getByRole('button', { name: 'Embarcações' }).click();
    await page.getByRole('button', { name: 'Novo Abastecimento' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeVisible();
    await expect(page.getByTestId('fuel-odometer-start')).toBeVisible();

    // Modelo do cliente: 1000 L, 50 h, R$ 7,22 → 20 L/h e R$ 144,40/h
    await fillNumber(page.getByTestId('fuel-liters'), '1000');
    await fillDecimal(page.getByTestId('fuel-odometer-end'), '500');
    await fillCurrency(page.getByTestId('fuel-price-per-liter'), '722');
    await fillNumber(page.getByTestId('fuel-tank-capacity'), '1000');

    await expect(page.getByTestId('fuel-metrics-preview')).toBeVisible();
    await expect(page.getByTestId('fuel-metric-consumption')).toHaveText('20,00');
    await expect(page.getByTestId('fuel-metric-total-cost')).toContainText('7.220');
    await expect(page.getByTestId('fuel-metric-cost-rate')).toContainText('144');
    await expect(page.getByTestId('fuel-metric-autonomy')).toHaveText('50,00');
  });

  test('pré-preenche horímetro anterior com o último registro do equipamento', async ({ page }) => {
    test.skip(!hasSupabaseEnv(), 'Sem credenciais Supabase');

    const sb = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
    test.skip(!sb, 'Login gestor via API falhou');

    const { data: vessels } = await sb!
      .from('vessels')
      .select('id, name, client_id, hour_meter')
      .eq('status', 'ativo')
      .limit(1);
    test.skip(!vessels?.length, 'Nenhuma embarcação ativa');

    const vessel = vessels![0];
    const stamp = Date.now();
    const marker = `E2E-METER-${stamp}`;

    // Cria abastecimento base com horímetro atual 3000
    const { data: seed, error: seedErr } = await sb!.from('fuel_supplies').insert({
      client_id: vessel.client_id,
      asset_type: 'embarcacao',
      vessel_id: vessel.id,
      equipment_name: vessel.name,
      fuel_type: 'diesel',
      liters: 100,
      price_per_liter: 7,
      odometer_start: 2500,
      odometer_reading: 3000,
      distance_traveled: 500,
      fuel_consumption: 0.2,
      operating_cost_rate: 1.4,
      supply_date: new Date().toISOString(),
      notes: marker,
      full_tank: false,
    }).select('id').single();
    expect(seedErr).toBeNull();

    await page.getByRole('main').getByRole('button', { name: 'Embarcações' }).click();
    await page.getByRole('button', { name: 'Novo Abastecimento' }).click();
    await expect(page.getByTestId('fuel-vessel')).toBeVisible();
    await page.getByTestId('fuel-client').selectOption({ value: vessel.client_id });
    await page.getByTestId('fuel-vessel').selectOption({ value: vessel.id });

    await expect(page.getByTestId('fuel-odometer-start')).toHaveValue('3.000,0');

    await fillDecimal(page.getByTestId('fuel-odometer-end'), '35000');
    await expect(page.getByTestId('fuel-usage-delta')).toContainText('500');

    if (seed?.id) await sb!.from('fuel_supplies').delete().eq('id', seed.id);
    await page.getByRole('button', { name: 'Cancelar' }).click();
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

    await sb!.from('vessels').update({ tank_capacity_liters: 1000 }).eq('id', vessel.id);

    await page.getByRole('main').getByRole('button', { name: 'Embarcações' }).click();
    await page.getByRole('button', { name: 'Novo Abastecimento' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeVisible();
    await expect(page.getByTestId('fuel-vessel')).toBeVisible();

    await page.getByTestId('fuel-client').selectOption({ value: vessel.client_id });
    await page.getByTestId('fuel-vessel').selectOption({ value: vessel.id });
    await expect(page.getByTestId('fuel-tank-capacity')).toHaveValue('1000');

    await fillNumber(page.getByTestId('fuel-liters'), '1000');
    await fillDecimal(page.getByTestId('fuel-odometer-start'), '1000');
    await fillDecimal(page.getByTestId('fuel-odometer-end'), '1500');
    await fillCurrency(page.getByTestId('fuel-price-per-liter'), '722');

    await page.locator('textarea').fill(marker);

    await expect(page.getByTestId('fuel-metric-consumption')).toHaveText('20,00');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByRole('heading', { name: 'Novo Abastecimento' })).toBeHidden({ timeout: 15_000 });

    // Confirma no banco
    const { data: saved, error: saveErr } = await sb!
      .from('fuel_supplies')
      .select('id, liters, fuel_consumption, operating_cost_rate, tank_capacity_liters, distance_traveled, notes')
      .eq('notes', marker)
      .maybeSingle();

    expect(saveErr).toBeNull();
    expect(saved).toBeTruthy();
    expect(Number(saved!.liters)).toBe(1000);
    expect(Number(saved!.distance_traveled)).toBe(50);
    expect(Number(saved!.fuel_consumption)).toBeCloseTo(20, 2);
    expect(Number(saved!.operating_cost_rate)).toBeCloseTo(144.4, 1);
    expect(Number(saved!.tank_capacity_liters)).toBe(1000);

    // Cleanup
    if (saved?.id) {
      await sb!.from('fuel_supplies').delete().eq('id', saved.id);
    }
  });
});
