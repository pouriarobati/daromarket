import { serverCommerceClient } from '../../../src/commerce/server';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { CommerceError } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../../src/config/server';
import { CollectionContent } from '../../../src/collection/CollectionPage';
import { CollectionClient } from '../../../src/collection/CollectionClient';
import { StorefrontShell } from '../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const load = cache(async (id: string, page = 1) => {
  if (!uuidPattern.test(id)) notFound();
  try {
    return await (
      await serverCommerceClient()
    ).request('storefront.collection', { params: { id: id.toLowerCase() }, query: { page } });
  } catch (error) {
    if (error instanceof CommerceError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
});

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id } = await props.params;
  if (loadStorefrontConfig().renderMode === 'client') {
    if (!uuidPattern.test(id)) notFound();
    return { title: 'Daromarket local CSR', robots: { index: false, follow: false } };
  }
  const response = await load(id);
  return {
    title: response.body.title + ' — دارومارکت',
    robots: { index: false, follow: true },
  };
}

export default async function Page(props: Props) {
  const query = await props.searchParams;
  const raw = query.page ?? '1';
  if (typeof raw !== 'string' || !/^[1-9][0-9]{0,4}$/.test(raw) || Number(raw) > 10000) notFound();
  const page = Number(raw);
  const { id } = await props.params;
  if (!uuidPattern.test(id)) notFound();
  if (loadStorefrontConfig().renderMode === 'client')
    return (
      <StorefrontShell currentPath={'/collection/' + id.toLowerCase() + '/'}>
        <CollectionClient id={id.toLowerCase()} page={page} />
      </StorefrontShell>
    );
  const response = await load(id, page);
  return (
    <StorefrontShell currentPath={'/collection/' + id.toLowerCase() + '/'}>
      <CollectionContent
        data={response.body}
        requestId={response.headers.get('x-request-id') ?? ''}
      />
    </StorefrontShell>
  );
}
