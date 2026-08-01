/**
 * E2E — Telas secundárias (mapa, combustível, auditoria)
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Telas secundárias — smoke gestor', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('Mapa — carrega controles e estatísticas', async ({ page }) => {
    await navigateSidebar(page, 'Mapa');
    await expectPageHeading(page, 'Mapa de Credenciados e Postos');
    await expect(page.getByText('Credenciados').first()).toBeVisible();
    await expect(page.getByText('Postos').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atualizar' })).toBeVisible();
  });

  test('Abastecimentos — listagem e botão novo', async ({ page }) => {
    await navigateSidebar(page, 'Abastecimentos');
    await expectPageHeading(page, 'Abastecimentos');
    await expect(page.getByRole('button', { name: 'Novo Abastecimento' })).toBeVisible();
  });

  test('Postos — listagem e botão novo', async ({ page }) => {
    await navigateSidebar(page, 'Postos');
    await expectPageHeading(page, 'Postos de Combustível');
    await expect(page.getByRole('button', { name: 'Novo Posto' })).toBeVisible();
  });

  test('Auditoria — listagem e export', async ({ page }) => {
    await navigateSidebar(page, 'Auditoria');
    await expectPageHeading(page, 'Auditoria');
    await expect(page.getByPlaceholder('Filtrar por ação, tabela ou perfil...')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
  });

  test('Preventiva — listagem e botão novo', async ({ page }) => {
    await navigateSidebar(page, 'Preventiva');
    await expectPageHeading(page, 'Manutenção Preventiva');
    await expect(page.getByRole('button', { name: 'Novo Plano' })).toBeVisible();
  });
});
