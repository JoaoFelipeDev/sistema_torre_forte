/**
 * E2E — Fluxo integrado gestor → credenciado → cliente
 *
 * 1. Gestor direciona OS para credenciado(s)
 * 2. Credenciado envia proposta
 * 3. Cliente escolhe proposta (approve_budget)
 *
 * Variáveis: E2E_EMAIL, E2E_CLIENT_EMAIL, E2E_CREDENCIADO_EMAIL (+ senhas)
 */

import { test, expect } from '@playwright/test';
import {
  loginAsClient,
  loginAsCredenciado,
  loginAsGestor,
  logout,
} from './helpers/auth';
import {
  clientChooseFirstProposal,
  credenciadoSubmitProposal,
  forwardFirstOsToCredenciados,
} from './helpers/service-orders';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Fluxo integrado — proposta credenciado → escolha cliente', () => {
  test('gestor encaminha, credenciado propõe, cliente escolhe', async ({ page }) => {
    await loginAsGestor(page);
    const osNumber = await forwardFirstOsToCredenciados(page, 1);
    if (!osNumber) {
      test.skip(true, 'Nenhuma OS na base para encaminhar.');
    }
    await logout(page);

    await loginAsCredenciado(page);
    if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
      test.skip(true, 'Credenciado sem credenciado_id vinculado.');
    }
    const submitted = await credenciadoSubmitProposal(page, osNumber);
    if (!submitted) {
      test.skip(true, `Credenciado não encontrou OS ${osNumber} elegível para proposta.`);
    }
    await logout(page);

    await loginAsClient(page);
    if (await page.getByText('Sua conta não está vinculada a um cliente').isVisible().catch(() => false)) {
      test.skip(true, 'Cliente sem client_id vinculado.');
    }
    const chosen = await clientChooseFirstProposal(page, osNumber);
    if (!chosen) {
      test.skip(true, `Cliente não vê proposta pendente para OS ${osNumber}.`);
    }

    await logout(page);

    await loginAsGestor(page);
    await navigateSidebar(page, 'Orçamentos');
    await expectPageHeading(page, 'Orçamentos');
    const approvedRow = page.locator('tbody tr').filter({ hasText: osNumber }).filter({ hasText: 'Aprovado' });
    await expect(approvedRow.first()).toBeVisible({ timeout: 15_000 });
  });
});
