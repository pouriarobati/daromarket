import type { BackendConfig } from '../../config/environment.js';
import { DomainError } from '../../foundation/domain-error.js';

export async function deliverCustomerOtp(
  config: BackendConfig['customerOtp'],
  mobile: string,
  code: string,
): Promise<void> {
  if (config.mode === 'development') return;
  if (!config.endpoint || !config.token) throw new DomainError('ServiceUnavailable');

  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + config.token,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ mobile, code, purpose: 'customer_login' }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error('OTP delivery failed');
  } catch {
    throw new DomainError('ServiceUnavailable', { dependency: 'customer-otp' });
  }
}
