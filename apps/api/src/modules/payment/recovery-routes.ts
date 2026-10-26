import { sql } from 'kysely';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { getCheckoutOrderResult } from '../checkout/application.js';
import { isLocalPaymentEnabled } from './local-payment-simulator.js';
import { isApprovedDigipayRedirectUrl } from './digipay.js';

// Owner-scoped, read-only recovery. Never contacts a provider or creates an attempt.
export async function readPaymentRecovery(
  tx: TransactionContext,
  config: BackendConfig,
  security: SecurityConfig,
  cookie: string,
  checkoutId: string,
) {
  const order = await getCheckoutOrderResult(
    tx,
    security.key,
    cookie,
    security.publicOrigin,
    checkoutId,
  );
  const attempt = (
    await sql<{
      id: string;
      provider_code: string;
      provider_reference: string | null;
      provider_redirect_url: string | null;
      state: string;
    }>`
        select pa.id,pa.provider_code,pa.provider_reference,pa.provider_redirect_url,pa.state
        from payment_attempt pa join payment p on p.id=pa.payment_id
        where p.order_id=${order.id} order by pa.attempt_no desc limit 1
      `.execute(tx)
  ).rows[0];
  let redirectUrl: string | null = null;
  const payable =
    order.status !== 'cancelled' && ['unpaid', 'failed'].includes(order.paymentStatus);
  if (payable && attempt?.state === 'redirect_pending') {
    if (
      config.zibal.enabled &&
      attempt.provider_code === 'zibal' &&
      /^[1-9][0-9]{0,15}$/.test(attempt.provider_reference ?? '')
    )
      redirectUrl = 'https://gateway.zibal.ir/start/' + attempt.provider_reference;
    if (isLocalPaymentEnabled(config, security) && attempt.provider_code === 'local-simulator')
      redirectUrl = '/local-payment/' + checkoutId + '?attempt=' + attempt.id;
    if (config.digipay.enabled && attempt.provider_code === 'digipay-upg') {
      const expectedHost =
        config.digipay.mode === 'uat'
          ? 'uatweb.mydigipay.info'
          : (config.digipay.redirectHost ?? '');
      if (isApprovedDigipayRedirectUrl(attempt.provider_redirect_url, expectedHost))
        redirectUrl = attempt.provider_redirect_url;
    }
  }
  return {
    paymentStatus: order.paymentStatus,
    orderStatus: order.status,
    attemptState: attempt?.state ?? null,
    provider: attempt?.provider_code ?? null,
    redirectUrl,
  };
}
