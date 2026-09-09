/**
 * Testes E2E — Cadastros, Frota e Relatórios
 *
 * Pré-requisitos:
 *   npm install
 *   npx playwright install chromium
 *
 * Executar:
 *   npm run test:e2e
 *   npm run test:e2e -- e2e/cadastros-frota-relatorios.spec.ts
 *
 * Variáveis opcionais:
 *   E2E_EMAIL=gestor@gmail.com
 *   E2E_PASSWORD=123456
 *   E2E_INACTIVE_EMAIL=...   (conta inativa para teste de bloqueio)
 *   E2E_INACTIVE_PASSWORD=...
 */

import { test, expect } from '@playwright/test';
import { GESTOR_PASSWORD, login, loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateSidebar, toggleSidebarGroup } from './helpers/navigation';

test.describe('Menu — grupos Cadastros e Frota', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('sidebar exibe grupos Cadastros e Frota com subitens', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Cadastros' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Frota' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clientes', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Credenciados', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prospecção', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Usuários', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Embarcações', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Veículos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Máquinas e Caminhões', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aeronaves', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Relatórios', exact: true })).toBeVisible();
  });

  test('grupo Cadastros colapsa e expande subitens', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Usuários', exact: true })).toBeVisible();
    await toggleSidebarGroup(page, 'Cadastros');
    await expect(page.getByRole('button', { name: 'Usuários', exact: true })).not.toBeVisible();
    await toggleSidebarGroup(page, 'Cadastros');
    await expect(page.getByRole('button', { name: 'Usuários', exact: true })).toBeVisible();
  });
});

test.describe('Cadastros — Usuários', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Usuários');
    await expectPageHeading(page, 'Usuários');
  });

  test('lista usuários com colunas esperadas', async ({ page }) => {
    await expect(page.getByText('Gerencie perfis, vínculos e acesso ao sistema')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Usuário' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Perfil' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Vínculo' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
    await expect(page.getByPlaceholder('Buscar por nome, e-mail, perfil ou vínculo...')).toBeVisible();
    await expect(page.getByTestId('users-filter-link')).toBeVisible();
    await expect(page.getByTestId('users-filter-role')).toBeVisible();
    await expect(page.getByTestId('users-delete').first()).toBeVisible();
  });

  test('abre modal de edição de perfil', async ({ page }) => {
    const userRow = page.locator('tbody tr').filter({ has: page.getByRole('button') }).first();
    if (await userRow.count() === 0) {
      test.skip(true, 'Nenhum usuário na base para editar.');
    }
    await userRow.getByRole('button').nth(1).click();
    await expect(page.getByRole('heading', { name: 'Editar Usuário' })).toBeVisible();
    await expect(page.getByText('Perfil (Role)')).toBeVisible();
    await expect(page.getByText('Conta ativa')).toBeVisible();
  });
});

test.describe('Frota — Embarcações (ANEXO III)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Embarcações');
    await expectPageHeading(page, 'Embarcações');
  });

  test('página exibe catálogo técnico ANEXO III', async ({ page }) => {
    await expect(page.getByText('Frota náutica cadastrada — catálogo técnico ANEXO III')).toBeVisible();
  });

  test('modal de nova embarcação exibe seções técnicas', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova Embarcação' }).click();
    await expect(page.getByRole('heading', { name: 'Nova Embarcação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dimensões e Navegação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Propulsão' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Adicionar motor' })).toBeVisible();
    await expect(page.getByText('Nome / identificação *')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Carga e Pessoal' })).toBeVisible();
    await expect(page.getByText('Comprimento Total (m)')).toBeVisible();
    await expect(page.getByText('Velocidade Máxima (nós)')).toBeVisible();
    await expect(page.getByText('Passageiros')).toBeVisible();
  });
});

test.describe('Frota — Máquinas e Caminhões', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Máquinas e Caminhões');
    await expectPageHeading(page, 'Máquinas e Caminhões');
  });

  test('página carrega com busca e botão de exportar', async ({ page }) => {
    await expect(page.getByText('Equipamentos pesados e caminhões da frota')).toBeVisible();
    await expect(page.getByPlaceholder('Buscar por nome, placa ou cliente...')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Novo Equipamento' })).toBeVisible();
  });

  test('modal de nova máquina exibe campos principais', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo Equipamento' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Equipamento' })).toBeVisible();
    await expect(page.getByText('Tipo *')).toBeVisible();
    await expect(page.getByText('Placa')).toBeVisible();
    await expect(page.getByText('Capacidade de Carga (kg)')).toBeVisible();
  });
});

test.describe('Frota — Aeronaves', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Aeronaves');
    await expectPageHeading(page, 'Aeronaves');
  });

  test('página carrega com busca e botão de exportar', async ({ page }) => {
    await expect(page.getByText('Helicópteros, aviões e drones da frota')).toBeVisible();
    await expect(page.getByPlaceholder('Buscar por matrícula, fabricante ou cliente...')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova Aeronave' })).toBeVisible();
  });

  test('modal de nova aeronave exibe campos principais', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova Aeronave' }).click();
    await expect(page.getByRole('heading', { name: 'Nova Aeronave' })).toBeVisible();
    await expect(page.getByText('Matrícula / Prefixo')).toBeVisible();
    await expect(page.getByText('Horas de Voo')).toBeVisible();
    await expect(page.getByText('Alcance (nm)')).toBeVisible();
  });
});

test.describe('Relatórios — hub central', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Relatórios');
    await expectPageHeading(page, 'Relatórios');
  });

  test('exibe cards de todos os módulos exportáveis', async ({ page }) => {
    const main = page.locator('main');
    const labels = [
      'Clientes', 'Credenciados', 'Contratos', 'Veículos', 'Embarcações',
      'Máquinas e Caminhões', 'Aeronaves', 'Ordens de Serviço', 'Orçamentos',
      'Abastecimentos', 'Livro-razão', 'Auditoria',
    ];
    for (const label of labels) {
      await expect(main.getByRole('button', { name: label })).toBeVisible();
    }
  });

  test('card Clientes abre modal de exportação', async ({ page }) => {
    await page.locator('main').getByRole('button', { name: 'Clientes' }).click();
    await expect(page.getByRole('heading', { name: 'Exportar Relatório' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Relatório de Clientes')).toBeVisible();
    await expect(page.getByText('Registros a exportar:')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
  });

  test('card Embarcações abre modal de exportação', async ({ page }) => {
    await page.locator('main').getByRole('button', { name: 'Embarcações' }).click();
    await expect(page.getByRole('heading', { name: 'Exportar Relatório' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Relatório de Embarcações')).toBeVisible();
  });
});

test.describe('Autenticação — conta inativa', () => {
  const inactiveEmail = process.env.E2E_INACTIVE_EMAIL;
  const inactivePassword = process.env.E2E_INACTIVE_PASSWORD ?? GESTOR_PASSWORD;

  test('bloqueia login de conta desativada', async ({ page }) => {
    test.skip(!inactiveEmail, 'Defina E2E_INACTIVE_EMAIL para executar este teste.');

    await login(page, inactiveEmail!, inactivePassword);
    await expect(page.getByText('Sua conta está desativada. Contate o gestor')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Painel operacional')).not.toBeVisible();
  });
});
