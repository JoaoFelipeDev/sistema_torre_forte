/**
 * E2E — Isolamento RLS (smoke via UI)
 * Valida que cada perfil só enxerga módulos permitidos.
 */

import { test, expect } from '@playwright/test';
import { loginAsClient, loginAsCredenciado, loginAsGestor } from './helpers/auth';
import { navigateSidebar } from './helpers/navigation';

test.describe('RLS — isolamento por perfil (UI)', () => {
  test('credenciado não vê módulos do gestor', async ({ page }) => {
    await loginAsCredenciado(page);
    if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
      test.skip(true, 'Credenciado sem credenciado_id.');
    }

    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Contratos', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Auditoria', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Clientes', exact: true })).toHaveCount(0);

    await navigateSidebar(page, 'Financeiro');
    await expect(page.getByText('Saldo do Contrato')).toHaveCount(0);
    await expect(page.getByText('Total Aprovado')).toBeVisible();
  });

  test('cliente não vê módulos exclusivos do gestor', async ({ page }) => {
    await loginAsClient(page);
    if (await page.getByText('Sua conta não está vinculada a um cliente').isVisible().catch(() => false)) {
      test.skip(true, 'Cliente sem client_id.');
    }

    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Auditoria', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Orçamentos', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Usuários', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Cotações', exact: true })).toBeVisible();
  });

  test('gestor vê módulos administrativos', async ({ page }) => {
    await loginAsGestor(page);
    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Contratos', exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Auditoria', exact: true })).toBeVisible();
  });
});
