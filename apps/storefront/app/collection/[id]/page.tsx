import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { CommerceError, createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../../src/config/server';
import { CollectionContent } from '../../../src/collection/CollectionPage';
import { StorefrontShell } from '../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ id: string }>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const load = cache(async (id: string) => {
  if (!uuidPattern.test(id)) notFound();
  try {
    return await createCommerceClient(loadStorefrontConfig().apiOrigin).request(
      'storefront.collection',
      { params: { id: id.toLowerCase() } },
    );
  } catch (error) {
    if (error instanceof CommerceError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
});

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id } = await props.params;
  const response = await load(id);
  return {
    title: response.body.title + ' — دارومارکت',
    robots: { index: false, follow: true },
  };
}

export default async function Page(props: Props) {
  const { id } = await props.params;
  const response = await load(id);
  return (
    <StorefrontShell currentPath={'/collection/' + id.toLowerCase() + '/'}>
      <CollectionContent
        data={response.body}
        requestId={response.headers.get('x-request-id') ?? ''}
      />
    </StorefrontShell>
  );
}
