/**
 * Audiência geográfica da prospecção — regras + smoke de campanha.
 *
 *   npm run test:e2e -- e2e/prospeccao-audience.spec.ts
 */

import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { ensureSidebarGroupExpanded, expectPageHeading, navigateSidebar } from './helpers/navigation';
import {
  leadMatchesAudience,
  normalizeCity,
  normalizeUf,
  sanitizeAudienceFilter,
} from '../src/lib/prospeccao-audience';

test.describe('Prospecção — audiência geográfica', () => {
  test('normaliza UF, cidade e filtra leads', () => {
    expect(normalizeUf('rj')).toBe('RJ');
    expect(normalizeUf('RJ ')).toBe('RJ');
    expect(normalizeUf('Rio de Janeiro')).toBe('RJ');
    expect(normalizeUf('21')).toBeNull();
    expect(normalizeUf('xyz')).toBeNull();

    expect(normalizeCity('Rio de Janeiro')).toBe('rio de janeiro');
    expect(normalizeCity('  SÃO   PAULO ')).toBe('sao paulo');

    const leads = [
      { city: 'Niterói', state: 'RJ', is_sandbox: false },
      { city: 'Angra', state: 'rj', is_sandbox: false },
      { city: 'Santos', state: 'SP', is_sandbox: false },
      { city: 'Rio', state: 'RJ', is_sandbox: true },
    ];
    const rj = leads.filter((lead) => leadMatchesAudience(lead, { states: ['RJ'] }));
    expect(rj).toHaveLength(2);
    expect(rj.every((lead) => normalizeUf(lead.state) === 'RJ')).toBeTruthy();

    const empty = leads.filter((lead) => leadMatchesAudience(lead, { states: [] }));
    expect(empty).toHaveLength(3);

    const niteroi = leads.filter((lead) => leadMatchesAudience(lead, { states: ['RJ'], city: 'Niterói' }));
    expect(niteroi).toHaveLength(1);
    expect(niteroi[0]?.city).toBe('Niterói');

    expect(sanitizeAudienceFilter({ states: ['rj', 'SP', 'xx'], city: '  ' }).states).toEqual(['RJ', 'SP']);
  });
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS, HEAD',
  'Access-Control-Expose-Headers': 'content-range, Content-Range',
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

async function openCampaigns(page: import('@playwright/test').Page) {
  await loginAsGestor(page);
  await ensureSidebarGroupExpanded(page, 'Cadastros', 'Prospecção');
  await navigateSidebar(page, 'Prospecção');
  await expectPageHeading(page, 'Prospecção');
  await page.getByTestId('prospeccao-tab-campanhas').click();
  await expect(page.getByRole('button', { name: 'Nova campanha' })).toBeVisible();
}

test.describe('Prospecção — campanha com filtro RJ', () => {
  test('preview e criação enviam state=in.(RJ) e audience_filter', async ({ page }) => {
    const leadsUrls: string[] = [];
    let createdCampaign: Record<string, unknown> | null = null;
    let insertedTargets = 0;

    await page.route('**/rest/v1/prospeccao_settings*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, [{
        id: 'settings-1',
        lgpd_accepted_at: '2026-01-01T00:00:00Z',
        email_from: 'torre@example.com',
      }]);
    });

    await page.route('**/rest/v1/prospeccao_campaigns*', async (route) => {
      if (await passOptions(route)) return;
      const method = route.request().method();
      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        createdCampaign = {
          id: 'camp-rj',
          name: body.name,
          channel: body.channel,
          body: body.body,
          audience_filter: body.audience_filter,
          status: 'draft',
          daily_limit: body.daily_limit ?? 80,
        };
        await fulfillJson(route, 201, createdCampaign);
        return;
      }
      await fulfillJson(route, 200, createdCampaign ? [createdCampaign] : []);
    });

    await page.route('**/rest/v1/prospeccao_campaign_targets*', async (route) => {
      if (await passOptions(route)) return;
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        insertedTargets += Array.isArray(body) ? body.length : 1;
        await fulfillJson(route, 201, []);
        return;
      }
      const accept = route.request().headers()['accept'] ?? '';
      if (accept.includes('count=exact')) {
        await route.fulfill({
          status: 200,
          headers: { ...cors, 'content-range': '0-0/0', 'content-type': 'application/json' },
          body: '[]',
        });
        return;
      }
      await fulfillJson(route, 200, []);
    });

    await page.route('**/rest/v1/prospeccao_leads*', async (route) => {
      if (await passOptions(route)) return;
      leadsUrls.push(route.request().url());
      const rjLeads = [
        { id: 'lead-rj-1', email: 'rj1@example.com', mobile: '21999990001', phone: null, city: 'Niterói', state: 'RJ' },
        { id: 'lead-rj-2', email: 'rj2@example.com', mobile: null, phone: '2133330000', city: 'Angra', state: 'RJ' },
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ...cors, 'content-range': `0-1/${rjLeads.length}` },
        body: JSON.stringify(rjLeads),
      });
    });

    await openCampaigns(page);
    await page.getByRole('button', { name: 'Nova campanha' }).click();
    await page.getByPlaceholder('Nome da campanha').fill('Campanha RJ');
    await page.getByTestId('audience-uf-RJ').click();
    await expect.poll(() => leadsUrls.some((url) => decodeURIComponent(url).includes('state=in.(RJ)'))).toBeTruthy();
    await expect(page.getByTestId('audience-preview')).toContainText(/2 leads/i);

    await page.getByRole('button', { name: 'Criar e enfileirar' }).click();
    await expect.poll(() => createdCampaign).not.toBeNull();
    expect((createdCampaign as { audience_filter?: { states?: string[] } }).audience_filter?.states).toEqual(['RJ']);
    expect(insertedTargets).toBe(2);
  });

  test('filtro sem leads não cria campanha', async ({ page }) => {
    let created = false;
    await page.route('**/rest/v1/prospeccao_settings*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, [{ id: 's', lgpd_accepted_at: '2026-01-01T00:00:00Z' }]);
    });
    await page.route('**/rest/v1/prospeccao_campaigns*', async (route) => {
      if (await passOptions(route)) return;
      if (route.request().method() === 'POST') {
        created = true;
        await fulfillJson(route, 201, { id: 'should-not' });
        return;
      }
      await fulfillJson(route, 200, []);
    });
    await page.route('**/rest/v1/prospeccao_campaign_targets*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, []);
    });
    await page.route('**/rest/v1/prospeccao_leads*', async (route) => {
      if (await passOptions(route)) return;
      const prefer = route.request().headers()['prefer'] ?? '';
      if (prefer.includes('count=exact')) {
        await route.fulfill({
          status: 200,
          headers: { ...cors, 'content-range': '*/0', 'content-type': 'application/json' },
          body: '[]',
        });
        return;
      }
      await fulfillJson(route, 200, []);
    });

    await openCampaigns(page);
    await page.getByRole('button', { name: 'Nova campanha' }).click();
    await page.getByPlaceholder('Nome da campanha').fill('Campanha AM');
    await page.getByTestId('audience-uf-AM').click();
    await expect(page.getByTestId('audience-preview')).toContainText(/0 lead/i);
    await expect(page.getByRole('button', { name: 'Criar e enfileirar' })).toBeDisabled();
    expect(created).toBe(false);
  });

  test('sem filtro não envia state=in', async ({ page }) => {
    const urls: string[] = [];
    await page.route('**/rest/v1/prospeccao_settings*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, [{ id: 's', lgpd_accepted_at: '2026-01-01T00:00:00Z' }]);
    });
    await page.route('**/rest/v1/prospeccao_campaigns*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, []);
    });
    await page.route('**/rest/v1/prospeccao_campaign_targets*', async (route) => {
      if (await passOptions(route)) return;
      await fulfillJson(route, 200, []);
    });
    await page.route('**/rest/v1/prospeccao_leads*', async (route) => {
      if (await passOptions(route)) return;
      urls.push(route.request().url());
      await route.fulfill({
        status: 200,
        headers: { ...cors, 'content-range': '0-2/3', 'content-type': 'application/json' },
        body: '[]',
      });
    });

    await openCampaigns(page);
    await page.getByRole('button', { name: 'Nova campanha' }).click();
    await expect(page.getByTestId('audience-preview')).toBeVisible();
    expect(urls.some((url) => decodeURIComponent(url).includes('state=in'))).toBe(false);
  });
});
