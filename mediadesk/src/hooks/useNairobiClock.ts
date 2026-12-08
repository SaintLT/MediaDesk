import { useEffect, useState } from "react";

// Re-render once a minute so date-derived priority updates automatically at the
// Africa/Nairobi day boundary even when a ticket page stays open.
export function useNairobiClock(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return now;
}
