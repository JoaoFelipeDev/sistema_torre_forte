import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  AppNotification,
  fetchNotifications,
  getNotificationPriority,
  isUrgentNotification,
  resolveStaleUrgentNotifications,
  sortUrgentNotifications,
} from '../lib/notifications';
import { supabase } from '../lib/supabase';

export function useUrgentNotifications() {
  const { profile } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (profile?.role === 'gestor') {
      await supabase.rpc('generate_appointment_reminders');
    }
    const all = await fetchNotifications(50);
    const cleaned = await resolveStaleUrgentNotifications(all);
    setItems(sortUrgentNotifications(cleaned.filter(isUrgentNotification)));
    setLoading(false);
  }, [profile?.role]);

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
