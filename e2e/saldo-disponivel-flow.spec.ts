/**
 * E2E investigativo — Saldo Disponível ao longo do ciclo da OS
 *
 * Cliente: jocelio1@gmail.com
 * Credenciado: triaxsolucoes@gmail.com (razão social: JLDX SOLUÇÕES INTEGRADAS LTDA)
 * Gestor: E2E_EMAIL do .env (padrão gestor@gmail.com)
 * Senha: 123456
 *
 * Captura o KPI "Saldo Disponível" do cliente antes/depois de:
 *   - aceitar proposta
 *   - confirmar execução
 *   - pagamento (comprovante)
 *
 * Rode:
 *   $env:E2E_CLIENT_EMAIL='jocelio1@gmail.com'
 *   $env:E2E_CREDENCIADO_EMAIL='triaxsolucoes@gmail.com'
 *   $env:E2E_CREDENCIADO_NAME='JLDX'
 *   npx playwright test e2e/saldo-disponivel-flow.spec.ts --reporter=list
 */

import { test, expect, Page } from '@playwright/test';
import {
  dismissUrgentAlert,
  loginAsGestor,
  loginDemoUser,
  logout,
} from './helpers/auth';
import { parseCurrencyBRL } from './helpers/currency';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';
import {
  clientChooseFirstProposal,
  clientConfirmService,
  clientOpenChamado,
  credenciadoFinalizeService,
  credenciadoStartExecution,
  credenciadoSubmitInvoice,
  credenciadoSubmitProposal,
  gestorForwardOs,
  gestorReleaseExecution,
} from './helpers/service-orders';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PROOF = join(__dirname, 'fixtures/test-nf.pdf');

const CLIENT_EMAIL = process.env.E2E_CLIENT_EMAIL ?? 'jocelio1@gmail.com';
const CLIENT_PASSWORD = process.env.E2E_CLIENT_PASSWORD ?? '123456';
const CRED_EMAIL = process.env.E2E_CREDENCIADO_EMAIL ?? 'triaxsolucoes@gmail.com';
const CRED_PASSWORD = process.env.E2E_CREDENCIADO_PASSWORD ?? '123456';
const CRED_NAME = process.env.E2E_CREDENCIADO_NAME ?? 'JLDX';

type Snapshot = {
  label: string;
  saldo: number;
  gasto: number;
  contrato: number;
  saldoSubtitle: string;
};

async function readClientKpis(page: Page): Promise<Snapshot> {
  await navigateSidebar(page, 'Dashboard');
  await dismissUrgentAlert(page);
  await expect(page.getByTestId('cliente-kpi-saldo')).toBeVisible({ timeout: 20_000 });
  // animações do KPI — espera estabilizar
  await page.waitForTimeout(1_200);
  const saldoCard = page.getByTestId('cliente-kpi-saldo');
  const saldoText = await saldoCard.locator('span').last().textContent();
  const gastoText = await page.getByTestId('cliente-kpi-gasto').locator('span').last().textContent();
  const contratoText = await page.getByTestId('cliente-kpi-contratado').locator('span').last().textContent();
  const saldoSubtitle = (await saldoCard.locator('p').last().textContent())?.trim() ?? '';
  return {
    label: 'dashboard',
    saldo: parseCurrencyBRL(saldoText),
    gasto: parseCurrencyBRL(gastoText),
    contrato: parseCurrencyBRL(contratoText),
    saldoSubtitle,
  };
}

async function readOsRowSummary(page: Page, osNumber: string): Promise<string> {
  await navigateSidebar(page, 'Chamados');
  await expectPageHeading(page, 'Meus Chamados');
  await dismissUrgentAlert(page);
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });
  const text = ((await row.innerText()) ?? '').replace(/\s+/g, ' ').trim();
  return text;
}

async function clientPayOs(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Chamados');
  await expectPageHeading(page, 'Meus Chamados');
  await dismissUrgentAlert(page);
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr, .card').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });

  const payList = page.getByTestId('client-pay-os-list');
  if (await payList.isVisible().catch(() => false)) {
    await payList.click();
  } else {
    await row.getByRole('button', { name: 'Ver' }).click();
    await page.getByTestId('client-pay-os').click();
  }

  const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /^Pagar/ }) });
  await expect(modal).toBeVisible({ timeout: 10_000 });

  const panel = modal.getByTestId('os-attachments-panel');
  await panel.locator('select.form-select').selectOption('comprovante_pagamento');
  await panel.locator('input[type="file"]').setInputFiles(FIXTURE_PROOF);
  await expect(modal.getByText(/Comprovante anexado/i)).toBeVisible({ timeout: 25_000 });

  await modal.getByTestId('client-payment-confirm').click();
  await expect(modal).not.toBeVisible({ timeout: 20_000 });
}

async function gestorValidatePayment(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await dismissUrgentAlert(page);
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });

  const validateBtn = row.getByTestId('gestor-validate-payment-list');
  if (await validateBtn.isVisible().catch(() => false)) {
    await validateBtn.click();
  } else {
    await row.getByRole('button', { name: 'Ver' }).click();
    const detailValidate = page.getByTestId('gestor-validate-payment');
    await detailValidate.scrollIntoViewIfNeeded();
    await detailValidate.click();
  }

  await page.getByTestId('validate-payment-approve').click();
  await expect(page.getByRole('heading', { name: /Validar comprovante/i })).not.toBeVisible({ timeout: 20_000 });
}

test.describe('Investigação — Saldo Disponível no ciclo da OS', () => {
  test('cliente abre → proposta → aceite → execução → NF → pagamento; registra saldos', async ({ page }) => {
    test.setTimeout(360_000);

    const title = `E2E Saldo ${Date.now()}`;
    const description = 'Investigação Playwright: saldo disponível após aceite e pagamento.';
    const findings: string[] = [];
    let osNumber = '';

    // --- Cliente: saldo inicial + abre chamado ---
    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible({ timeout: 20_000 });
    await dismissUrgentAlert(page);

    const before = await readClientKpis(page);
    findings.push(`ANTES (baseline): saldo=${before.saldo} gasto=${before.gasto} contrato=${before.contrato} [${before.saldoSubtitle}]`);
    console.log(findings[findings.length - 1]);

    osNumber = await clientOpenChamado(page, title, description);
    expect(osNumber).toMatch(/^OS-/);
    findings.push(`Chamado aberto: ${osNumber}`);
    console.log(findings[findings.length - 1]);
    await logout(page);

    // --- Gestor: encaminha para JLDX (triaxsolucoes@gmail.com) ---
    await loginAsGestor(page);
    const forwarded = await gestorForwardOs(page, title, 1, CRED_NAME);
    expect(forwarded, `Gestor deve encaminhar para credenciado ${CRED_NAME}`).toBeTruthy();
    osNumber = forwarded ?? osNumber;
    findings.push(`Encaminhado para ${CRED_NAME}: ${osNumber}`);
    console.log(findings[findings.length - 1]);
    await logout(page);

    // --- Credenciado: proposta ---
    await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
    await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible({ timeout: 20_000 });
    await dismissUrgentAlert(page);
    if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
      throw new Error(`Credenciado ${CRED_EMAIL} sem credenciado_id vinculado.`);
    }
    const submitted = await credenciadoSubmitProposal(page, osNumber);
    expect(submitted, `Credenciado deve enviar proposta para ${osNumber}`).toBe(true);
    findings.push('Proposta enviada (R$ 1.800,00)');
    console.log(findings[findings.length - 1]);
    await logout(page);

    // --- Cliente: saldo antes do aceite, aceita, saldo depois ---
    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await dismissUrgentAlert(page);
    const beforeApprove = await readClientKpis(page);
    findings.push(`ANTES do aceite: saldo=${beforeApprove.saldo} gasto=${beforeApprove.gasto} [${beforeApprove.saldoSubtitle}]`);
    console.log(findings[findings.length - 1]);

    const chosen = await clientChooseFirstProposal(page, osNumber);
    expect(chosen, `Cliente deve escolher proposta de ${osNumber}`).toBe(true);

    const afterApproveRow = await readOsRowSummary(page, osNumber);
    findings.push(`OS após aceite: ${afterApproveRow}`);
    console.log(findings[findings.length - 1]);

    const afterApprove = await readClientKpis(page);
    findings.push(`DEPOIS do aceite: saldo=${afterApprove.saldo} gasto=${afterApprove.gasto} [${afterApprove.saldoSubtitle}]`);
    console.log(findings[findings.length - 1]);

    const deltaApprove = beforeApprove.saldo - afterApprove.saldo;
    findings.push(`Δ saldo no aceite: ${deltaApprove} (esperado ~1800 se reserva funciona)`);
    console.log(findings[findings.length - 1]);

    // Assertion principal: aceite deve reservar e baixar o Saldo Disponível
    expect(
      deltaApprove,
      `Saldo deveria cair ~1800 ao aceitar proposta. Findings:\n${findings.join('\n')}`,
    ).toBe(1800);

    // Continuação do ciclo (informativa — não falha o teste do bug de saldo)
    try {
      await logout(page);

      await loginAsGestor(page);
      await gestorReleaseExecution(page, osNumber, 'Liberação E2E investigação saldo');
      await logout(page);

      await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
      await dismissUrgentAlert(page);
      await credenciadoStartExecution(page, osNumber);
      await credenciadoFinalizeService(page, osNumber);
      await logout(page);

      await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
      await dismissUrgentAlert(page);
      const beforeConfirm = await readClientKpis(page);
      findings.push(`ANTES confirmar serviço: saldo=${beforeConfirm.saldo} gasto=${beforeConfirm.gasto} [${beforeConfirm.saldoSubtitle}]`);
      console.log(findings[findings.length - 1]);

      await clientConfirmService(page, osNumber);
      await page.keyboard.press('Escape').catch(() => {});
      await dismissUrgentAlert(page);
      const afterConfirm = await readClientKpis(page);
      findings.push(`DEPOIS confirmar serviço: saldo=${afterConfirm.saldo} gasto=${afterConfirm.gasto} [${afterConfirm.saldoSubtitle}]`);
      console.log(findings[findings.length - 1]);
      if (afterConfirm.gasto <= beforeConfirm.gasto) {
        findings.push('ANOMALIA: Gasto no Contrato não subiu após confirmação/finalização.');
        console.log(findings[findings.length - 1]);
      }

      await logout(page);

      await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
      await dismissUrgentAlert(page);
      await credenciadoSubmitInvoice(page, osNumber, `NF-SALDO-${Date.now()}`);
      await logout(page);

      await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
      await dismissUrgentAlert(page);
      const beforePay = await readClientKpis(page);
      findings.push(`ANTES pagar: saldo=${beforePay.saldo} gasto=${beforePay.gasto} [${beforePay.saldoSubtitle}]`);
      console.log(findings[findings.length - 1]);

      await clientPayOs(page, osNumber);
      const afterPaySubmit = await readClientKpis(page);
      findings.push(`DEPOIS enviar comprovante: saldo=${afterPaySubmit.saldo} gasto=${afterPaySubmit.gasto} [${afterPaySubmit.saldoSubtitle}]`);
      console.log(findings[findings.length - 1]);
      await logout(page);

      await loginAsGestor(page);
      await gestorValidatePayment(page, osNumber);
      await logout(page);

      await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
      await dismissUrgentAlert(page);
      const afterPaid = await readClientKpis(page);
      findings.push(`DEPOIS pagamento aprovado: saldo=${afterPaid.saldo} gasto=${afterPaid.gasto} [${afterPaid.saldoSubtitle}]`);
      console.log(findings[findings.length - 1]);

      const totalDelta = before.saldo - afterPaid.saldo;
      findings.push(`Δ saldo total (baseline → pago): ${totalDelta}`);
    } catch (err) {
      findings.push(`Fluxo pós-aceite interrompido: ${err instanceof Error ? err.message : String(err)}`);
      console.log(findings[findings.length - 1]);
    }

    console.log('=== RESUMO FINDINGS ===');
    for (const f of findings) console.log(f);
  });
});
