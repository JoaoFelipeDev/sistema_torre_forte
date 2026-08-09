import { expect, Page } from '@playwright/test';

function visibleNav(page: Page) {
  return page.locator('nav:visible').first();
}

export async function ensureNavVisible(page: Page) {
  const nav = visibleNav(page);
  if (await nav.count() > 0 && await nav.isVisible()) return;

  const toggle = page.getByTestId('mobile-menu-toggle');
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(visibleNav(page)).toBeVisible({ timeout: 5_000 });
  }
}

export async function navigateSidebar(page: Page, label: string) {
  await ensureNavVisible(page);
  await visibleNav(page).getByRole('button', { name: label, exact: true }).click();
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
}

export async function expectPageHeading(page: Page, heading: string) {
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible({ timeout: 10_000 });
}

export async function toggleSidebarGroup(page: Page, groupLabel: string) {
  await ensureNavVisible(page);
  const groupButton = visibleNav(page).locator('button').filter({ hasText: groupLabel }).first();
  await groupButton.click();
}
