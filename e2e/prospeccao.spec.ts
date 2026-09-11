/**
 * E2E — Prospecção de credenciados (gestor)
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { ensureSidebarGroupExpanded, expectPageHeading, navigateSidebar } from './helpers/navigation';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};

function fulfillJson(route: import('@playwright/test').Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify(body),
  });
}

async function passOptions(route: import('@playwright/test').Route) {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({ status: 200, headers: cors, body: '' });
    return true;
  }
  return false;
}

const SANDBOX_LEAD_ID = '11111111-1111-4111-8111-111111111111';

async function openProspeccao(page: import('@playwright/test').Page) {
  await ensureSidebarGroupExpanded(page, 'Cadastros', 'Prospecção');
  await navigateSidebar(page, 'Prospecção');
  await expectPageHeading(page, 'Prospecção');
}

test.describe('Prospecção — smoke gestor', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsGestor(page);
  });

  test('sidebar e página com sub-abas', async ({ page }) => {
    await openProspeccao(page);
    await expect(page.getByTestId('prospeccao-page')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-leads')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-campanhas')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-inbox')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-aprovacao')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-sandbox')).toBeVisible();
    await expect(page.getByTestId('prospeccao-tab-config')).toBeVisible();
    await expect(page.getByTestId('prospeccao-import')).toBeVisible();
    await expect(page.getByPlaceholder('Buscar por fantasia, e-mail, CNPJ ou cidade')).toBeVisible();
  });

  test('abas Campanhas, Inbox, Fila, Sandbox e Config carregam', async ({ page }) => {
    await openProspeccao(page);

    await page.getByTestId('prospeccao-tab-campanhas').click();
    await expect(page.getByRole('button', { name: 'Nova campanha' })).toBeVisible();

    await page.getByTestId('prospeccao-tab-inbox').click();
    await expect(page.getByText('Conversas')).toBeVisible();

    await page.getByTestId('prospeccao-tab-aprovacao').click();
    await expect(page.getByText('A IA e o próprio lead só chegam até aqui.')).toBeVisible();

    await page.getByTestId('prospeccao-tab-sandbox').click();
    await expect(page.getByTestId('prospeccao-sandbox')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sandbox de conversa' })).toBeVisible();
    await expect(page.getByTestId('prospeccao-sandbox-start')).toBeVisible();

    await page.getByTestId('prospeccao-tab-config').click();
    await expect(page.getByText('LGPD')).toBeVisible();
    await expect(page.getByText('WhatsApp (Z-API)')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Gerar chave no console da Anthropic' })).toHaveAttribute(
      'href',
      'https://console.anthropic.com/settings/keys',
    );
  });

  test('sandbox valida canal e contato antes de chamar a function', async ({ page }) => {
    await openProspeccao(page);
    await page.getByTestId('prospeccao-tab-sandbox').click();

    await page.getByTestId('prospeccao-sandbox-use-email').uncheck();
    await page.getByTestId('prospeccao-sandbox-use-whatsapp').uncheck();
    await page.getByTestId('prospeccao-sandbox-start').click();
    await expect(page.getByText('Marque e-mail e/ou WhatsApp.')).toBeVisible();

    await page.getByTestId('prospeccao-sandbox-use-whatsapp').check();
    await page.getByTestId('prospeccao-sandbox-mobile').fill('');
    await page.getByTestId('prospeccao-sandbox-start').click();
    await expect(page.getByText('Informe o WhatsApp que vai receber o teste.')).toBeVisible();
  });

  test('sandbox inicia conversa mesmo se a function sandbox responder 404', async ({ page }) => {
    await page.route('**/functions/v1/prospeccao-sandbox', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 404, { error: 'Requested function was not found' });
    });
    await page.route('**/functions/v1/prospeccao-dispatch', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, { ok: true });
    });
    await page.route('**/rest/v1/prospeccao_leads*', async (route) => {
      if (await passOptions(route)) return;
      const method = route.request().method();
      const accept = route.request().headers()['accept'] ?? '';
      const lead = {
        id: SANDBOX_LEAD_ID,
        fantasia: 'Oficina Sandbox',
        city: 'São Paulo',
        email: null,
        mobile: '11999990000',
        status: method === 'POST' ? 'novo' : 'contatado',
        is_sandbox: true,
        ai_enabled: true,
      };
      if (method === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(lead),
        });
        return;
      }
      if (method === 'PATCH') {
        await route.fulfill({ status: 204, body: '' });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(accept.includes('object') ? lead : [lead]),
      });
    });
    await page.route('**/rest/v1/prospeccao_messages*', async (route) => {
      if (await passOptions(route)) return;
      const method = route.request().method();
      if (method === 'POST') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([]) });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
          id: 'msg-1',
          lead_id: SANDBOX_LEAD_ID,
          channel: 'whatsapp',
          direction: 'outbound',
          body: 'Olá Oficina, tudo bem? Aqui é da Torre Forte.',
          generated_by: 'sistema',
          created_at: new Date().toISOString(),
        }]),
      });
    });

    await openProspeccao(page);
    await page.getByTestId('prospeccao-tab-sandbox').click();
    await page.getByTestId('prospeccao-sandbox-use-email').uncheck();
    await page.getByTestId('prospeccao-sandbox-mobile').fill('(11) 99999-0000');
    await page.getByTestId('prospeccao-sandbox-start').click();

    await expect(page.getByText('Teste iniciado (whatsapp).')).toBeVisible();
    await expect(page.getByTestId('prospeccao-sandbox-thread')).toBeVisible();
    await expect(page.getByText(/Aqui é da Torre Forte/)).toBeVisible();
    await expect(page.getByTestId('prospeccao-sandbox-draft')).toBeVisible();
  });
});
