import { readFile, writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';
const base = new URL('../', import.meta.url);
const document = JSON.parse(await readFile(new URL('openapi.json', base), 'utf8'));
if (
  document.openapi !== '3.1.2' ||
  document.jsonSchemaDialect !== 'https://json-schema.org/draft/2020-12/schema'
)
  throw new Error('Unexpected contract dialect');
function checkReferences(value) {
  if (!value || typeof value !== 'object') return;
  if ('$ref' in value) {
    if (typeof value.$ref !== 'string' || !value.$ref.startsWith('#/'))
      throw new Error('Foundation contracts must be a local, self-contained bundle');
    let target = document;
    for (const part of value.$ref.slice(2).split('/'))
      target = target?.[part.replaceAll('~1', '/').replaceAll('~0', '~')];
    if (target === undefined) throw new Error('Unresolved contract reference');
  }
  Object.values(value).forEach(checkReferences);
}
checkReferences(document);
const types = astToString(await openapiTS(new URL('openapi.json', base)));
const metadata = { ...document };
delete metadata.paths;
delete metadata.components;
const componentMetadata = { ...document.components };
delete componentMetadata.schemas;
const schema =
  '// Generated from openapi.json; do not edit.\n' +
  'const paths = ' +
  JSON.stringify(document.paths, null, 2) +
  ' as const;\n' +
  'const schemas = ' +
  JSON.stringify(document.components.schemas, null, 2) +
  ' as const;\n' +
  'const metadata = ' +
  JSON.stringify(metadata, null, 2) +
  ' as const;\n' +
  'const componentMetadata = ' +
  JSON.stringify(componentMetadata, null, 2) +
  ' as const;\n' +
  'export const document: typeof metadata & { paths: typeof paths; components: typeof componentMetadata & { schemas: typeof schemas } } = { ...metadata, paths, components: { ...componentMetadata, schemas } };\n';
const routes = Object.fromEntries(
  Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods)
      .filter(([, op]) => op.operationId)
      .map(([method, op]) => [op.operationId, { method: method.toUpperCase(), path }]),
  ),
);
for (const [name, value] of [
  ['src/generated.ts', types],
  ['src/schema.generated.ts', schema],
  [
    '../api-client/src/routes.generated.ts',
    '// Generated from api-contracts/openapi.json; do not edit.\nexport const operationRoutes = ' +
      JSON.stringify(routes, null, 2) +
      ' as const;\n',
  ],
]) {
  const target = new URL(name, base);
  if (process.argv.includes('--check')) {
    if ((await readFile(target, 'utf8')) !== value)
      throw new Error('Contract generation drift: ' + name);
  } else await writeFile(target, value);
}
console.log(
  process.argv.includes('--check')
    ? 'Contract generation matches source'
    : 'Generated technical contract bundle/types',
);
