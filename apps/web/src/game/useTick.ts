import { useEffect, useState } from 'react';

/** Hora local que se actualiza cada `intervalMs` mientras `active`; inactivo no gasta nada. */
export function useTick(active: boolean, intervalMs = 100): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);
  return now;
}
