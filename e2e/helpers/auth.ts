import { expect, Page } from '@playwright/test';

export const GESTOR_EMAIL = process.env.E2E_EMAIL ?? 'gestor@gmail.com';
export const GESTOR_PASSWORD = process.env.E2E_PASSWORD ?? '123456';

export async function openLogin(page: Page) {
  await page.goto('/');
  const acessar = page.getByRole('button', { name: 'Acessar o sistema' });
  await expect(acessar.first()).toBeVisible({ timeout: 15_000 });
  await acessar.first().click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
}

export async function login(page: Page, email: string, password: string) {
  await openLogin(page);
  await page.getByPlaceholder('seunome@gmail.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function loginAsGestor(page: Page) {
  await login(page, GESTOR_EMAIL, GESTOR_PASSWORD);
  await expect(page.getByText('Painel operacional')).toBeVisible({ timeout: 20_000 });
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Acessar o sistema' }).first()).toBeVisible({ timeout: 10_000 });
}
