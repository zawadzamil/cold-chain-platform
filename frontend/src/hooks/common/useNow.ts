import { useEffect, useState } from 'react';

/** The current time, refreshed every 15 seconds for countdowns shown in minutes. */
const useNow = (): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

export default useNow;
