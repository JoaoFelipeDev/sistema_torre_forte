import { expect, Page } from '@playwright/test';

export const GESTOR_EMAIL = process.env.E2E_EMAIL ?? 'gestor@gmail.com';
export const GESTOR_PASSWORD = process.env.E2E_PASSWORD ?? '123456';

export const CLIENT_EMAIL = process.env.E2E_CLIENT_EMAIL ?? 'cliente@gmail.com';
export const CLIENT_PASSWORD = process.env.E2E_CLIENT_PASSWORD ?? process.env.E2E_PASSWORD ?? '123456';

export const CREDENCIADO_EMAIL = process.env.E2E_CREDENCIADO_EMAIL ?? 'credenciado@gmail.com';
export const CREDENCIADO_PASSWORD = process.env.E2E_CREDENCIADO_PASSWORD ?? process.env.E2E_PASSWORD ?? '123456';

export type LoginRole = 'gestor' | 'cliente' | 'credenciado';

export async function openLogin(page: Page) {
  await page.goto('/');
  const acessar = page.getByRole('button', { name: 'Acessar o sistema' });
  await expect(acessar.first()).toBeVisible({ timeout: 15_000 });
  await acessar.first().click();
  await expect(page.getByTestId('login-role-select')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quem está entrando?' })).toBeVisible();
}

export async function selectLoginRole(page: Page, role: LoginRole) {
  await page.getByTestId(`login-role-${role}`).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
}

export async function login(page: Page, email: string, password: string, role: LoginRole = 'gestor') {
  await openLogin(page);
  await selectLoginRole(page, role);
  await page.getByPlaceholder('seunome@gmail.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function loginAsGestor(page: Page) {
  await login(page, GESTOR_EMAIL, GESTOR_PASSWORD, 'gestor');
  // Usa o H1 do dashboard (visível em qualquer viewport; "Painel operacional" é lg+ only)
  await expect(page.getByRole('heading', { name: 'Dashboard Operacional' })).toBeVisible({ timeout: 20_000 });
}

export async function loginAsClient(page: Page) {
  await login(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
  await expect(page.getByText('Cliente').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible({ timeout: 10_000 });
}

export async function loginAsCredenciado(page: Page) {
  await login(page, CREDENCIADO_EMAIL, CREDENCIADO_PASSWORD, 'credenciado');
  await expect(page.getByText('Credenciado').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Meu Painel' })).toBeVisible({ timeout: 10_000 });
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(
    page.getByRole('button', { name: 'Acessar o sistema' }).first()
      .or(page.getByTestId('login-role-select'))
      .or(page.getByRole('heading', { name: 'Entrar' })),
  ).toBeVisible({ timeout: 10_000 });
}
