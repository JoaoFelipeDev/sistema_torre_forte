/**
 * E2E — Módulo "Meu Negócio" (gestor)
 *
 * Executar:
 *   npm run test:e2e -- e2e/meu-negocio.spec.ts
 */

import { test, expect, type Page } from '@playwright/test';
import { loginAsClient, loginAsCredenciado, loginAsGestor } from './helpers/auth';
import { expectPageHeading, navigateMeuNegocio, toggleSidebarGroup } from './helpers/navigation';

const RUN_ID = Date.now().toString(36);

function catalogName() {
  return `E2E Serviço ${RUN_ID}`;
}

function clientName() {
  return `Cliente E2E ${RUN_ID}`;
}

function appointmentTitle() {
  return `Compromisso E2E ${RUN_ID}`;
}

function expenseDescription() {
  return `Despesa E2E ${RUN_ID}`;
}

async function fillCurrency(page: Page, label: string, cents: string) {
  const input = page.getByLabel(label, { exact: false }).or(
    page.locator('label').filter({ hasText: label }).locator('..').locator('input'),
  ).first();
  await input.click({ clickCount: 3 });
  await input.fill(cents);
}

test.describe('Meu Negócio — menu e dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('sidebar exibe grupo Meu Negócio com subitens', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Meu Negócio' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agenda', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pedidos Avulsos', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Catálogo', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Despesas', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Checklist Embarcação', exact: true })).toBeVisible();
  });

  test('grupo Meu Negócio colapsa e expande', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Catálogo', exact: true })).toBeVisible();
    await toggleSidebarGroup(page, 'Meu Negócio');
    await expect(page.getByRole('button', { name: 'Catálogo', exact: true })).not.toBeVisible();
    await toggleSidebarGroup(page, 'Meu Negócio');
    await expect(page.getByRole('button', { name: 'Catálogo', exact: true })).toBeVisible();
  });

  test('dashboard exibe widget Resumo do dia — Meu Negócio', async ({ page }) => {
    await expect(page.getByText('Resumo do dia — Meu Negócio')).toBeVisible();
    await expect(page.getByText('Compromissos hoje')).toBeVisible();
    await expect(page.getByText('Pedidos aguardando resposta')).toBeVisible();
    await expect(page.getByText('A receber (pedidos avulsos)')).toBeVisible();
  });
});

test.describe('Meu Negócio — Catálogo', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Catálogo');
    await expectPageHeading(page, 'Catálogo');
  });

  test('cadastra item de serviço com preço', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo Item' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Item' })).toBeVisible();

    await page.locator('label').filter({ hasText: 'Nome' }).locator('..').locator('input').fill(catalogName());
    await fillCurrency(page, 'Preço padrão', '25000');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByText(catalogName())).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('R$ 250,00').first()).toBeVisible();
  });

  test('busca item do catálogo', async ({ page }) => {
    await page.getByPlaceholder('Buscar por nome ou descrição...').fill(RUN_ID);
    await expect(page.getByText(catalogName())).toBeVisible();
  });
});

test.describe('Meu Negócio — Pedidos Avulsos', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Pedidos Avulsos');
    await expectPageHeading(page, 'Pedidos Avulsos');
  });

  test('cria pedido avulso com cliente rápido e item manual', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo Pedido' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Pedido' })).toBeVisible();

    await page.locator('label').filter({ hasText: 'Nome do cliente' }).locator('..').locator('input').fill(clientName());
    await page.locator('label').filter({ hasText: 'Telefone' }).locator('..').locator('input').fill('11999990000');
    await page.getByRole('button', { name: 'Item' }).click();

    const descInput = page.locator('input[placeholder="Descrição"]').last();
    await descInput.fill(`Serviço manual ${RUN_ID}`);
    await page.locator('input[placeholder="Valor unit."]').last().click({ clickCount: 3 });
    await page.locator('input[placeholder="Valor unit."]').last().fill('50000');

    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText(clientName())).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/^PA-\d{4}$/).first()).toBeVisible();
    await expect(page.getByText('R$ 500,00').first()).toBeVisible();
  });

  test('avança status do pedido para orçamento enviado', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText: clientName() }).first();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: /Enviar orçamento/i }).click();
    await expect(row.getByText('Orçamento enviado')).toBeVisible({ timeout: 10_000 });
  });

  test('exibe ações de impressão e avanço de status', async ({ page }) => {
    const row = page.locator('tr').filter({ hasText: clientName() }).first();
    await expect(row.getByRole('button', { name: 'Imprimir orçamento' })).toBeVisible();
    await expect(row.getByRole('button', { name: /Marcar aprovado/i })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Recusar' })).toBeVisible();
  });
});

test.describe('Meu Negócio — Agenda', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Agenda');
    await expectPageHeading(page, 'Agenda');
  });

  test('exibe calendário mensal e painel do dia', async ({ page }) => {
    await expect(page.getByText('Dom')).toBeVisible();
    await expect(page.getByText('Compromissos e lembretes do seu negócio')).toBeVisible();
  });

  test('cadastra compromisso', async ({ page }) => {
    await page.getByRole('button', { name: 'Novo Compromisso' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Compromisso' })).toBeVisible();

    await page.locator('label').filter({ hasText: 'Título' }).locator('..').locator('input').fill(appointmentTitle());
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    await page.locator('input[type="datetime-local"]').first().fill(`${date}T14:30`);

    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText(appointmentTitle())).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('Meu Negócio — Despesas', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
    await navigateMeuNegocio(page, 'Despesas');
    await expectPageHeading(page, 'Despesas');
  });

  test('exibe gráficos e KPIs', async ({ page }) => {
    await expect(page.getByText('Total no período')).toBeVisible();
    await expect(page.getByText('Por categoria')).toBeVisible();
    await expect(page.getByText('Por mês')).toBeVisible();
  });

  test('cadastra despesa categorizada', async ({ page }) => {
    await page.getByRole('button', { name: 'Nova Despesa' }).click();
    await expect(page.getByRole('heading', { name: 'Nova Despesa' })).toBeVisible();

    await page.locator('label').filter({ hasText: 'Descrição' }).locator('..').locator('input').fill(expenseDescription());
    await fillCurrency(page, 'Valor', '15000');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByText(expenseDescription())).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('R$ 150,00').first()).toBeVisible();
  });
});

test.describe('Meu Negócio — isolamento por perfil', () => {
  test('cliente não vê módulo Meu Negócio', async ({ page }) => {
    await loginAsClient(page);
    if (await page.getByText('Sua conta não está vinculada a um cliente').isVisible().catch(() => false)) {
      test.skip(true, 'Cliente sem client_id.');
    }
    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Meu Negócio' })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Pedidos Avulsos', exact: true })).toHaveCount(0);
  });

  test('credenciado não vê módulo Meu Negócio', async ({ page }) => {
    await loginAsCredenciado(page);
    if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
      test.skip(true, 'Credenciado sem credenciado_id.');
    }
    const nav = page.locator('nav');
    await expect(nav.getByRole('button', { name: 'Meu Negócio' })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Catálogo', exact: true })).toHaveCount(0);
  });
});
