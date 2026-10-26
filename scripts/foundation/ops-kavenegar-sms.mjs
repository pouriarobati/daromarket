/**
 * Dedicated low-volume operations alert channel. Deliberately independent of the
 * customer SMS worker: an API outage must not block an external health alert.
 */
const PHONE = /^09[0-9]{9}$/;

export function kavenegarAlertConfig(env) {
  if (env.DARO_OPS_MONITOR_SCOPE !== 'production')
    throw new Error('Kavenegar operations SMS is allowed for production monitoring only');
  const apiKey = env.DARO_OPS_KAVENEGAR_API_KEY ?? env.DARO_KAVENEGAR_API_KEY;
  if (!apiKey || !/^[A-Za-z0-9_-]{8,256}$/.test(apiKey))
    throw new Error('DARO_OPS_KAVENEGAR_API_KEY must be configured securely');
  const recipients = (env.DARO_OPS_ALERT_SMS_RECIPIENTS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (
    recipients.length < 1 ||
    recipients.length > 2 ||
    new Set(recipients).size !== recipients.length ||
    recipients.some((item) => !PHONE.test(item))
  )
    throw new Error('DARO_OPS_ALERT_SMS_RECIPIENTS must contain one or two unique Iranian mobiles');
  const sender = env.DARO_OPS_KAVENEGAR_SENDER ?? env.DARO_KAVENEGAR_SENDER;
  if (sender !== undefined && !/^\+?[0-9]{5,20}$/.test(sender))
    throw new Error('DARO_OPS_KAVENEGAR_SENDER must be a valid sender number');
  const capRaw = env.DARO_OPS_ALERT_SMS_DAILY_CAP ?? '10';
  if (!/^[0-9]+$/.test(capRaw) || Number(capRaw) < recipients.length || Number(capRaw) > 50)
    throw new Error('DARO_OPS_ALERT_SMS_DAILY_CAP must be between recipient count and 50');
  return { kind: 'kavenegar', apiKey, recipients, sender, dailyCap: Number(capRaw) };
}

export function kavenegarAlertText(event) {
  if (
    event.scope !== 'production' ||
    event.event !== 'down' ||
    event.severity !== 'critical' ||
    !['api', 'storefront', 'admin'].includes(event.component)
  )
    throw new Error('Only critical production outages may be sent by SMS');
  const status =
    Number.isInteger(event.status) && event.status >= 100 && event.status <= 599
      ? 'HTTP ' + event.status
      : 'network error';
  const time = new Date(event.timestamp);
  if (!Number.isFinite(time.getTime())) throw new Error('Invalid alert timestamp');
  // ASCII keeps a short alert in one SMS segment. No customer/order/secret data.
  return (
    'DaroMarket PROD: ' +
    event.component +
    ' DOWN (' +
    status +
    '). ' +
    time.toISOString().slice(0, 16) +
    ' UTC'
  );
}

/**
 * One attempt only: a timeout after POST can mean the SMS was already accepted.
 * The caller persists the attempt BEFORE invoking this function. Failed/uncertain
 * sends remain in durable manual-review state; never automatically resend.
 */
export async function sendKavenegarAlert(config, event, fetchImpl = fetch) {
  const message = kavenegarAlertText(event);
  const url =
    'https://api.kavenegar.com/v1/' + encodeURIComponent(config.apiKey) + '/sms/send.json';
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        receptor: config.recipients.join(','),
        message,
        ...(config.sender ? { sender: config.sender } : {}),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    // Never log the URL (contains the API key), response body or recipient list.
    const data = await response.json();
    const entries = data && typeof data === 'object' ? data.entries : undefined;
    return (
      response.ok &&
      data?.return?.status === 200 &&
      Array.isArray(entries) &&
      entries.length === config.recipients.length &&
      entries.every(
        (item) =>
          item &&
          (typeof item.messageid === 'number' || typeof item.messageid === 'string') &&
          ![6, 11, 13, 14, 100].includes(item.status),
      )
    );
  } catch {
    return false;
  }
}
