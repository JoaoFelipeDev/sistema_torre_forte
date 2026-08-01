/**
 * Verificação E2E — Sprint A + Sprint B (item 1)
 * Cobre entregas recentes: auditoria, block_overdraft, ledger export, anexos OS.
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { openFirstContractDetail } from './helpers/contracts';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Sprint A/B — verificação de entregas', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('Auditoria — página carrega com listagem', async ({ page }) => {
    await navigateSidebar(page, 'Auditoria');
    await expectPageHeading(page, 'Auditoria');
    await expect(page.getByPlaceholder('Filtrar por ação, tabela ou perfil...')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
  });

  test('Contrato — block_overdraft e export ledger no modal', async ({ page }) => {
    await navigateSidebar(page, 'Contratos');
    await expectPageHeading(page, 'Contratos');
    await openFirstContractDetail(page);

    const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /Contrato / }) });
    await expect(modal.getByTestId('block-overdraft-checkbox')).toBeVisible();
    await expect(modal.getByTestId('export-ledger-button')).toBeVisible();
    await expect(modal.getByText(/Estouro de saldo/)).toBeVisible();
  });

  test('Relatórios — card Livro-razão abre modal dedicado', async ({ page }) => {
    await navigateSidebar(page, 'Relatórios');
    await expectPageHeading(page, 'Relatórios');
    await page.locator('main').getByRole('button', { name: 'Livro-razão' }).click();
    await expect(page.getByRole('heading', { name: 'Livro-razão por Contrato' })).toBeVisible();
    await expect(page.getByText('Exporte todas as movimentações financeiras')).toBeVisible();
  });

  test('OS — transições de status completas no gestor', async ({ page }) => {
    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');

    const verBtn = page.locator('tbody tr').first().getByRole('button', { name: 'Ver' });
    if (await verBtn.count() === 0) {
      test.skip(true, 'Nenhuma OS na base.');
    }

    await verBtn.click();
    await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();
    await expect(page.getByTestId('os-status-actions')).toBeVisible();

    for (const label of ['Aberta', 'Reprovada', 'Cancelada', 'Paga']) {
      await expect(page.getByTestId('os-status-actions').getByRole('button', { name: label, exact: true })).toBeVisible();
    }
  });

  test('OS — painel de anexos no detalhe', async ({ page }) => {
    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');

    const verBtn = page.locator('tbody tr').first().getByRole('button', { name: 'Ver' });
    if (await verBtn.count() === 0) {
      test.skip(true, 'Nenhuma OS na base.');
    }

    await verBtn.click();
    await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();
    await expect(page.getByTestId('os-attachments-panel')).toBeVisible();
    await expect(page.getByTestId('os-attachment-upload')).toBeVisible();
  });

  test('Notificações — sino visível no header', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Notificações' })).toBeVisible();
  });

  test('Veículo — modal de histórico de OS', async ({ page }) => {
    await navigateSidebar(page, 'Veículos');
    await expectPageHeading(page, 'Veículos');

    const openBtn = page.getByTestId('open-vehicle-detail').first();
    if (await openBtn.count() === 0) {
      test.skip(true, 'Nenhum veículo na base.');
    }

    await openBtn.click();
    await expect(page.getByRole('button', { name: 'Histórico de OS' })).toBeVisible();
    await page.getByRole('button', { name: 'Histórico de OS' }).click();
    await expect(page.getByTestId('asset-history-timeline')).toBeVisible({ timeout: 10_000 });
  });
});
