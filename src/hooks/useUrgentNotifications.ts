import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppNotification,
  fetchNotifications,
  getNotificationPriority,
  isUrgentNotification,
  resolveStaleOsAbertaNotifications,
} from '../lib/notifications';

export function useUrgentNotifications() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const all = await fetchNotifications(50);
    const urgent = all.filter(isUrgentNotification);
    const cleaned = await resolveStaleOsAbertaNotifications(urgent);
    setItems(cleaned.filter(isUrgentNotification));
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), 15_000);
    const onUpdate = () => void refresh();
    window.addEventListener('notifications-updated', onUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('notifications-updated', onUpdate);
    };
  }, [refresh]);

  const criticalItems = useMemo(
    () => items.filter((n) => getNotificationPriority(n) === 'critical'),
    [items],
  );

  const warningItems = useMemo(
    () => items.filter((n) => getNotificationPriority(n) === 'warning'),
    [items],
  );

  return { urgentItems: items, criticalItems, warningItems, loading, refresh };
}
