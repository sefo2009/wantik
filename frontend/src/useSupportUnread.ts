import { useEffect, useState } from 'react';
import { getUnread } from './supportApi';

export function useSupportUnread(enabled: boolean): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      getUnread()
        .then((r) => {
          if (!off) setCount(r.unread);
        })
        .catch(() => undefined);
    };
    tick();
    const id = setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      off = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [enabled]);

  return count;
}