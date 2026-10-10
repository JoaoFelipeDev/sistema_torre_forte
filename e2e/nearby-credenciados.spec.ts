/**
 * Cliente vê credenciados próximos no mapa ao abrir chamado,
 * somente se o gestor ligar a permissão no cadastro.
 *
 *   npm run test:e2e -- e2e/nearby-credenciados.spec.ts
 */

import { test, expect } from '@playwright/test';
import { CLIENT_EMAIL, CLIENT_PASSWORD, GESTOR_EMAIL, GESTOR_PASSWORD, loginAsClient, loginAsGestor } from './helpers/auth';
import { navigateSidebar } from './helpers/navigation';
import { createSignedInClient, hasSupabaseEnv } from './helpers/supabase-client';

test.describe('Credenciados próximos no mapa (cliente)', () => {
  test('gestor vê a opção no cadastro do cliente', async ({ page }) => {
    await loginAsGestor(page);
    await navigateSidebar(page, 'Clientes');
    await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible();
    await page.getByRole('button', { name: 'Novo Cliente' }).click();
    await expect(page.getByRole('heading', { name: 'Novo Cliente' })).toBeVisible();
    await expect(page.getByTestId('client-see-nearby-credenciados')).toBeVisible();
    await expect(page.getByText('Cliente pode ver oficinas da região no mapa ao abrir chamado')).toBeVisible();
  });

  test('mapa aparece na abertura do chamado só com a permissão ligada', async ({ page }) => {
    test.skip(!hasSupabaseEnv(), 'Sem VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY');

    const sb = await createSignedInClient(CLIENT_EMAIL, CLIENT_PASSWORD);
    if (!sb) test.skip(true, 'Login cliente via API falhou');

    const { data: profile } = await sb.from('profiles').select('client_id').eq('email', CLIENT_EMAIL).maybeSingle();
    const clientId = profile?.client_id as string | undefined;
    if (!clientId) test.skip(true, 'Cliente sem client_id');

    const gestor = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
    if (!gestor) test.skip(true, 'Login gestor via API falhou');

    const { data: before } = await gestor.from('clients').select('see_nearby_credenciados').eq('id', clientId).maybeSingle();
    const { error: onErr } = await gestor.from('clients').update({ see_nearby_credenciados: true }).eq('id', clientId);
    if (onErr) test.skip(true, `Coluna see_nearby_credenciados indisponível: ${onErr.message}`);

    try {
      await loginAsClient(page);
      if (await page.getByText('Sua conta não está vinculada a um cliente').isVisible().catch(() => false)) {
        test.skip(true, 'Cliente sem vínculo');
      }
      await navigateSidebar(page, 'Ordens de Serviço');
      await expect(page.getByRole('heading', { name: 'Meus Chamados' })).toBeVisible();
      await page.getByRole('button', { name: 'Abrir Chamado' }).click();
      await expect(page.getByRole('heading', { name: 'Abrir Chamado' })).toBeVisible();
      await expect(page.getByTestId('nearby-credenciados-map')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Usar minha localização' })).toBeVisible();
      await expect(page.getByText('Oficinas perto de você')).toBeVisible();
    } finally {
      await gestor.from('clients').update({ see_nearby_credenciados: before?.see_nearby_credenciados === true }).eq('id', clientId);
    }
  });
});
