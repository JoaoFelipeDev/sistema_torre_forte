/**
 * E2E — Simulação com massa de demo (4 clientes, 12 credenciados)
 *
 * Pré-requisito: npm run seed:demo
 */

import { test, expect } from '@playwright/test';
import {
  loginAsGestor,
  logout,
  openLogin,
  selectLoginRole,
  type LoginRole,
} from './helpers/auth';
import {
  clientChooseFirstProposal,
  credenciadoSubmitProposal,
} from './helpers/service-orders';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';
import { DEMO_OS_TITLE, hasDemoResetEnv, resetDemoOsFlow } from './helpers/demo-reset';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? process.env.E2E_PASSWORD ?? '123456';
const DEMO_CLIENT = process.env.E2E_DEMO_CLIENT_EMAIL ?? 'sim.cliente1@torreforte.test';
const DEMO_CRED = process.env.E2E_DEMO_CRED_EMAIL ?? 'sim.cred01@torreforte.test';

async function loginDemo(page: import('@playwright/test').Page, email: string, role: LoginRole) {
  const onForm = await page.getByRole('heading', { name: 'Entrar' }).isVisible().catch(() => false);
  const onRoles = await page.getByTestId('login-role-select').isVisible().catch(() => false);
  if (!onForm && !onRoles) {
    await openLogin(page);
    await selectLoginRole(page, role);
  } else if (onRoles) {
    await selectLoginRole(page, role);
  } else {
    await page.getByRole('button', { name: 'Trocar perfil' }).click();
    await selectLoginRole(page, role);
  }
  await page.getByPlaceholder('seunome@gmail.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test.describe('Simulação demo — massa de clientes e credenciados', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('gestor vê pelo menos 4 clientes e 12 credenciados', async ({ page }) => {
    await navigateSidebar(page, 'Clientes');
    await expectPageHeading(page, 'Clientes');
    const clientRows = page.locator('tbody tr');
    await expect(clientRows.first()).toBeVisible({ timeout: 10_000 });
    expect(await clientRows.count()).toBeGreaterThanOrEqual(4);

    await navigateSidebar(page, 'Credenciados');
    await expectPageHeading(page, 'Credenciados');
    const credRows = page.locator('tbody tr');
    await expect(credRows.first()).toBeVisible({ timeout: 10_000 });
    expect(await credRows.count()).toBeGreaterThanOrEqual(12);
  });

  test('mapa exibe credenciados da massa demo', async ({ page }) => {
    await navigateSidebar(page, 'Mapa');
    await expectPageHeading(page, 'Mapa de Credenciados e Postos');
    await expect(page.getByText('Credenciados').first()).toBeVisible();
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('Simulação demo — fluxo licitação (cliente 1 + cred 01)', () => {
  test.beforeEach(async () => {
    if (hasDemoResetEnv()) {
      await resetDemoOsFlow();
    }
  });

  test('gestor encaminha → credenciado propõe → cliente escolhe', async ({ page }) => {
    test.setTimeout(120_000);
    await loginAsGestor(page);

    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');

    await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(DEMO_OS_TITLE);

    const demoRow = page.locator('tbody tr').filter({ hasText: DEMO_OS_TITLE }).first();
    await expect(demoRow).toBeVisible({ timeout: 10_000 });

    await demoRow.getByRole('button', { name: 'Ver' }).click();
    await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();

    const modal = page.locator('.fixed.inset-0').filter({
      has: page.getByRole('heading', { name: /^OS / }),
    });
    const checkboxes = modal.locator('input[type="checkbox"]');
    await expect(checkboxes.first()).toBeVisible({ timeout: 10_000 });

    const total = await checkboxes.count();
    const toInvite = Math.min(8, total);
    for (let i = 0; i < toInvite; i++) {
      await checkboxes.nth(i).check();
    }

    const forwardBtn = modal.getByRole('button', { name: /Direcionar cotação/ });
    await expect(forwardBtn).toBeEnabled();
    await forwardBtn.click();
    await expect(modal.locator('.badge').filter({ hasText: 'Aguard. Orçamento' })).toBeVisible({ timeout: 15_000 });

    const heading = await page.getByRole('heading', { name: /^OS / }).textContent();
    const osLabel = heading?.replace(/^OS\s+/i, '').trim() ?? '';

    await modal.locator('.border-b button').click();
    await expect(modal).not.toBeVisible({ timeout: 5_000 });
    await logout(page);

    await loginDemo(page, DEMO_CRED, 'credenciado');
    await expect(page.getByText('Credenciado').first()).toBeVisible({ timeout: 20_000 });

    const submitted = await credenciadoSubmitProposal(page, osLabel || undefined);
    expect(submitted, `Credenciado ${DEMO_CRED} deve enviar proposta`).toBe(true);
    await logout(page);

    await loginDemo(page, DEMO_CLIENT, 'cliente');
    await expect(page.getByText('Cliente').first()).toBeVisible({ timeout: 20_000 });

    const chosen = await clientChooseFirstProposal(page, osLabel);
    expect(chosen, `Cliente ${DEMO_CLIENT} deve escolher proposta`).toBe(true);
    await logout(page);

    await loginAsGestor(page);
    await navigateSidebar(page, 'Orçamentos');
    await expectPageHeading(page, 'Orçamentos');
    const approvedRow = page.locator('tbody tr').filter({ hasText: osLabel }).filter({ hasText: 'Aprovado' });
    await expect(approvedRow.first()).toBeVisible({ timeout: 15_000 });
  });
});
