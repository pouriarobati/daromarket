/**
 * Browser-provided acquisition hints. Not trusted financial facts.
 * Store only bounded campaign dimensions and the referrer's hostname:
 * never referrer URLs, query text, or identifiable search terms.
 */
export type AcquisitionProperties = Record<string, string>;

const MAX_DIMENSION = 80;
const MAX_CLICK_ID = 128;
const DIMENSION = /^[\p{L}\p{N}_.-]+$/u;
const CLICK_ID = /^[A-Za-z0-9._~-]+$/;

function dimension(value: string | null): string | undefined {
  const normalized = value?.trim();
  if (!normalized || normalized.length > MAX_DIMENSION || !DIMENSION.test(normalized))
    return undefined;
  return normalized.toLowerCase();
}

function hostname(raw: string): string | undefined {
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
    return host.length <= 120 && /^[a-z0-9.-]+$/.test(host) ? host : undefined;
  } catch {
    return undefined;
  }
}

function organicSearch(host: string): string | undefined {
  if (host === 'google.com' || host.startsWith('google.')) return 'google';
  if (host === 'bing.com' || host.endsWith('.bing.com')) return 'bing';
  if (host === 'duckduckgo.com') return 'duckduckgo';
  if (host === 'search.yahoo.com' || host === 'yahoo.com') return 'yahoo';
  return undefined;
}

export function acquisitionProperties(
  currentUrl: string,
  documentReferrer: string,
): AcquisitionProperties {
  const current = new URL(currentUrl);
  const parameters = current.searchParams;
  const sourceTag = dimension(parameters.get('utm_source'));
  const mediumTag = dimension(parameters.get('utm_medium'));
  const campaign = dimension(parameters.get('utm_campaign'));
  const content = dimension(parameters.get('utm_content'));
  const clickId = parameters.get('torob_clid')?.trim();
  const referrerHost = hostname(documentReferrer);
  const ownHost = current.hostname.toLowerCase().replace(/^www\./, '');
  const externalReferrer = referrerHost && referrerHost !== ownHost ? referrerHost : undefined;
  const validClickId =
    clickId && clickId.length <= MAX_CLICK_ID && CLICK_ID.test(clickId) ? clickId : undefined;

  let source: string;
  let medium: string;
  if (sourceTag) {
    source = sourceTag;
    medium = mediumTag ?? 'unknown';
  } else if (
    validClickId ||
    externalReferrer === 'torob.com' ||
    externalReferrer?.endsWith('.torob.com')
  ) {
    source = 'torob';
    medium = mediumTag ?? 'referral';
  } else if (externalReferrer) {
    source = organicSearch(externalReferrer) ?? externalReferrer;
    medium = organicSearch(externalReferrer) ? 'organic' : 'referral';
  } else {
    source = 'direct';
    medium = 'none';
  }

  return {
    source,
    medium,
    ...(campaign ? { campaign } : {}),
    ...(content ? { campaignContent: content } : {}),
    ...(externalReferrer ? { referrerHost: externalReferrer } : {}),
    ...(validClickId ? { torobClid: validClickId } : {}),
  };
}
