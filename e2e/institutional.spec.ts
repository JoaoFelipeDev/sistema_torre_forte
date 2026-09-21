/**
 * E2E — Página institucional (LP)
 * Valida conteúdo real do produto e entrada no login.
 */

import { test, expect } from '@playwright/test';
import { openLogin } from './helpers/auth';

test.describe('Institucional — conteúdo do produto', () => {
  test('exibe módulos, fluxo e CTA do produto', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /Controle total/i })).toBeVisible();
    await expect(page.locator('.eyebrow', { hasText: 'Manutenção de frotas e embarcações' })).toBeVisible();

    await expect(page.getByRole('heading', { name: /Contratos e financeiro/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Frota mista/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Ordens de serviço/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Manutenção preventiva/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Abastecimentos e postos/i })).toBeVisible();

    await expect(page.getByText('Veículos', { exact: true })).toBeVisible();
    await expect(page.getByText('Embarcações', { exact: true })).toBeVisible();
    await expect(page.getByText('Aeronaves', { exact: true })).toBeVisible();

    await page.locator('#fluxo').scrollIntoViewIfNeeded();
    await expect(page.getByRole('heading', { name: /9 etapas/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Abatimento' })).toBeVisible();
    await expect(page.getByText(/atualiza o saldo e o dashboard na hora/i)).toBeVisible();

    await expect(page.getByText(/Saldo do contrato debitado na aprovação/i)).toBeVisible();
  });

  test('botão Acessar o sistema abre escolha de perfil e login', async ({ page }) => {
    await openLogin(page);
    await expect(page.getByTestId('login-role-cliente')).toBeVisible();
    await expect(page.getByTestId('login-role-credenciado')).toBeVisible();
    await expect(page.getByTestId('login-role-credenciado-financeiro')).toBeVisible();
    await expect(page.getByTestId('login-role-gestor')).toBeVisible();
    await page.getByTestId('login-role-gestor').click();
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
    await expect(page.getByText('Gestor', { exact: true }).first()).toBeVisible();
  });
});
