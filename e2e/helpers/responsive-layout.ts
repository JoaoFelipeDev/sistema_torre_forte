import { expect, Page } from '@playwright/test';

export async function getPageOverflowX(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return Math.max(doc.scrollWidth - doc.clientWidth, body.scrollWidth - body.clientWidth, 0);
  });
}

export async function getWorstCardOverflow(page: Page): Promise<{
  worst: number;
  offenders: { text: string; overflow: number }[];
}> {
  return page.evaluate(() => {
    const root = document.querySelector('main') ?? document.body;
    const nodes = root.querySelectorAll('.dashboard-panel, .card, .panel, .kpi-card');
    const offenders: { text: string; overflow: number }[] = [];
    let worst = 0;

    nodes.forEach((el) => {
      const html = el as HTMLElement;
      const overflow = Math.max(0, html.scrollWidth - html.clientWidth);
      if (overflow > 2) {
        const text = (html.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        offenders.push({ text, overflow });
        worst = Math.max(worst, overflow);
      }
    });

    offenders.sort((a, b) => b.overflow - a.overflow);
    return { worst, offenders: offenders.slice(0, 8) };
  });
}

export async function assertMobileResponsiveList(page: Page, routeLabel: string) {
  await expect(page.getByTestId('responsive-desktop-table')).toBeHidden();

  const mobileList = page.getByTestId('responsive-mobile-list');
  const hasRows = await mobileList.count() > 0;
  if (hasRows) {
    await expect(mobileList).toBeVisible();
  }

  const pageOverflow = await getPageOverflowX(page);
  expect(pageOverflow, `overflow-x ${pageOverflow}px em ${routeLabel}`).toBeLessThanOrEqual(8);

  const { worst, offenders } = await getWorstCardOverflow(page);
  expect(
    worst,
    `Cards com overflow em ${routeLabel}: ${offenders.map((o) => o.text).join('; ')}`,
  ).toBeLessThanOrEqual(8);

  const overlappingActions = hasRows ? await page.evaluate(() => {
    const list = document.querySelector('[data-testid="responsive-mobile-list"]');
    if (!list) return false;
    const buttons = Array.from(list.querySelectorAll('button'));
    for (let i = 0; i < buttons.length; i++) {
      const a = buttons[i].getBoundingClientRect();
      for (let j = i + 1; j < buttons.length; j++) {
        const b = buttons[j].getBoundingClientRect();
        const overlap = !(a.right <= b.left + 2 || b.right <= a.left + 2 || a.bottom <= b.top + 2 || b.bottom <= a.top + 2);
        if (overlap) return true;
      }
    }
    return false;
  }) : false;
  expect(overlappingActions, `Botões sobrepostos no card mobile — ${routeLabel}`).toBe(false);
}
