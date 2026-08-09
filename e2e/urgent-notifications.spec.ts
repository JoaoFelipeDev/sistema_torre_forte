/**
 * E2E — Alertas urgentes (banner + modal ao trocar de tela)
 */
import { test, expect } from '@playwright/test';
import { loginAsGestor } from './helpers/auth';
import { navigateSidebar, expectPageHeading } from './helpers/navigation';
import {
  cleanupE2eUrgentNotifications,
  E2E_URGENT_NOTIFICATION_TITLE,
  getGestorUserId,
  hasServiceRoleEnv,
  markNotificationReadById,
  seedCriticalNotification,
  seedWarningNotification,
} from './helpers/notifications';

test.describe('Alertas urgentes de notificação', () => {
  let userId: string;
  let notificationId: string;

  test.beforeAll(async () => {
    if (!hasServiceRoleEnv()) return;
    const id = await getGestorUserId();
    if (!id) return;
    userId = id;
    const notifId = await seedCriticalNotification(userId);
    if (notifId) notificationId = notifId;
  });

  test.afterAll(async () => {
    if (userId) await cleanupE2eUrgentNotifications(userId);
  });

  test('banner vermelho exibe pendência crítica após login', async ({ page }) => {
    if (!hasServiceRoleEnv() || !notificationId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY e perfil gestor.');
    }

    await loginAsGestor(page);

    const banner = page.getByTestId('urgent-alerts-banner');
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toContainText(E2E_URGENT_NOTIFICATION_TITLE);
    await expect(banner.getByTestId('urgent-banner-resolve')).toBeVisible();
  });

  test('modal crítico aparece ao trocar de módulo', async ({ page }) => {
    if (!hasServiceRoleEnv() || !notificationId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY.');
    }

    await loginAsGestor(page);
    await expect(page.getByTestId('urgent-alerts-banner')).toBeVisible({ timeout: 15_000 });

    const modal = page.getByTestId('urgent-alert-modal');
    await expect(modal).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('urgent-modal-dismiss').click();
    await expect(modal).not.toBeVisible();

    await navigateSidebar(page, 'Contratos', { keepUrgentModal: true });
    await expectPageHeading(page, 'Contratos');
    await expect(modal).toBeVisible({ timeout: 10_000 });
    await expect(modal).toContainText('Ação urgente necessária');
  });

  test('"Ir resolver" navega para o módulo indicado', async ({ page }) => {
    if (!hasServiceRoleEnv() || !notificationId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY.');
    }

    await loginAsGestor(page);
    await expect(page.getByTestId('urgent-alert-modal')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('urgent-modal-resolve').click();
    await expect(page.getByRole('heading', { name: 'Contratos', level: 1 })).toBeVisible({ timeout: 10_000 });
  });

  test('banner some após marcar notificação como lida', async ({ page }) => {
    if (!hasServiceRoleEnv() || !notificationId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY.');
    }

    await markNotificationReadById(notificationId);
    await loginAsGestor(page);

    const banner = page.getByTestId('urgent-alerts-banner');
    await expect(banner).not.toContainText(E2E_URGENT_NOTIFICATION_TITLE, { timeout: 15_000 });
  });

  test('alerta warning exibe banner com mensagem de atenção', async ({ page }) => {
    if (!hasServiceRoleEnv() || !userId) {
      test.skip(true, 'Requer SUPABASE_SERVICE_ROLE_KEY.');
    }

    if (notificationId) await markNotificationReadById(notificationId);
    await cleanupE2eUrgentNotifications(userId);
    await seedWarningNotification(userId);

    await loginAsGestor(page);
    const banner = page.getByTestId('urgent-alerts-banner');
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toContainText('E2E Alerta Atenção');

    await page.getByTestId('urgent-modal-dismiss').click({ timeout: 1000 }).catch(() => {});
    await navigateSidebar(page, 'Clientes');
    await expectPageHeading(page, 'Clientes');
    await expect(banner).toContainText('E2E Alerta Atenção');

    await cleanupE2eUrgentNotifications(userId);
  });
});
