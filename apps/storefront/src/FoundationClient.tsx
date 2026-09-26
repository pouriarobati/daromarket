'use client';

import { useEffect, useState } from 'react';
import { FoundationPage } from './FoundationPage.tsx';

export function FoundationClient() {
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/health/live/', { cache: 'no-store', signal: controller.signal })
      .then((response) => setAvailable(response.ok))
      .catch(() => {
        if (!controller.signal.aborted) setAvailable(false);
      });
    return () => controller.abort();
  }, []);

  if (available === null) return <p role="status">Checking service…</p>;
  return <FoundationPage available={available} />;
}
