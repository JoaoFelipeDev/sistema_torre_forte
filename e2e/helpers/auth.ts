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
  await expect(page.getByRole('heading', { name: 'Dashboard Operacional' })).toBeVisible({ timeout: 20_000 });
  await dismissUrgentAlert(page);
}

export async function loginAsCredenciado(page: Page) {
  await login(page, CREDENCIADO_EMAIL, CREDENCIADO_PASSWORD, 'credenciado');
  const invalid = page.getByText('E-mail ou senha inválidos.');
  const dashboard = page.getByRole('heading', { name: 'Meu Painel' });
  await expect(invalid.or(dashboard)).toBeVisible({ timeout: 20_000 });
  if (await invalid.isVisible()) {
    throw new Error(`Login credenciado falhou para ${CREDENCIADO_EMAIL}. Configure E2E_CREDENCIADO_EMAIL no .env.`);
  }
}

export async function loginAsClient(page: Page) {
  await login(page, CLIENT_EMAIL, CLIENT_PASSWORD, 'cliente');
  const invalid = page.getByText('E-mail ou senha inválidos.');
  const dashboard = page.getByRole('heading', { name: 'Meu Painel' });
  await expect(invalid.or(dashboard)).toBeVisible({ timeout: 20_000 });
  if (await invalid.isVisible()) {
    throw new Error(`Login cliente falhou para ${CLIENT_EMAIL}. Configure E2E_CLIENT_EMAIL no .env.`);
  }
}

export async function loginDemoUser(
  page: Page,
  email: string,
  password: string,
  role: LoginRole,
) {
  const onForm = await page.getByRole('heading', { name: 'Entrar' }).isVisible().catch(() => false);
  const onRoles = await page.getByTestId('login-role-select').isVisible().catch(() => false);
  if (!onForm && !onRoles) {
    await openLogin(page);
    await selectLoginRole(page, role);
  } else if (onRoles) {
    await selectLoginRole(page, role);
  } else {
    await page.getByRole('button', { name: 'Trocar perfil' }).click();
    await selectLoginRole(page, role);
  }
  await page.getByPlaceholder('seunome@gmail.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function dismissUrgentAlert(page: Page) {
  for (let i = 0; i < 3; i++) {
    const modal = page.getByTestId('urgent-alert-modal');
    if (!(await modal.isVisible().catch(() => false))) return;

    const dismiss = page.getByTestId('urgent-modal-dismiss');
    if (await dismiss.isVisible().catch(() => false)) {
      await dismiss.click({ force: true }).catch(() => {});
    } else {
      await page.keyboard.press('Escape').catch(() => {});
    }
    await page.waitForTimeout(300);
  }
  // Último recurso: remove overlay se ainda bloquear cliques
  if (await page.getByTestId('urgent-alert-modal').isVisible().catch(() => false)) {
    await page.evaluate(() => {
      document.querySelectorAll('[data-testid="urgent-alert-modal"]').forEach((el) => el.remove());
    });
  }
}

export async function logout(page: Page) {
  await dismissUrgentAlert(page);
  const sair = page.locator('aside').getByRole('button', { name: 'Sair' });
  if (await sair.isVisible().catch(() => false)) {
    await sair.click({ timeout: 5_000 }).catch(() => {});
  }

  // Cliente com 9+ alertas: o modal urgente intercepta o clique em Sair.
  // Limpa a sessão e recarrega a home para garantir troca de perfil.
  await page.evaluate(() => {
    try { localStorage.clear(); } catch { /* ignore */ }
    try { sessionStorage.clear(); } catch { /* ignore */ }
  });
  await page.context().clearCookies();
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Acessar o sistema' }).first()
      .or(page.getByTestId('login-role-select'))
      .or(page.getByRole('heading', { name: 'Entrar' })),
  ).toBeVisible({ timeout: 15_000 });
}
