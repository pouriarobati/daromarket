import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../../packages/api-contracts/openapi.json', import.meta.url);
const document = JSON.parse(await readFile(path, 'utf8'));
const template = document.paths['/api/v1/admin/brands/{id}/delete']?.post;
if (!template) throw new Error('Expected brand-delete contract is missing');

for (const [resource, operation] of [
  ['product-collections', 'admin.collection.delete'],
  ['merchandising/banners', 'admin.banner.delete'],
  ['merchandising/banner-lists', 'admin.bannerList.delete'],
]) {
  const pathKey = '/api/v1/admin/' + resource + '/{id}/delete';
  const post = structuredClone(template);
  post.operationId = operation;
  post['x-capabilities'] = ['content.edit'];
  post.requestBody.content['application/json'].schema = {
    $ref: '#/components/schemas/MerchandisingCommand',
  };
  document.paths[pathKey] = { post };
}

await writeFile(path, JSON.stringify(document, null, 2) + '\n');
console.log('Permanent merchandising delete contracts patched');
