/**

 * E2E — Layout responsivo: overflow e Funil Financeiro

 */



import { test, expect, type Page } from '@playwright/test';

import { loginAsGestor } from './helpers/auth';

import { navigateSidebar, expectPageHeading, navigateFrota } from './helpers/navigation';

import {

  assertMobileResponsiveList,

  assertNotebookFullTable,

  getPageOverflowX,

  getWorstCardOverflow,

} from './helpers/responsive-layout';



const VIEWPORTS = [

  { name: 'mobile', width: 390, height: 844 },

  { name: 'tablet', width: 768, height: 1024 },

  { name: 'laptop', width: 1280, height: 800 },

  { name: 'desktop', width: 1440, height: 900 },

] as const;



const MOBILE = { width: 390, height: 844 };



async function assertFunilReadable(page: Page) {

  const funnel = page.locator('.dashboard-panel').filter({ hasText: 'Funil Financeiro' });

  await expect(funnel).toBeVisible({ timeout: 15_000 });



  await expect(funnel.getByText('Contratado')).toBeVisible();

  await expect(funnel.getByText('Saldo disponível')).toBeVisible();



  const box = await funnel.boundingBox();

  expect(box, 'Funil precisa ter bounding box').toBeTruthy();



  const overflow = await funnel.evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));

  expect(overflow, `Funil Financeiro com overflow horizontal de ${overflow}px`).toBeLessThanOrEqual(2);



  const clipped = await funnel.evaluate((panel) => {

    const rect = panel.getBoundingClientRect();

    const values = Array.from(panel.querySelectorAll('.font-mono, [class*="tabular-nums"]'));

    return values.some((node) => {

      const r = node.getBoundingClientRect();

      if (r.width < 4 || r.height < 4) return false;

      return r.right > rect.right + 2 || r.left < rect.left - 2;

    });

  });

  expect(clipped, 'Texto monetário cortado fora do Funil').toBe(false);

}



test.describe('Layout responsivo — overflow', () => {

  for (const vp of VIEWPORTS) {

    test(`Dashboard @ ${vp.name} (${vp.width}px) — Funil sem corte e página sem overflow`, async ({ page }) => {

      await page.setViewportSize({ width: vp.width, height: vp.height });

      await loginAsGestor(page);

      await expect(page.getByRole('heading', { name: /Dashboard/i })).toBeVisible({ timeout: 15_000 });



      const funnel = page.locator('.dashboard-panel').filter({ hasText: 'Funil Financeiro' });

      await funnel.scrollIntoViewIfNeeded();

      await assertFunilReadable(page);



      const pageOverflow = await getPageOverflowX(page);

      expect(pageOverflow, `Documento com overflow-x de ${pageOverflow}px`).toBeLessThanOrEqual(8);



      const { worst, offenders } = await getWorstCardOverflow(page);

      expect(

        worst,

        `Cards com overflow (pior ${worst}px): ${offenders.map((o) => `[${o.overflow}px] ${o.text}`).join(' | ')}`,

      ).toBeLessThanOrEqual(8);

    });

  }



  test('Telas principais @ 1280px — varredura de overflow em cards', async ({ page }) => {

    await page.setViewportSize({ width: 1280, height: 800 });

    await loginAsGestor(page);



    const routes: { label: string; heading: string }[] = [

      { label: 'Dashboard', heading: 'Dashboard Operacional' },

      { label: 'Embarcações', heading: 'Embarcações' },

      { label: 'Veículos', heading: 'Veículos' },

      { label: 'Contratos', heading: 'Contratos' },

      { label: 'Ordens de Serviço', heading: 'Ordens de Serviço' },

      { label: 'Orçamentos', heading: 'Orçamentos' },

      { label: 'Relatórios', heading: 'Relatórios' },

    ];



    const failures: string[] = [];



    for (const route of routes) {

      if (route.label === 'Embarcações' || route.label === 'Veículos') {

        await navigateFrota(page, route.label);

      } else {

        await navigateSidebar(page, route.label);

      }

      await expectPageHeading(page, route.heading);



      const pageOverflow = await getPageOverflowX(page);

      const { worst, offenders } = await getWorstCardOverflow(page);



      if (pageOverflow > 8) {

        failures.push(`${route.label}: page overflow ${pageOverflow}px`);

      }

      if (worst > 8) {

        failures.push(

          `${route.label}: card overflow ${worst}px — ${offenders.map((o) => o.text).join('; ')}`,

        );

      }

    }



    expect(failures, failures.join('\n')).toEqual([]);

  });



  test('Funil Financeiro @ 1100px — coluna estreita (cenário do bug)', async ({ page }) => {

    await page.setViewportSize({ width: 1100, height: 800 });

    await loginAsGestor(page);



    const funnel = page.locator('.dashboard-panel').filter({ hasText: 'Funil Financeiro' });

    await funnel.scrollIntoViewIfNeeded();

    await assertFunilReadable(page);



    await expect(funnel.getByText('Empenhado').first()).toBeVisible();

    await expect(funnel.getByRole('button', { name: 'Global' })).toBeVisible();

    await expect(funnel.getByRole('button', { name: 'Contrato' })).toBeVisible();

  });

});



test.describe('Layout responsivo — tabelas completas @ notebook 1240px', () => {
  const fleetRoutes = [
    { label: 'Veículos', heading: 'Veículos', headers: ['Placa', 'Veículo', 'Cliente', 'Ano', 'KM', 'Status'] },
    { label: 'Embarcações', heading: 'Embarcações', headers: ['Embarcação', 'Tipo', 'Cliente', 'Comprimento', 'Passageiros', 'Status'] },
    { label: 'Máquinas e Caminhões', heading: 'Máquinas e Caminhões', headers: ['Equipamento', 'Tipo', 'Placa', 'Cliente', 'Horas/KM', 'Status'] },
    { label: 'Aeronaves', heading: 'Aeronaves', headers: ['Matrícula', 'Tipo', 'Aeronave', 'Cliente', 'Horas', 'Status'] },
  ] as const;

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1240, height: 800 });
    await loginAsGestor(page);
  });

  for (const route of fleetRoutes) {
    test(`${route.label} @ 1240px — todas as colunas visíveis, sem page overflow`, async ({ page }) => {
      await navigateFrota(page, route.label);
      await expectPageHeading(page, route.heading);
      await assertNotebookFullTable(page, route.label, [...route.headers]);
    });
  }

  test('Ordens de Serviço @ 1240px — tabela desktop visível sem colunas ocultas', async ({ page }) => {
    await navigateSidebar(page, 'Ordens de Serviço');
    await expectPageHeading(page, 'Ordens de Serviço');
    await assertNotebookFullTable(page, 'Ordens de Serviço', ['OS', 'Título', 'Cliente', 'Status']);
  });
});

test.describe('Layout responsivo — Frota gestor @ mobile', () => {

  const fleetRoutes = [

    { label: 'Embarcações', heading: 'Embarcações' },

    { label: 'Veículos', heading: 'Veículos' },

    { label: 'Máquinas e Caminhões', heading: 'Máquinas e Caminhões' },

    { label: 'Aeronaves', heading: 'Aeronaves' },

  ] as const;



  test.beforeEach(async ({ page }) => {

    await page.setViewportSize(MOBILE);

    await loginAsGestor(page);

  });



  for (const route of fleetRoutes) {

    test(`${route.label} @ mobile — cards visíveis, tabela oculta, sem overflow`, async ({ page }) => {

      await navigateFrota(page, route.label);

      await expectPageHeading(page, route.heading);

      await assertMobileResponsiveList(page, route.label);

    });

  }

});



test.describe('Layout responsivo — Operacional gestor @ mobile', () => {

  const operacionalRoutes = [

    { label: 'Ordens de Serviço', heading: 'Ordens de Serviço' },

    { label: 'Orçamentos', heading: 'Orçamentos' },

    { label: 'Preventiva', heading: 'Manutenção Preventiva' },

    { label: 'Abastecimentos', heading: 'Abastecimentos' },

  ] as const;



  test.beforeEach(async ({ page }) => {

    await page.setViewportSize(MOBILE);

    await loginAsGestor(page);

  });



  for (const route of operacionalRoutes) {

    test(`${route.label} @ mobile — cards visíveis, tabela oculta, sem overflow`, async ({ page }) => {

      await navigateSidebar(page, route.label);

      await expectPageHeading(page, route.heading);

      await assertMobileResponsiveList(page, route.label);

    });

  }

});


