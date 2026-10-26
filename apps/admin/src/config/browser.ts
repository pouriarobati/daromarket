import { readPublicConfig } from './public.js';
const candidateRelease = import.meta.env['VITE_RELEASE'] as string | undefined;
export const adminRelease =
  candidateRelease && /^[A-Za-z0-9._-]{1,64}$/.test(candidateRelease)
    ? candidateRelease
    : 'unknown';
export const publicConfig = readPublicConfig(
  { apiOrigin: import.meta.env['VITE_API_ORIGIN'] as string | undefined },
  window.location.origin,
);
