/**
 * E2E — Perfil cliente (smoke + KPIs frota)
 *
 * Pré-requisitos: usuário cliente com client_id vinculado no Supabase.
 * Variáveis: E2E_CLIENT_EMAIL, E2E_CLIENT_PASSWORD (ver .env.example)
 */

import { test, expect } from '@playwright/test';
import { loginAsClient } from './helpers/auth';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Cliente — perfil e navegação', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsClient(page);
    const unlinked = page.getByText('Sua conta não está vinculada a um cliente');
    if (await unlinked.isVisible().catch(() => false)) {
      test.skip(true, 'Cliente sem client_id — vincule o perfil no Supabase.');
    }
  });

  test('Dashboard — KPIs de frota e OS', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible();
    await expect(page.getByTestId('cliente-frota-kpis')).toBeVisible();
    await expect(page.getByTestId('cliente-os-kpis')).toBeVisible();
    await expect(page.getByTestId('cliente-frota-kpis').getByText('Veículos')).toBeVisible();
    await expect(page.getByTestId('cliente-frota-kpis').getByText('Máquinas')).toBeVisible();
    await expect(page.getByTestId('cliente-frota-kpis').getByText('Aeronaves')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir Chamado' })).toBeVisible();
  });

  test('Cotações — página carrega', async ({ page }) => {
    await navigateSidebar(page, 'Cotações');
    await expectPageHeading(page, 'Cotações e Propostas');
    await expect(page.getByText('Aguardando sua escolha')).toBeVisible();
  });

  test('Chamados — listagem e abertura de chamado', async ({ page }) => {
    await navigateSidebar(page, 'Chamados');
    await expectPageHeading(page, 'Meus Chamados');
    await page.getByRole('button', { name: 'Abrir Chamado' }).click();
    await expect(page.getByRole('heading', { name: 'Abrir Chamado' })).toBeVisible();

    const clienteInput = page.locator('#chamado-cliente-readonly');
    await expect(clienteInput).toBeVisible();
    await expect(clienteInput).not.toHaveValue('—', { timeout: 15_000 });
    await expect(clienteInput).not.toHaveValue('');

    await expect(page.getByText('Carregando frota...')).toBeHidden({ timeout: 15_000 });

    await expect(page.locator('option', { hasText: /CT-/ })).toHaveCount(1);
    await expect(page.getByText(/anexar fotos do problema na tela de detalhes/i)).toBeVisible();
  });

  test('Chamados — detalhe permite anexar fotos', async ({ page }) => {
    await navigateSidebar(page, 'Chamados');
    await expectPageHeading(page, 'Meus Chamados');
    await page.getByRole('button', { name: 'Ver' }).first().click();
    await expect(page.getByTestId('os-attachments-panel')).toBeVisible();
    await expect(page.getByTestId('os-attachment-upload')).toBeVisible();
  });

  test('Meu Contrato — listagem ou aviso vazio', async ({ page }) => {
    await navigateSidebar(page, 'Meu Contrato');
    await expectPageHeading(page, 'Contratos');
    await expect(page.getByPlaceholder('Buscar por número ou cliente...')).toBeVisible();
    await expect(
      page.locator('.fin-tile-label', { hasText: 'Contratado' }).or(
        page.getByText('Nenhum contrato cadastrado ainda.')
      ).first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('Frota — veículos acessível pelo menu', async ({ page }) => {
    await navigateSidebar(page, 'Veículos');
    await expectPageHeading(page, 'Veículos');
  });

  test('Notificações — sino visível', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Notificações' })).toBeVisible();
  });
});
