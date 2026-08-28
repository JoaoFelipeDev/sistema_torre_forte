/**
 * Auditoria exploratória de UI no fluxo completo OS.
 * Captura anomalias de texto, modal urgente, preços e contraste.
 */
import { test, expect, Page } from '@playwright/test';
import {
  dismissUrgentAlert,
  loginAsGestor,
  loginDemoUser,
  logout,
} from './helpers/auth';
import { navigateSidebar } from './helpers/navigation';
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

const findings: string[] = [];

function note(msg: string) {
  findings.push(msg);
  console.log(`[ANOMALIA] ${msg}`);
}

function ok(msg: string) {
  console.log(`[OK] ${msg}`);
}

async function assertUrgentModalOpens(page: Page, role: string) {
  await dismissUrgentAlert(page);
  // Banner "Resolver agora" deve abrir o modal
  const banner = page.getByTestId('urgent-alerts-banner');
  if (!(await banner.isVisible().catch(() => false))) {
    ok(`${role}: sem banner de pendências no momento`);
    return;
  }
  await page.getByTestId('urgent-banner-resolve').click();
  const modal = page.getByTestId('urgent-alert-modal');
  const opened = await modal.isVisible().catch(() => false);
  if (!opened) {
    note(`${role}: clicou Resolver agora e o modal NÃO abriu`);
  } else {
    ok(`${role}: modal de pendências abriu via banner`);
    // Header não deve ser amarelo/ciano ilegível
    const headerBg = await modal.locator('.relative.w-full > div').first().evaluate((el) => {
      return getComputedStyle(el).backgroundColor;
    }).catch(() => '');
    if (headerBg.includes('251') || headerBg.includes('245, 158') || headerBg.includes('234, 179')) {
      note(`${role}: header do modal ainda parece amarelo (${headerBg})`);
    }
    await page.getByTestId('urgent-modal-dismiss').click().catch(() => {});
  }
}

async function scanCyanAmberClasses(page: Page, context: string) {
  const bad = await page.evaluate(() => {
    const hits: string[] = [];
    document.querySelectorAll('[class]').forEach((el) => {
      const cls = el.className;
      if (typeof cls !== 'string') return;
      if (/\b(bg|text|border)-(cyan|sky|blue|yellow|amber)-/.test(cls)) {
        const snippet = cls.split(/\s+/).filter((c) => /(cyan|sky|blue|yellow|amber)/.test(c)).slice(0, 4).join(' ');
        if (!hits.includes(snippet)) hits.push(snippet);
      }
    });
    return hits.slice(0, 12);
  });
  if (bad.length) {
    note(`${context}: classes azul/amarelo ainda visíveis: ${bad.join(' | ')}`);
  } else {
    ok(`${context}: sem classes cyan/amber/yellow/blue no DOM`);
  }
}

test.describe('Auditoria UI — fluxo completo + anomalias', () => {
  test('gestor modal + ciclo OS + varredura de cores', async ({ page }) => {
    test.setTimeout(420_000);
    const title = `E2E Audit ${Date.now()}`;

    // --- Gestor: modal de aviso ---
    await loginAsGestor(page);
    await assertUrgentModalOpens(page, 'gestor');
    await scanCyanAmberClasses(page, 'gestor/dashboard');
    await navigateSidebar(page, 'Ordens de Serviço');
    await dismissUrgentAlert(page);
    await scanCyanAmberClasses(page, 'gestor/OS');
    await logout(page);

    // --- Cliente abre chamado ---
    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible({ timeout: 20_000 });
    await dismissUrgentAlert(page);
    await assertUrgentModalOpens(page, 'cliente');
    await scanCyanAmberClasses(page, 'cliente/dashboard');

    const osNumber = await clientOpenChamado(page, title, 'Auditoria UI Playwright — fluxo completo.');
    ok(`Chamado aberto: ${osNumber}`);
    await logout(page);

    // --- Gestor encaminha ---
    await loginAsGestor(page);
    await dismissUrgentAlert(page);
    // Após login, modal deve ter auto-aberto se houver pendências
    const autoModal = page.getByTestId('urgent-alert-modal');
    if (await autoModal.isVisible().catch(() => false)) {
      ok('gestor: modal auto-abriu no login com pendências');
      await page.getByTestId('urgent-modal-dismiss').click().catch(() => {});
    } else {
      // Pode não haver critical/urgent no momento — tenta banner
      if (await page.getByTestId('urgent-alerts-banner').isVisible().catch(() => false)) {
        note('gestor: há banner mas modal NÃO auto-abriu no login');
      }
    }
    const forwarded = await gestorForwardOs(page, title, 1, CRED_NAME);
    expect(forwarded).toBeTruthy();
    await logout(page);

    // --- Credenciado propõe ---
    await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
    await dismissUrgentAlert(page);
    await assertUrgentModalOpens(page, 'credenciado');
    const submitted = await credenciadoSubmitProposal(page, osNumber!);
    expect(submitted).toBe(true);
    // Checa se proposta mostra R$ 1.800
    await navigateSidebar(page, 'Meus Orçamentos');
    await dismissUrgentAlert(page);
    await page.getByPlaceholder(/Buscar por OS/).fill(osNumber!);
    const budgetRow = page.locator('tbody tr').filter({ hasText: osNumber! }).first();
    await expect(budgetRow).toBeVisible({ timeout: 15_000 });
    const budgetText = await budgetRow.innerText();
    if (!budgetText.includes('1.800') && !budgetText.includes('1800')) {
      note(`credenciado: valor 1.800 não aparece na linha da ${osNumber} (viu: ${budgetText.replace(/\s+/g, ' ').slice(0, 120)})`);
    } else {
      ok('credenciado: valor da proposta visível');
    }
    await scanCyanAmberClasses(page, 'credenciado/orcamentos');
    await logout(page);

    // --- Cliente aceita ---
    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await dismissUrgentAlert(page);
    await navigateSidebar(page, 'Cotações');
    await dismissUrgentAlert(page);
    await scanCyanAmberClasses(page, 'cliente/cotacoes');
    const bodyBefore = await page.locator('body').innerText();
    if (/cyan|amarelo/i.test(bodyBefore) === false) {
      /* ignore */
    }
    // Descontos: se houver menção a % estranha
    const discountMentions = bodyBefore.match(/\d+[.,]\d+\s*%|\d+\s*%/g) ?? [];
    if (discountMentions.length) {
      ok(`cliente/cotacoes: percentuais vistos: ${discountMentions.slice(0, 6).join(', ')}`);
    }
    const chosen = await clientChooseFirstProposal(page, osNumber!);
    expect(chosen).toBe(true);
    ok('cliente aceitou proposta');
    await logout(page);

    // --- Liberar + executar + confirmar + NF ---
    await loginAsGestor(page);
    await dismissUrgentAlert(page);
    await gestorReleaseExecution(page, osNumber!, 'Liberação auditoria UI');
    await logout(page);

    await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
    await dismissUrgentAlert(page);
    await credenciadoStartExecution(page, osNumber!);
    await credenciadoFinalizeService(page, osNumber!);
    await logout(page);

    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await dismissUrgentAlert(page);
    await clientConfirmService(page, osNumber!);
    await logout(page);

    await loginDemoUser(page, CRED_EMAIL, CRED_PASSWORD, 'credenciado');
    await dismissUrgentAlert(page);
    await credenciadoSubmitInvoice(page, osNumber!, `NF-AUDIT-${Date.now()}`);
    ok('NF enviada');
    await logout(page);

    // --- Cliente paga ---
    await loginDemoUser(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
    await dismissUrgentAlert(page);
    await navigateSidebar(page, 'Chamados');
    await dismissUrgentAlert(page);
    await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber!);
    const row = page.locator('tbody tr').filter({ hasText: osNumber! }).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    const payBtn = row.getByTestId('client-pay-os-list');
    if (await payBtn.isVisible().catch(() => false)) {
      await payBtn.click();
      const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /^Pagar/ }) });
      await expect(modal).toBeVisible({ timeout: 10_000 });
      const panel = modal.getByTestId('os-attachments-panel');
      await panel.locator('select.form-select').selectOption('comprovante_pagamento');
      await panel.locator('input[type="file"]').setInputFiles(FIXTURE_PROOF);
      await expect(modal.getByText(/Comprovante anexado/i)).toBeVisible({ timeout: 25_000 });
      await modal.getByTestId('client-payment-confirm').click();
      await expect(modal).not.toBeVisible({ timeout: 20_000 });
      ok('cliente enviou comprovante');
    } else {
      note('cliente: botão Pagar não apareceu na lista após NF');
    }
    await logout(page);

    // --- Gestor valida ---
    await loginAsGestor(page);
    await dismissUrgentAlert(page);
    await navigateSidebar(page, 'Ordens de Serviço');
    await dismissUrgentAlert(page);
    await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber!);
    const gRow = page.locator('tbody tr').filter({ hasText: osNumber! }).first();
    await expect(gRow).toBeVisible({ timeout: 15_000 });
    const listValidate = gRow.getByTestId('gestor-validate-payment-list');
    if (await listValidate.isVisible().catch(() => false)) {
      await listValidate.click();
      await page.getByTestId('validate-payment-approve').click();
      ok('gestor aprovou pagamento');
    } else {
      await gRow.getByRole('button', { name: 'Ver' }).click();
      const detailValidate = page.getByTestId('gestor-validate-payment');
      await detailValidate.scrollIntoViewIfNeeded().catch(() => {});
      if (await detailValidate.isVisible().catch(() => false)) {
        await detailValidate.click();
        await page.getByTestId('validate-payment-approve').click();
        ok('gestor aprovou pagamento (detalhe)');
      } else {
        note('gestor: botão validar pagamento não encontrado');
      }
    }

    console.log('=== RESUMO AUDITORIA ===');
    if (findings.length === 0) {
      console.log('Nenhuma anomalia registrada.');
    } else {
      for (const f of findings) console.log(f);
    }
    // Não falha o teste por anomalias de cor residuais em páginas não visitadas —
    // só falha se o modal do gestor claramente quebrou.
    expect(findings.filter((f) => f.includes('modal NÃO')).length, findings.join('\n')).toBe(0);
  });
});
