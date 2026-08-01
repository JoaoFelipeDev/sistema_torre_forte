import { expect, Page } from '@playwright/test';

export async function navigateSidebar(page: Page, label: string) {
  await page.locator('nav').getByRole('button', { name: label, exact: true }).click();
}

export async function expectPageHeading(page: Page, heading: string) {
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible({ timeout: 10_000 });
}

export async function toggleSidebarGroup(page: Page, groupLabel: string) {
  const groupButton = page.locator('nav button').filter({ hasText: groupLabel }).first();
  await groupButton.click();
}
