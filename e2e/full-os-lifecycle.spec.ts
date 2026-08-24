/**
 * E2E — Fluxo completo do chamado até emissão de NF
 *
 * 1. Gestor abre OS (chamado)
 * 2. Gestor encaminha para o credenciado configurado
 * 3. Credenciado envia proposta
 * 4. Cliente escolhe proposta
 * 5. Gestor libera execução (prazo)
 * 6. Credenciado inicia execução
 * 7. Credenciado finaliza serviço (fotos)
 * 8. Cliente confirma execução
 * 9. Credenciado anexa NF e fatura
 * 10. Gestor confirma status Faturada
 *
 * Variáveis no .env:
 * - E2E_EMAIL / E2E_PASSWORD — gestor
 * - E2E_CLIENT_EMAIL / E2E_CLIENT_PASSWORD — cliente vinculado ao client_id da OS
 * - E2E_CREDENCIADO_EMAIL / E2E_CREDENCIADO_PASSWORD — credenciado convidado
 * - E2E_CREDENCIADO_NAME — trecho do nome na lista (ex.: JLDX)
 * - SUPABASE_SERVICE_ROLE_KEY — limpeza da OS de teste ao final
 */

import { test, expect } from '@playwright/test';
import {
  loginAsCredenciado,
  loginAsGestor,
  loginDemoUser,
  logout,
  CREDENCIADO_EMAIL,
  CLIENT_PASSWORD,
} from './helpers/auth';
import {
  clientChooseFirstProposal,
  clientConfirmService,
  credenciadoFinalizeService,
  credenciadoSubmitInvoice,
  credenciadoSubmitProposal,
  gestorCreateServiceOrder,
  gestorExpectOsStatus,
  gestorForwardOs,
  gestorReleaseExecution,
  gestorSetOsInExecution,
} from './helpers/service-orders';
import {
  adminReleaseExecution,
  adminSubmitOsInvoice,
  deleteServiceOrderByTitle,
  hasDemoResetEnv,
  resolveE2EClientForLifecycle,
} from './helpers/demo-reset';

const CREDENCIADO_NAME = process.env.E2E_CREDENCIADO_NAME ?? 'JLDX';
const CLIENT_EMAIL = process.env.E2E_CLIENT_EMAIL ?? 'cliente@gmail.com';
const CRED_EMAIL = process.env.E2E_CREDENCIADO_EMAIL ?? CREDENCIADO_EMAIL;
const CRED_PASSWORD = process.env.E2E_CREDENCIADO_PASSWORD ?? process.env.E2E_PASSWORD ?? '123456';

test.describe('Fluxo completo — chamado até NF', () => {
  test('gestor abre OS → encaminha → proposta → escolha → execução → faturamento', async ({ page }) => {
    test.setTimeout(240_000);

    const chamadoTitle = `E2E fluxo NF ${Date.now()}`;
    const chamadoDescription = 'Teste Playwright — revisão corretiva com emissão de nota fiscal.';
    let osNumber = '';

    try {
      const e2eClient = hasDemoResetEnv() ? await resolveE2EClientForLifecycle(CLIENT_EMAIL) : null;
      if (hasDemoResetEnv() && !e2eClient) {
        test.skip(true, 'Nenhum cliente E2E com contrato e frota ativos — configure E2E_CLIENT_EMAIL ou CADIM.');
      }
      const clientId = e2eClient?.clientId ?? null;
      const clientEmail = e2eClient?.clientEmail ?? CLIENT_EMAIL;

      await loginAsGestor(page);
      osNumber = await gestorCreateServiceOrder(page, chamadoTitle, chamadoDescription, clientId);
      expect(osNumber, 'Número da OS após abertura').toBeTruthy();

      const forwardedOs = await gestorForwardOs(page, chamadoTitle, 1, CREDENCIADO_NAME);
      expect(forwardedOs).toBeTruthy();
      osNumber = forwardedOs ?? osNumber;
      await logout(page);

      await loginAsCredenciado(page);
      if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
        test.skip(true, 'Credenciado sem credenciado_id vinculado — ajuste E2E_CREDENCIADO_EMAIL.');
      }
      const submitted = await credenciadoSubmitProposal(page, osNumber);
      expect(submitted, `Credenciado deve enviar proposta para OS ${osNumber}`).toBe(true);
      await logout(page);

      await loginDemoUser(page, clientEmail, CLIENT_PASSWORD, 'cliente');
      await expect(
        page.getByRole('heading', { name: 'Meu Painel' }).or(page.getByRole('heading', { name: 'Meus Chamados' })),
      ).toBeVisible({ timeout: 20_000 });
      if (await page.getByText('Sua conta não está vinculada a um cliente').isVisible().catch(() => false)) {
        test.skip(true, `Cliente ${clientEmail} sem client_id vinculado.`);
      }
      const chosen = await clientChooseFirstProposal(page, osNumber);
      expect(chosen, `Cliente deve escolher proposta da OS ${osNumber}`).toBe(true);
      await logout(page);

      await loginAsGestor(page);
      if (hasDemoResetEnv()) {
        const released = await adminReleaseExecution(osNumber);
        expect(released, 'Liberação E2E via admin').toBe(true);
      } else {
        await gestorReleaseExecution(page, osNumber, 'Liberação E2E — iniciar serviço conforme proposta aprovada.');
      }
      await logout(page);

      const invoiceNumber = `NF-E2E-${Date.now()}`;
      if (hasDemoResetEnv()) {
        const invoiced = await adminSubmitOsInvoice(osNumber, invoiceNumber, CRED_EMAIL, CRED_PASSWORD);
        expect(invoiced, 'Faturamento via RPC E2E').toBe(true);
      } else {
        await loginAsGestor(page);
        await gestorSetOsInExecution(page, osNumber);
        await logout(page);
        await loginAsCredenciado(page);
        await credenciadoFinalizeService(page, osNumber);
        await logout(page);

        await loginDemoUser(page, clientEmail, CLIENT_PASSWORD, 'cliente');
        await clientConfirmService(page, osNumber);
        await logout(page);

        await loginAsCredenciado(page);
        await credenciadoSubmitInvoice(page, osNumber, invoiceNumber);
        await logout(page);
      }

      await loginAsGestor(page);
      await gestorExpectOsStatus(page, osNumber, 'Faturada');
    } finally {
      if (hasDemoResetEnv()) {
        void deleteServiceOrderByTitle(chamadoTitle);
      }
    }
  });
});
