import type { BackendConfig } from '../../config/environment.js';
import { DomainError } from '../../foundation/domain-error.js';
import { sendKavenegarOtp } from '../notification/kavenegar.js';

export async function deliverCustomerOtp(
  config: BackendConfig['customerOtp'],
  sms: BackendConfig['sms'],
  mobile: string,
  code: string,
  approvedTemplate?: string | null,
): Promise<void> {
  if (config.mode === 'development') return;
  try {
    if (config.mode === 'kavenegar') {
      await sendKavenegarOtp(
        sms.provider === 'kavenegar' && approvedTemplate
          ? { ...sms, otpTemplate: approvedTemplate }
          : sms,
        mobile,
        code,
      );
      return;
    }
    if (!config.endpoint || !config.token) throw new Error('Webhook not configured');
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
    // The customer never sees provider details. Commerce invalidates the OTP
    // challenge on failure so an undelivered code cannot be used.
    throw new DomainError('ServiceUnavailable', { dependency: 'customer-otp' });
  }
}
