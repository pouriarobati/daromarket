// Pure local-only release policy shared by the supervisor and cutover controller.
export const safeProviders = Object.freeze({
  DARO_NIKSMS_CONTACT_SYNC_ENABLED: 'false',
  DARO_SMS_OUTBOUND_ENABLED: 'false',
  DARO_TAPIN_ENABLED: 'false',
  DARO_ZIBAL_ENABLED: 'false',
  DARO_DIGIPAY_ENABLED: 'false',
});

export function protectedLocalEnvironment(profile, extra, publicOrigin, apiOrigin) {
  return {
    ...profile,
    ...extra,
    ...safeProviders,
    DARO_PUBLIC_ORIGIN: publicOrigin,
    DARO_API_ORIGIN: apiOrigin,
  };
}

export function verifiedSupervisor(states) {
  if (states.length !== 4) throw new Error('Expected four local service listeners');
  if (states.every((entry) => entry === null)) return null;
  if (
    states.some(
      (entry) =>
        !entry ||
        !Number.isSafeInteger(entry.parent) ||
        entry.parent < 1 ||
        entry.parent !== states[0].parent,
    )
  )
    throw new Error('Local service ports are not owned by the same preview supervisor');
  const owner = states[0];
  if (
    !/node\.exe/i.test(owner.command ?? '') ||
    !/(launch-local-main-safe\.mjs|local-preview-supervisor\.mjs)/i.test(owner.command ?? '')
  )
    throw new Error('Unknown local preview supervisor; refusing to terminate');
  return owner.parent;
}
