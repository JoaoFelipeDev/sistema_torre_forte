/**
 * Sugestão de itens da proposta a partir da descrição da OS.
 *
 *   npm run test:e2e -- e2e/os-proposal-suggestions.spec.ts
 */

import { test, expect } from '@playwright/test';
import { hashOsText, suggestionsToBudgetItems } from '../src/lib/os-proposal-suggestions';

test.describe('Sugestão de itens da OS — regras', () => {
  test('hash estável e mapeamento descarta tipo inválido', () => {
    const os = {
      title: 'Manutenção motor',
      description: 'SOLICITO SUBSTITUIÇÃO DE MOTOR DE PARTIDA (ARRANQUE) SUBSTITUIÇÃO OLEO 4 TEMPOS POPA QUICKSILVER 25 W-40 SUBSTITUIÇÃO FILTRO OLEO SUBSTITUIÇÃO ÓLEO DE RABETA',
      diagnosis: '',
      asset_type: 'embarcacao',
    };
    expect(hashOsText(os)).toBe(hashOsText({ ...os }));
    expect(hashOsText(os)).not.toBe(hashOsText({ ...os, description: 'outro' }));

    const empty = {
      item_type: 'peca' as const,
      description: '',
      quantity: 1,
      unit_price: 0,
      sku: '',
      brand: '',
      origin: '',
      discount_percent: '0',
    };
    const rows = suggestionsToBudgetItems({
      items: [
        { item_type: 'peca', description: 'Motor de partida', quantity: 1, unit_price: 99 },
        { item_type: 'servico', description: 'Substituição / instalação', quantity: 1, unit_price: 10 },
        { item_type: 'x' as 'peca', description: 'inválido', quantity: 1, unit_price: 0 },
      ],
    }, { parts: 10, services: 5 }, empty);

    expect(rows).toHaveLength(2);
    expect(rows[0]?.unit_price).toBe(0);
    expect(rows[0]?.discount_percent).toBe('10');
    expect(rows[1]?.discount_percent).toBe('5');
    expect(rows.every((row) => row.description.length > 0)).toBeTruthy();
  });
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

test.describe('Sugestão de itens da OS — modal', () => {
  test('preenche linhas da OS-1103 e limpar volta ao vazio', async ({ page }) => {
    await page.route('**/functions/v1/suggest-os-proposal-items', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 200, headers: cors, body: '' });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          ok: true,
          suggestions: {
            items: [
              { item_type: 'peca', description: 'Motor de partida (arranque)', quantity: 1, unit_price: 0 },
              { item_type: 'peca', description: 'Óleo 4 tempos popa Quicksilver 25W-40', quantity: 1, unit_price: 0 },
              { item_type: 'peca', description: 'Filtro de óleo', quantity: 1, unit_price: 0 },
              { item_type: 'peca', description: 'Óleo de rabeta', quantity: 1, unit_price: 0 },
              { item_type: 'servico', description: 'Substituição / instalação', quantity: 1, unit_price: 0, confidence: 0.3 },
            ],
            notes_suggestion: 'Itens extraídos da descrição da OS-1103.',
          },
        }),
      });
    });

    const { loginAsCredenciado } = await import('./helpers/auth');
    const { navigateSidebar, expectPageHeading } = await import('./helpers/navigation');
    try {
      await loginAsCredenciado(page);
    } catch {
      test.skip(true, 'Credenciado de E2E não está configurado neste ambiente.');
    }
    if (await page.getByText('Conta não vinculada a um credenciado').isVisible().catch(() => false)) {
      test.skip(true, 'Credenciado sem credenciado_id vinculado.');
    }
    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');
    const cards = page.locator('[data-os-id]');
    const cardCount = await cards.count();
    let opened = false;
    for (let i = 0; i < cardCount; i += 1) {
      await cards.nth(i).locator('.cursor-pointer').first().click();
      const send = cards.nth(i).getByRole('button', { name: 'Enviar Proposta' });
      if (await send.isVisible().catch(() => false)) {
        await send.click();
        opened = true;
        break;
      }
    }
    if (!opened) {
      test.skip(true, 'Nenhuma OS elegível para proposta neste credenciado.');
    }
    await expect(page.getByRole('heading', { name: /^Proposta —/ })).toBeVisible();
    await expect(page.getByTestId('budget-item-description').first()).toHaveValue(/motor de partida|óleo|filtro|rabeta/i, { timeout: 15_000 });
    const descriptions = page.getByTestId('budget-item-description');
    await expect(descriptions).not.toHaveCount(1);
    await page.getByTestId('proposal-clear-suggestions').click();
    await expect(descriptions).toHaveCount(1);
    await expect(descriptions.first()).toHaveValue('');
  });
});
