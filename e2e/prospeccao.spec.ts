/**
 * E2E — Prospecção de credenciados (gestor)
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { ensureSidebarGroupExpanded, expectPageHeading, navigateSidebar } from './helpers/navigation';

test.describe('Prospecção — smoke gestor', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('sidebar e página com sub-abas', async ({ page }) => {
    await ensureSidebarGroupExpanded(page, 'Cadastros', 'Prospecção');
    await navigateSidebar(page, 'Prospecção');
    await expectPageHeading(page, 'Prospecção');
    await expect(page.getByTestId('prospeccao-page')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-leads')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-campanhas')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-inbox')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-aprovacao')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-config')).toBeVisible();
    await expect(page.getByTestId('prospeccao-import')).toBeVisible();
    await expect(page.getByPlaceholder('Buscar por fantasia, e-mail, CNPJ ou cidade')).toBeVisible();
  });

  test('abas Campanhas, Inbox, Fila e Config carregam', async ({ page }) => {
    await ensureSidebarGroupExpanded(page, 'Cadastros', 'Prospecção');
    await navigateSidebar(page, 'Prospecção');

    await page.getByTestId('prospeccao-tab-campanhas').click();
    await expect(page.getByRole('button', { name: 'Nova campanha' })).toBeVisible();

    await page.getByTestId('prospeccao-tab-inbox').click();
    await expect(page.getByText('Conversas')).toBeVisible();

    await page.getByTestId('prospeccao-tab-aprovacao').click();
    await expect(page.getByText('A IA e o próprio lead só chegam até aqui.')).toBeVisible();

    await page.getByTestId('prospeccao-tab-config').click();
    await expect(page.getByText('LGPD')).toBeVisible();
    await expect(page.getByText('WhatsApp (Z-API)')).toBeVisible();
  });
});
