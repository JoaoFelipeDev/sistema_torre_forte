import { expect, Page } from '@playwright/test';

function visibleNav(page: Page) {
  return page.locator('nav:visible').first();
}

export async function ensureNavVisible(page: Page) {
  await dismissUrgentModalIfPresent(page);
  const nav = visibleNav(page);
  if (await nav.count() > 0 && await nav.isVisible()) return;

  const toggle = page.getByTestId('mobile-menu-toggle');
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(visibleNav(page)).toBeVisible({ timeout: 5_000 });
  }
}

export async function dismissUrgentModalIfPresent(page: Page) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const modal = page.getByTestId('urgent-alert-modal');
    if (!(await modal.isVisible().catch(() => false))) {
      if (attempt < 7) await page.waitForTimeout(250);
      continue;
    }
    await page.getByTestId('urgent-modal-dismiss').click();
    await expect(modal).not.toBeVisible({ timeout: 5_000 });
    return;
  }
}

export async function navigateSidebar(page: Page, label: string, opts?: { keepUrgentModal?: boolean }) {
  await ensureNavVisible(page);
  if (!opts?.keepUrgentModal) await dismissUrgentModalIfPresent(page);
  await page.keyboard.press('Escape').catch(() => {});
  const btn = visibleNav(page).getByRole('button', { name: label, exact: true });
  try {
    await btn.click({ timeout: 8_000 });
  } catch {
    // Overlay de modal urgente/detalhe pode interceptar — força o clique no menu
    if (!opts?.keepUrgentModal) await dismissUrgentModalIfPresent(page);
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => {
      document.querySelectorAll('[data-testid="urgent-alert-modal"]').forEach((el) => el.remove());
    });
    await btn.click({ force: true, timeout: 8_000 });
  }
  if (!opts?.keepUrgentModal) await dismissUrgentModalIfPresent(page);
}

export async function ensureSidebarGroupExpanded(page: Page, groupLabel: string, childLabel: string) {
  await ensureNavVisible(page);
  const nav = visibleNav(page);
  const child = nav.getByRole('button', { name: childLabel, exact: true });
  if (await child.isVisible()) return;

  const groupButton = nav.locator('button').filter({ hasText: groupLabel }).first();
  await groupButton.click();
  await expect(child).toBeVisible({ timeout: 5_000 });
}

export async function navigateFrota(page: Page, label: string) {
  await ensureNavVisible(page);
  await ensureSidebarGroupExpanded(page, 'Frota', label);
  await visibleNav(page).getByRole('button', { name: label, exact: true }).click();
  await dismissUrgentModalIfPresent(page);
}

export async function navigateMeuNegocio(page: Page, label: string) {
  await ensureNavVisible(page);
  await ensureSidebarGroupExpanded(page, 'Meu Negócio', label);
  await visibleNav(page).getByRole('button', { name: label, exact: true }).click();
  await dismissUrgentModalIfPresent(page);
}

export async function expectPageHeading(page: Page, heading: string) {
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible({ timeout: 10_000 });
}

export async function toggleSidebarGroup(page: Page, groupLabel: string) {
  await ensureNavVisible(page);
  const groupButton = visibleNav(page).locator('button').filter({ hasText: groupLabel }).first();
  await groupButton.click();
}
