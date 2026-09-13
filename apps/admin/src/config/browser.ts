import { readPublicConfig } from './public.js';
export const publicConfig = readPublicConfig(
  { apiOrigin: import.meta.env['VITE_API_ORIGIN'] as string | undefined },
  window.location.origin,
);
