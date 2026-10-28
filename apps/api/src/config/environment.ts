import { isIP } from 'node:net';
export type Environment = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export interface DatabaseConfig {
  url: string;
  tls: 'disable' | 'verify-full';
  ca?: string;
  poolMax: number;
}
export interface BackendConfig {
  environment: Environment;
  host: string;
  port: number;
  workerPort: number;
  release: string;
  logLevel: LogLevel;
  database: DatabaseConfig;
  storage: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKey: string;
    secretKey: string;
  };
  telemetry: { enabled: boolean; endpoint?: string };
  customerOtp: {
    mode: 'development' | 'webhook' | 'kavenegar';
    endpoint?: string;
    token?: string;
  };
  sms:
    | { provider: 'disabled' }
    | {
        provider: 'kavenegar';
        apiKey: string;
        otpTemplate: string;
        sender?: string;
        timeoutMs: number;
      };
  niksms:
    | { enabled: false; timeoutMs: number }
    | {
        enabled: true;
        username: string;
        password: string;
        timeoutMs: number;
        testMobile: string | null;
      };
  smsOutbound: {
    enabled: boolean;
    testRecipient: string | null;
    dailyCap: number;
    maxAttempts: number;
  };
  checkout: { taxBps: number };
  zibal: { enabled: boolean; merchant?: string; timeoutMs: number };
  digipay: {
    enabled: boolean;
    deliveryEnabled: boolean;
    mode: 'uat' | 'live';
    timeoutMs: number;
    username?: string;
    password?: string;
    clientId?: string;
    clientSecret?: string;
    sellerId?: string;
    supplierId?: string;
    categoryId?: string;
    productType?: 1 | 2 | 3 | 4;
    redirectHost?: string;
  };
  tapin: {
    enabled: boolean;
    baseUrl: string;
    v4BaseUrl: string;
    publicBaseUrl: string;
    authorization?: string;
    shopId?: string;
    timeoutMs: number;
  };
  corsOrigins: readonly string[];
  trustedProxies: readonly string[];
}
export type RuntimeConfigScope = 'local' | 'staging' | 'production';
export function readConfigScope(): RuntimeConfigScope | null {
  const raw = process.env['DARO_CONFIG_SCOPE'];
  if (raw === undefined) return null;
  if (raw !== 'local' && raw !== 'staging' && raw !== 'production')
    throw new ConfigurationError(['DARO_CONFIG_SCOPE']);
  return raw;
}
export function readConfigVaultKey(): Buffer | null {
  const raw = process.env['DARO_CONFIG_VAULT_KEY'];
  if (!raw) return null;
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw)) throw new Error('Invalid config vault key format');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw)
    throw new Error('Invalid config vault key length');
  return key;
}
export function originalConfigValue(name: string): string | undefined {
  if (!/^DARO_[A-Z0-9_]{1,78}$/.test(name)) return undefined;
  return process.env[name];
}
export function loadBackendWithRuntimeOverlay(override: Record<string, string>): BackendConfig {
  return loadBackendConfig({ ...process.env, ...override });
}
export class ConfigurationError extends Error {
  constructor(readonly keys: readonly string[]) {
    super('Invalid configuration: ' + [...new Set(keys)].join(', '));
    this.name = 'ConfigurationError';
  }
}
function required(env: NodeJS.ProcessEnv, key: string, errors: string[]): string {
  const value = env[key];
  if (!value || value.trim() !== value) {
    errors.push(key);
    return '';
  }
  return value;
}
function integer(
  value: string | undefined,
  key: string,
  fallback: number,
  min: number,
  max: number,
  errors: string[],
): number {
  if (value === undefined) return fallback;
  if (!/^[0-9]+$/.test(value) || Number(value) < min || Number(value) > max) {
    errors.push(key);
    return fallback;
  }
  return Number(value);
}
function origin(value: string, key: string, errors: string[], requireTls = false): string {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      (requireTls && url.protocol !== 'https:')
    )
      throw new Error();
    return url.origin;
  } catch {
    errors.push(key);
    return '';
  }
}
export function readEnvironment(env: NodeJS.ProcessEnv): Environment {
  const value = env['DARO_ENV'];
  if (value !== 'development' && value !== 'test' && value !== 'production')
    throw new ConfigurationError(['DARO_ENV']);
  return value;
}
export function readDatabaseConfig(
  env: NodeJS.ProcessEnv = process.env,
  migration = false,
): DatabaseConfig {
  const environment = readEnvironment(env);
  const errors: string[] = [];
  const key = migration ? 'DARO_MIGRATION_DB_URL' : 'DARO_DB_URL';
  const url = required(env, key, errors);
  try {
    const parsed = new URL(url);
    if (
      !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
      !parsed.hostname ||
      !parsed.username ||
      !parsed.password ||
      parsed.pathname.length < 2 ||
      parsed.search ||
      parsed.hash
    )
      throw new Error();
  } catch {
    errors.push(key);
  }
  const tls = env['DARO_DB_TLS'];
  if (tls !== 'disable' && tls !== 'verify-full') errors.push('DARO_DB_TLS');
  if (environment === 'production' && tls !== 'verify-full') errors.push('DARO_DB_TLS');
  const ca = env['DARO_DB_CA'];
  if (ca !== undefined && !ca.includes('-----BEGIN CERTIFICATE-----')) errors.push('DARO_DB_CA');
  const poolMax = integer(env['DARO_DB_POOL_MAX'], 'DARO_DB_POOL_MAX', 5, 1, 20, errors);
  if (errors.length) throw new ConfigurationError(errors);
  return Object.freeze({ url, tls: tls as DatabaseConfig['tls'], poolMax, ...(ca ? { ca } : {}) });
}
export function assertTestDatabase(
  config: DatabaseConfig,
  environment: Environment,
  migration = false,
): void {
  const url = new URL(config.url);
  if (
    environment !== 'test' ||
    !['127.0.0.1', 'localhost', '[::1]', 'host.docker.internal', 'postgres-test'].includes(
      url.hostname,
    ) ||
    url.pathname !== '/daromarket_test' ||
    url.username !== (migration ? 'daromarket_test_migrator' : 'daromarket_test_runtime')
  )
    throw new ConfigurationError(['ISOLATED_TEST_DATABASE_REQUIRED']);
}
export function loadBackendConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  const environment = readEnvironment(env);
  const database = readDatabaseConfig(env);
  const errors: string[] = [];
  const host = env['DARO_HOST'] ?? '127.0.0.1';
  if (!isIP(host)) errors.push('DARO_HOST');
  const port = integer(env['DARO_API_PORT'], 'DARO_API_PORT', 3100, 1024, 65535, errors);
  const workerPort = integer(
    env['DARO_WORKER_PORT'],
    'DARO_WORKER_PORT',
    3101,
    1024,
    65535,
    errors,
  );
  if (port === workerPort) errors.push('DARO_WORKER_PORT');
  const release = env['DARO_RELEASE'] ?? 'local';
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(release)) errors.push('DARO_RELEASE');
  const logLevel = env['DARO_LOG_LEVEL'] ?? 'info';
  if (!['debug', 'info', 'warn', 'error'].includes(logLevel)) errors.push('DARO_LOG_LEVEL');
  const endpoint = origin(
    required(env, 'DARO_S3_ENDPOINT', errors),
    'DARO_S3_ENDPOINT',
    errors,
    environment === 'production',
  );
  const region = required(env, 'DARO_S3_REGION', errors);
  if (!/^[a-z0-9-]{1,64}$/.test(region)) errors.push('DARO_S3_REGION');
  const bucket = required(env, 'DARO_S3_BUCKET', errors);
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) errors.push('DARO_S3_BUCKET');
  const accessKey = required(env, 'DARO_S3_ACCESS_KEY', errors);
  const secretKey = required(env, 'DARO_S3_SECRET_KEY', errors);
  const enabled = env['DARO_TELEMETRY_ENABLED'] ?? 'false';
  if (enabled !== 'true' && enabled !== 'false') errors.push('DARO_TELEMETRY_ENABLED');
  const telemetryEndpoint = env['DARO_OTLP_ENDPOINT'];
  if (enabled === 'true' && !telemetryEndpoint) errors.push('DARO_OTLP_ENDPOINT');
  const validatedEndpoint = telemetryEndpoint
    ? origin(telemetryEndpoint, 'DARO_OTLP_ENDPOINT', errors)
    : undefined;
  const otpEndpointRaw = env['DARO_CUSTOMER_OTP_WEBHOOK_URL'];
  const otpToken = env['DARO_CUSTOMER_OTP_WEBHOOK_TOKEN'];
  let otpEndpoint: string | undefined;
  if (otpEndpointRaw) {
    try {
      const url = new URL(otpEndpointRaw);
      if (url.protocol !== 'https:' || url.username || url.password || url.hash || !url.hostname)
        throw new Error();
      otpEndpoint = url.toString();
    } catch {
      errors.push('DARO_CUSTOMER_OTP_WEBHOOK_URL');
    }
  }
  if ((otpEndpointRaw && !otpToken) || (!otpEndpointRaw && otpToken))
    errors.push('DARO_CUSTOMER_OTP_WEBHOOK_URL', 'DARO_CUSTOMER_OTP_WEBHOOK_TOKEN');
  if (otpToken && (otpToken.length < 16 || otpToken.length > 512))
    errors.push('DARO_CUSTOMER_OTP_WEBHOOK_TOKEN');

  const nikSmsEnabledRaw = env['DARO_NIKSMS_CONTACT_SYNC_ENABLED'] ?? 'false';
  if (!['true', 'false'].includes(nikSmsEnabledRaw))
    errors.push('DARO_NIKSMS_CONTACT_SYNC_ENABLED');
  const nikSmsEnabled = nikSmsEnabledRaw === 'true';
  const nikSmsUsername = env['DARO_NIKSMS_USERNAME'];
  const nikSmsPassword = env['DARO_NIKSMS_PASSWORD'];
  const nikSmsTestMobile = env['DARO_NIKSMS_TEST_MOBILE'] || null;
  if (nikSmsTestMobile && !/^09[0-9]{9}$/.test(nikSmsTestMobile))
    errors.push('DARO_NIKSMS_TEST_MOBILE');
  if (nikSmsEnabled && environment !== 'production' && !nikSmsTestMobile)
    errors.push('DARO_NIKSMS_TEST_MOBILE');
  const nikSmsTimeout = integer(
    env['DARO_NIKSMS_TIMEOUT_MS'],
    'DARO_NIKSMS_TIMEOUT_MS',
    4000,
    500,
    15000,
    errors,
  );
  if (nikSmsEnabled) {
    if (!nikSmsUsername || nikSmsUsername.length > 256 || nikSmsUsername.trim() !== nikSmsUsername)
      errors.push('DARO_NIKSMS_USERNAME');
    if (!nikSmsPassword || nikSmsPassword.length > 512) errors.push('DARO_NIKSMS_PASSWORD');
  }

  const smsEnabled = env['DARO_SMS_OUTBOUND_ENABLED'] ?? 'false';
  if (!['true', 'false'].includes(smsEnabled)) errors.push('DARO_SMS_OUTBOUND_ENABLED');
  const smsTestRecipient = env['DARO_SMS_TEST_RECIPIENT'] ?? null;
  if (smsTestRecipient && !/^09[0-9]{9}$/.test(smsTestRecipient))
    errors.push('DARO_SMS_TEST_RECIPIENT');
  const smsDailyCap = integer(
    env['DARO_SMS_DAILY_CAP'],
    'DARO_SMS_DAILY_CAP',
    100,
    1,
    10000,
    errors,
  );
  const smsMaxAttempts = integer(
    env['DARO_SMS_MAX_ATTEMPTS'],
    'DARO_SMS_MAX_ATTEMPTS',
    1,
    1,
    3,
    errors,
  );
  const smsProvider = env['DARO_SMS_PROVIDER'] ?? 'disabled';
  if (!['disabled', 'kavenegar'].includes(smsProvider)) errors.push('DARO_SMS_PROVIDER');
  const kavenegarKey = env['DARO_KAVENEGAR_API_KEY'];
  const kavenegarTemplate = env['DARO_KAVENEGAR_OTP_TEMPLATE'];
  const kavenegarSender = env['DARO_KAVENEGAR_SENDER'];
  const kavenegarTimeout = integer(
    env['DARO_KAVENEGAR_TIMEOUT_MS'],
    'DARO_KAVENEGAR_TIMEOUT_MS',
    3500,
    500,
    10000,
    errors,
  );
  if (smsEnabled === 'true' && smsProvider !== 'kavenegar')
    errors.push('DARO_SMS_OUTBOUND_ENABLED');
  if (smsProvider === 'kavenegar') {
    if (!kavenegarKey || !/^[a-zA-Z0-9_-]{8,256}$/.test(kavenegarKey))
      errors.push('DARO_KAVENEGAR_API_KEY');
    if (!kavenegarTemplate || !/^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(kavenegarTemplate))
      errors.push('DARO_KAVENEGAR_OTP_TEMPLATE');
    if (kavenegarSender && !/^\+?[0-9]{5,20}$/.test(kavenegarSender))
      errors.push('DARO_KAVENEGAR_SENDER');
    if (otpEndpoint || otpToken)
      errors.push('DARO_CUSTOMER_OTP_WEBHOOK_URL', 'DARO_CUSTOMER_OTP_WEBHOOK_TOKEN');
  } else if (kavenegarKey || kavenegarTemplate || kavenegarSender) errors.push('DARO_SMS_PROVIDER');
  if (environment === 'production' && smsProvider !== 'kavenegar' && (!otpEndpoint || !otpToken))
    errors.push('DARO_CUSTOMER_OTP_WEBHOOK_URL', 'DARO_CUSTOMER_OTP_WEBHOOK_TOKEN');
  const zibalEnabledRaw = env['DARO_ZIBAL_ENABLED'] ?? 'false';
  if (!['true', 'false'].includes(zibalEnabledRaw)) errors.push('DARO_ZIBAL_ENABLED');
  const zibalEnabled = zibalEnabledRaw === 'true';
  const zibalMerchant = env['DARO_ZIBAL_MERCHANT'];
  if (zibalEnabled && (!zibalMerchant || !/^[a-zA-Z0-9_-]{3,128}$/.test(zibalMerchant)))
    errors.push('DARO_ZIBAL_MERCHANT');
  if (zibalMerchant && !/^[a-zA-Z0-9_-]{3,128}$/.test(zibalMerchant))
    errors.push('DARO_ZIBAL_MERCHANT');
  if (zibalEnabled && !/^https:\/\//.test(env['DARO_PUBLIC_ORIGIN'] ?? ''))
    errors.push('DARO_PUBLIC_ORIGIN');
  const zibalTimeoutMs = integer(
    env['DARO_ZIBAL_TIMEOUT_MS'],
    'DARO_ZIBAL_TIMEOUT_MS',
    5000,
    500,
    15000,
    errors,
  );
  const digipayDeliveryFlag = env['DARO_DIGIPAY_DELIVERY_ENABLED'] ?? 'false';
  if (!['true', 'false'].includes(digipayDeliveryFlag))
    errors.push('DARO_DIGIPAY_DELIVERY_ENABLED');
  const digipayFlag = env['DARO_DIGIPAY_ENABLED'] ?? 'false';
  if (digipayDeliveryFlag === 'true' && digipayFlag !== 'true')
    errors.push('DARO_DIGIPAY_DELIVERY_ENABLED');
  // The operator must explicitly approve using the public Order number as
  // Digipay's delivery invoice number; it is not inherently an invoice.
  if (
    digipayDeliveryFlag === 'true' &&
    env['DARO_DIGIPAY_ORDER_NUMBER_AS_INVOICE_APPROVED'] !== 'true'
  )
    errors.push('DARO_DIGIPAY_ORDER_NUMBER_AS_INVOICE_APPROVED');
  if (!['true', 'false'].includes(digipayFlag)) errors.push('DARO_DIGIPAY_ENABLED');
  const digipayMode = env['DARO_DIGIPAY_MODE'] ?? 'uat';
  if (!['uat', 'live'].includes(digipayMode)) errors.push('DARO_DIGIPAY_MODE');
  const digipayTimeout = integer(
    env['DARO_DIGIPAY_TIMEOUT_MS'],
    'DARO_DIGIPAY_TIMEOUT_MS',
    5000,
    500,
    15000,
    errors,
  );
  const digipayKeys = [
    'DARO_DIGIPAY_USERNAME',
    'DARO_DIGIPAY_PASSWORD',
    'DARO_DIGIPAY_CLIENT_ID',
    'DARO_DIGIPAY_CLIENT_SECRET',
    'DARO_DIGIPAY_SELLER_ID',
    'DARO_DIGIPAY_SUPPLIER_ID',
    'DARO_DIGIPAY_CATEGORY_ID',
  ] as const;
  if (digipayFlag === 'true') {
    for (const key of digipayKeys) if (!env[key] || env[key].length > 512) errors.push(key);
    if (!/^https:\/\//.test(env['DARO_PUBLIC_ORIGIN'] ?? '')) errors.push('DARO_PUBLIC_ORIGIN');
    if (env['DARO_DIGIPAY_BNPL_ONLY_CONFIRMED'] !== 'true')
      errors.push('DARO_DIGIPAY_BNPL_ONLY_CONFIRMED');
    if (
      digipayMode === 'live' &&
      !/^[a-z0-9.-]+\.mydigipay\.com$/.test(env['DARO_DIGIPAY_REDIRECT_HOST'] ?? '')
    )
      errors.push('DARO_DIGIPAY_REDIRECT_HOST');
    if (digipayMode === 'live' && environment !== 'production') errors.push('DARO_DIGIPAY_MODE');
    if (digipayMode === 'uat' && environment === 'production') errors.push('DARO_DIGIPAY_MODE');
  }
  const digipayProductType = env['DARO_DIGIPAY_PRODUCT_TYPE'];
  if (digipayFlag === 'true' && !['1', '2', '3', '4'].includes(digipayProductType ?? ''))
    errors.push('DARO_DIGIPAY_PRODUCT_TYPE');
  const taxRaw = env['DARO_CHECKOUT_TAX_BPS'];
  if (environment === 'production' && taxRaw === undefined) errors.push('DARO_CHECKOUT_TAX_BPS');
  const checkoutTaxBps = integer(taxRaw, 'DARO_CHECKOUT_TAX_BPS', 0, 0, 10_000, errors);

  const tapinEnabledRaw = env['DARO_TAPIN_ENABLED'] ?? 'false';
  if (tapinEnabledRaw !== 'true' && tapinEnabledRaw !== 'false') errors.push('DARO_TAPIN_ENABLED');
  const tapinEnabled = tapinEnabledRaw === 'true';
  const tapinAuthorization = env['DARO_TAPIN_AUTHORIZATION'];
  const tapinShopId = env['DARO_TAPIN_SHOP_ID'];
  if (tapinEnabled && (!tapinAuthorization || tapinAuthorization.length > 1024))
    errors.push('DARO_TAPIN_AUTHORIZATION');
  if (tapinEnabled && (!tapinShopId || !/^[a-zA-Z0-9-]{8,128}$/.test(tapinShopId)))
    errors.push('DARO_TAPIN_SHOP_ID');
  const tapinBaseUrl = origin(
    env['DARO_TAPIN_BASE_URL'] ?? 'https://api.tapin.ir/',
    'DARO_TAPIN_BASE_URL',
    errors,
    environment === 'production',
  );
  const tapinPublicBaseUrl = origin(
    env['DARO_TAPIN_PUBLIC_BASE_URL'] ?? 'https://public.api.tapin.ir/',
    'DARO_TAPIN_PUBLIC_BASE_URL',
    errors,
    environment === 'production',
  );
  const tapinTimeoutMs = integer(
    env['DARO_TAPIN_TIMEOUT_MS'],
    'DARO_TAPIN_TIMEOUT_MS',
    2500,
    500,
    8000,
    errors,
  );
  const corsOrigins = (env['DARO_CORS_ORIGINS'] ?? '')
    .split(',')
    .filter(Boolean)
    .map((v) => origin(v, 'DARO_CORS_ORIGINS', errors, environment === 'production'));
  const trustedProxies = (env['DARO_TRUST_PROXY_CIDRS'] ?? '').split(',').filter(Boolean);
  for (const value of trustedProxies) {
    const [address, bits, ...rest] = value.split('/');
    const family = address ? isIP(address) : 0;
    if (
      !family ||
      rest.length ||
      bits === undefined ||
      !/^[0-9]+$/.test(bits) ||
      Number(bits) < 1 ||
      Number(bits) > (family === 4 ? 32 : 128)
    )
      errors.push('DARO_TRUST_PROXY_CIDRS');
  }
  if (environment === 'test') assertTestDatabase(database, environment);
  if (errors.length) throw new ConfigurationError(errors);
  return Object.freeze({
    environment,
    host,
    port,
    workerPort,
    release,
    logLevel: logLevel as LogLevel,
    database,
    storage: Object.freeze({ endpoint, region, bucket, accessKey, secretKey }),
    telemetry: Object.freeze({
      enabled: enabled === 'true',
      ...(validatedEndpoint ? { endpoint: validatedEndpoint } : {}),
    }),
    customerOtp: Object.freeze(
      smsProvider === 'kavenegar'
        ? { mode: 'kavenegar' as const }
        : otpEndpoint && otpToken
          ? { mode: 'webhook' as const, endpoint: otpEndpoint, token: otpToken }
          : { mode: 'development' as const },
    ),
    sms:
      smsProvider === 'kavenegar'
        ? Object.freeze({
            provider: 'kavenegar' as const,
            apiKey: kavenegarKey!,
            otpTemplate: kavenegarTemplate!,
            ...(kavenegarSender ? { sender: kavenegarSender } : {}),
            timeoutMs: kavenegarTimeout,
          })
        : Object.freeze({ provider: 'disabled' as const }),
    niksms: nikSmsEnabled
      ? Object.freeze({
          enabled: true as const,
          username: nikSmsUsername!,
          password: nikSmsPassword!,
          timeoutMs: nikSmsTimeout,
          testMobile: nikSmsTestMobile,
        })
      : Object.freeze({ enabled: false as const, timeoutMs: nikSmsTimeout }),
    smsOutbound: Object.freeze({
      enabled: smsEnabled === 'true',
      testRecipient: smsTestRecipient,
      dailyCap: smsDailyCap,
      maxAttempts: smsMaxAttempts,
    }),
    checkout: Object.freeze({ taxBps: checkoutTaxBps }),
    digipay: Object.freeze({
      enabled: digipayFlag === 'true',
      deliveryEnabled: digipayDeliveryFlag === 'true',
      mode: digipayMode as 'uat' | 'live',
      timeoutMs: digipayTimeout,
      ...(env['DARO_DIGIPAY_REDIRECT_HOST']
        ? { redirectHost: env['DARO_DIGIPAY_REDIRECT_HOST'] }
        : {}),
      ...(env['DARO_DIGIPAY_USERNAME'] ? { username: env['DARO_DIGIPAY_USERNAME'] } : {}),
      ...(env['DARO_DIGIPAY_PASSWORD'] ? { password: env['DARO_DIGIPAY_PASSWORD'] } : {}),
      ...(env['DARO_DIGIPAY_CLIENT_ID'] ? { clientId: env['DARO_DIGIPAY_CLIENT_ID'] } : {}),
      ...(env['DARO_DIGIPAY_CLIENT_SECRET']
        ? { clientSecret: env['DARO_DIGIPAY_CLIENT_SECRET'] }
        : {}),
      ...(env['DARO_DIGIPAY_SELLER_ID'] ? { sellerId: env['DARO_DIGIPAY_SELLER_ID'] } : {}),
      ...(env['DARO_DIGIPAY_SUPPLIER_ID'] ? { supplierId: env['DARO_DIGIPAY_SUPPLIER_ID'] } : {}),
      ...(env['DARO_DIGIPAY_CATEGORY_ID'] ? { categoryId: env['DARO_DIGIPAY_CATEGORY_ID'] } : {}),
      ...(digipayProductType ? { productType: Number(digipayProductType) as 1 | 2 | 3 | 4 } : {}),
    }),
    zibal: Object.freeze({
      enabled: zibalEnabled,
      ...(zibalMerchant ? { merchant: zibalMerchant } : {}),
      timeoutMs: zibalTimeoutMs,
    }),
    tapin: Object.freeze({
      enabled: tapinEnabled,
      baseUrl: tapinBaseUrl + '/api/v2/public/',
      v4BaseUrl: tapinBaseUrl + '/api/v4/',
      publicBaseUrl: tapinPublicBaseUrl + '/api/v1/public/',
      ...(tapinAuthorization ? { authorization: tapinAuthorization } : {}),
      ...(tapinShopId ? { shopId: tapinShopId } : {}),
      timeoutMs: tapinTimeoutMs,
    }),
    corsOrigins: Object.freeze(corsOrigins),
    trustedProxies: Object.freeze(trustedProxies),
  });
}
