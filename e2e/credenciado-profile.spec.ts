/**
 * E2E — Perfil credenciado (smoke)
 *
 * Pré-requisitos: usuário credenciado com credenciado_id vinculado.
 * Variáveis: E2E_CREDENCIADO_EMAIL, E2E_CREDENCIADO_PASSWORD (ver .env.example)
 */

import { test, expect } from '@playwright/test';
import { loginAsCredenciado } from './helpers/auth';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Credenciado — perfil e navegação', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsCredenciado(page);
    const unlinked = page.getByText('Conta não vinculada a um credenciado');
    if (await unlinked.isVisible().catch(() => false)) {
      test.skip(true, 'Credenciado sem credenciado_id — vincule o perfil no Supabase.');
    }
  });

  test('Dashboard — painel operacional', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atualizar' })).toBeVisible();
    await expect(page.getByTestId('credenciado-recent-os')).toBeVisible();
    await expect(page.getByTestId('credenciado-kpi-andamento')).toBeVisible();

    await page.getByTestId('credenciado-kpi-andamento').click();
    await expect(page.getByTestId('credenciado-kpi-andamento')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('credenciado-recent-os').getByRole('heading', { name: 'OS em Andamento' })).toBeVisible();

    await page.getByTestId('credenciado-kpi-andamento').click();
    await expect(page.getByTestId('credenciado-recent-os').getByRole('heading', { name: 'Solicitações Recentes' })).toBeVisible();
  });

  test('Solicitações — filtros e listagem', async ({ page }) => {
    await navigateSidebar(page, 'Solicitações');
    await expectPageHeading(page, 'Minhas Solicitações');
    await expect(page.getByRole('button', { name: 'Todas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aguardando Orçamento' })).toBeVisible();
  });

  test('Meus Orçamentos — página carrega', async ({ page }) => {
    await navigateSidebar(page, 'Meus Orçamentos');
    await expectPageHeading(page, 'Meus Orçamentos');
  });

  test('Financeiro — resumo do credenciado', async ({ page }) => {
    await navigateSidebar(page, 'Financeiro');
    await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible();
    await expect(page.getByTestId('credenciado-financeiro')).toBeVisible();
    await expect(page.getByTestId('credenciado-pagamentos-tabela')).toBeVisible();
    await expect(page.getByTestId('credenciado-fin-bucket-em_aberto')).toBeVisible();
    await expect(page.getByTestId('credenciado-fin-bucket-faturadas')).toBeVisible();
    await expect(page.getByTestId('credenciado-fin-bucket-pagas')).toBeVisible();
    await expect(page.getByText('Líquido do período').first()).toBeVisible();
    await expect(page.getByText('Pagamentos do estabelecimento').first()).toBeVisible();
    await expect(page.getByText('Acompanhar OS por status')).toBeVisible();

    await page.getByTestId('credenciado-fin-bucket-faturadas').click();
    await expect(page.getByTestId('credenciado-fin-bucket-faturadas')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('credenciado-fin-bucket-pagas').click();
    await expect(page.getByTestId('credenciado-fin-bucket-pagas')).toHaveAttribute('aria-selected', 'true');
  });

  test('Anexos OS — painel visível ao expandir solicitação', async ({ page }) => {
    await navigateSidebar(page, 'Solicitações');
    const card = page.locator('.card').filter({ hasText: /^OS-/ }).first();
    if (await card.count() === 0) {
      test.skip(true, 'Nenhuma solicitação atribuída ao credenciado.');
    }
    await card.click();
    await expect(page.getByTestId('os-attachments-panel')).toBeVisible();
  });

  test('Notificações — sino visível', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Notificações' })).toBeVisible();
  });
});
