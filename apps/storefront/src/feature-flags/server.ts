import type { components } from '@daromarket/api-client';
import { serverCommerceClient } from '../commerce/server.ts';

type Evaluation = components['schemas']['FeatureFlagEvaluation'];

export async function evaluateFeatureFlags(
  keys: readonly string[],
  context: {
    surface: string;
    path: string;
    override?: Readonly<Record<string, boolean>>;
  },
): Promise<ReadonlyMap<string, Evaluation>> {
  if (!keys.length) return new Map();
  const client = await serverCommerceClient();
  const override = context.override
    ? Object.entries(context.override)
        .map(([key, value]) => key + '=' + String(value))
        .join(',')
    : undefined;
  const response = await client.call('storefront.feature-flags.evaluate', {
    query: {
      keys: [...new Set(keys)].join(','),
      surface: context.surface,
      path: context.path,
      ...(override ? { override } : {}),
    },
  });
  return new Map(response.flags.map((flag) => [flag.key, flag]));
}

export async function featureEnabled(
  key: string,
  context: {
    surface: string;
    path: string;
    override?: Readonly<Record<string, boolean>>;
  },
): Promise<boolean> {
  return (await evaluateFeatureFlags([key], context)).get(key)?.value ?? false;
}

export async function operationalKillActive(
  key:
    | 'ops.kill.storefront.recommendations'
    | 'ops.kill.storefront.search_autocomplete'
    | 'ops.kill.storefront.cart_quantity_controls',
): Promise<boolean> {
  try {
    return await featureEnabled(key, { surface: 'shell', path: '/' });
  } catch {
    return false;
  }
}
