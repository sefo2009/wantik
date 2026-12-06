import { useEffect, useRef, useState } from 'react';
import { ALERTS_REFRESH, getNotificationsUnread } from './notificationsApi';
import { playDing, unlockAudio } from './notifySound';
import { getUnread } from './supportApi';

// One number for the bell: system notifications + unread support messages.
// The sound plays whenever that number goes up.
export function useAlerts(role: string): number {
  const admin = role === 'admin';
  const field = admin || role === 'technician';
  const [total, setTotal] = useState(0);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!field) return;
    let off = false;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      Promise.all([
        getUnread().then((r) => r.unread).catch(() => 0),
        admin ? getNotificationsUnread().then((r) => r.unread).catch(() => 0) : Promise.resolve(0),
      ]).then(([support, notif]) => {
        if (off) return;
        const sum = support + notif;
        if (prev.current !== null && sum > prev.current) playDing();
        prev.current = sum;
        setTotal(sum);
      });
    };
    tick();
    const id = setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener(ALERTS_REFRESH, tick);
    return () => {
      off = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener(ALERTS_REFRESH, tick);
    };
  }, [admin, field]);

  return total;
}