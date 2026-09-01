import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  AppNotification,
  fetchNotifications,
  getNotificationPriority,
  isUrgentNotification,
  resolveStaleUrgentNotifications,
  sortUrgentNotifications,
  syncMissingOsEncaminhadaNotifications,
  syncMissingOsLiberadaNotifications,
  syncMissingOsProntaFaturarNotifications,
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
    if (profile?.role === 'credenciado' && profile.credenciado_id) {
      await syncMissingOsLiberadaNotifications(profile.credenciado_id);
      await syncMissingOsProntaFaturarNotifications(profile.credenciado_id);
      await syncMissingOsEncaminhadaNotifications(profile.credenciado_id);
    }
    const all = await fetchNotifications(50);
    const cleaned = await resolveStaleUrgentNotifications(
      all,
      profile?.role === 'credenciado' ? profile.credenciado_id : null,
    );
    setItems(sortUrgentNotifications(cleaned.filter(isUrgentNotification)));
    setLoading(false);
  }, [profile?.role, profile?.credenciado_id]);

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
