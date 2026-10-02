import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../../packages/api-contracts/openapi.json', import.meta.url);
let source = await readFile(path, 'utf8');
const doc = JSON.parse(source);
if (doc.paths['/api/v1/admin/staff']) {
  console.log('Admin access-control contracts already present');
  process.exit(0);
}
const existingSchemaKeys = new Set(Object.keys(doc.components.schemas));
const existingPathKeys = new Set(Object.keys(doc.paths));
const schemas = doc.components.schemas;
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const clone = (value) => structuredClone(value);
const uuid = { type: 'string', format: 'uuid' };
const version = { type: 'string', pattern: '^[1-9][0-9]*$' };
const dateTime = { type: 'string', format: 'date-time' };
const capability = { type: 'string', minLength: 1, maxLength: 64 };
const reason = { type: 'string', minLength: 1, maxLength: 1000 };
const pageInfo = {
  type: 'object',
  additionalProperties: false,
  properties: {
    nextCursor: { anyOf: [{ type: 'string', minLength: 1, maxLength: 2000 }, { type: 'null' }] },
    hasNextPage: { type: 'boolean' },
  },
  required: ['nextCursor', 'hasNextPage'],
};
const roleRef = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    code: { type: 'string', minLength: 1, maxLength: 64 },
    name: { type: 'string', minLength: 1, maxLength: 200 },
  },
  required: ['id', 'code', 'name'],
};

schemas.StaffRoleRef = roleRef;
schemas.StaffAccessView = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    principalId: uuid,
    version,
    displayName: { type: 'string', minLength: 1, maxLength: 200 },
    status: { type: 'string', enum: ['active', 'disabled'] },
    roles: { type: 'array', items: ref('StaffRoleRef'), maxItems: 100 },
    capabilities: { type: 'array', items: capability, maxItems: 42, uniqueItems: true },
    updatedAt: dateTime,
  },
  required: [
    'id',
    'principalId',
    'version',
    'displayName',
    'status',
    'roles',
    'capabilities',
    'updatedAt',
  ],
};
schemas.StaffAccessViewPage = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: { type: 'array', items: ref('StaffAccessView'), maxItems: 100 },
    pageInfo,
  },
  required: ['items', 'pageInfo'],
};
schemas.StaffAccessPatch = {
  type: 'object',
  additionalProperties: false,
  properties: {
    displayName: { type: 'string', minLength: 1, maxLength: 200 },
    reason,
  },
  required: ['displayName', 'reason'],
};
schemas.StaffRoleAssignment = {
  type: 'object',
  additionalProperties: false,
  properties: {
    roleIds: { type: 'array', items: uuid, maxItems: 100, uniqueItems: true },
    reason,
  },
  required: ['roleIds', 'reason'],
};
schemas.AdminRoleView = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    version,
    code: { type: 'string', pattern: '^[a-z][a-z0-9_-]{2,63}$' },
    name: { type: 'string', minLength: 1, maxLength: 200 },
    status: { type: 'string', enum: ['active', 'retired'] },
    capabilities: { type: 'array', items: capability, maxItems: 42, uniqueItems: true },
    assignedStaffCount: { type: 'integer', minimum: 0 },
    updatedAt: dateTime,
  },
  required: [
    'id',
    'version',
    'code',
    'name',
    'status',
    'capabilities',
    'assignedStaffCount',
    'updatedAt',
  ],
};
schemas.AdminRoleViewPage = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: { type: 'array', items: ref('AdminRoleView'), maxItems: 100 },
    pageInfo,
  },
  required: ['items', 'pageInfo'],
};
schemas.AdminRoleCreate = {
  type: 'object',
  additionalProperties: false,
  properties: {
    code: { type: 'string', pattern: '^[a-z][a-z0-9_-]{2,63}$' },
    name: { type: 'string', minLength: 1, maxLength: 200 },
    capabilities: { type: 'array', items: capability, maxItems: 42, uniqueItems: true },
    reason,
  },
  required: ['code', 'name', 'capabilities', 'reason'],
};
schemas.AdminRoleWrite = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 200 },
    capabilities: { type: 'array', items: capability, maxItems: 42, uniqueItems: true },
    reason,
  },
  required: ['name', 'capabilities', 'reason'],
};
schemas.PermissionCatalogItem = {
  type: 'object',
  additionalProperties: false,
  properties: {
    code: capability,
    description: { type: 'string', minLength: 1, maxLength: 500 },
    sensitivity: { type: 'string', minLength: 1, maxLength: 64 },
  },
  required: ['code', 'description', 'sensitivity'],
};
schemas.PermissionCatalogView = {
  type: 'object',
  additionalProperties: false,
  properties: { items: { type: 'array', items: ref('PermissionCatalogItem'), maxItems: 100 } },
  required: ['items'],
};

function replaceSuccess(op, status, schemaName) {
  const responses = clone(op.responses);
  for (const code of Object.keys(responses)) if (code.startsWith('2')) delete responses[code];
  responses[String(status)] = {
    description: 'Success',
    content: { 'application/json': { schema: ref(schemaName) } },
  };
  op.responses = responses;
  return op;
}
function replaceBody(op, schemaName) {
  op.requestBody = {
    required: true,
    content: { 'application/json': { schema: ref(schemaName) } },
  };
  return op;
}
function removePathParam(op) {
  op.parameters = (op.parameters ?? []).filter((p) => p.in !== 'path');
  return op;
}

const brandList = doc.paths['/api/v1/admin/brands'];
const brandItem = doc.paths['/api/v1/admin/brands/{id}'];
const categoryActivate = doc.paths['/api/v1/admin/categories/{id}/activate'].post;

const staffGet = replaceSuccess(removePathParam(clone(brandItem.get)), 200, 'StaffAccessViewPage');
staffGet.operationId = 'admin.staff.list';
staffGet['x-capabilities'] = ['staff.read'];
staffGet.parameters = [
  {
    in: 'query',
    name: 'cursor',
    required: false,
    schema: { type: 'string', minLength: 1, maxLength: 2000 },
  },
  {
    in: 'query',
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100 },
  },
  {
    in: 'query',
    name: 'q',
    required: false,
    schema: { type: 'string', minLength: 0, maxLength: 200 },
  },
  {
    in: 'query',
    name: 'status',
    required: false,
    schema: { type: 'string', enum: ['active', 'disabled'] },
  },
];
doc.paths['/api/v1/admin/staff'] = { get: staffGet };

const staffItemGet = replaceSuccess(clone(brandItem.get), 200, 'StaffAccessView');
staffItemGet.operationId = 'admin.staff.get';
staffItemGet['x-capabilities'] = ['staff.read'];
const staffPatch = replaceSuccess(
  replaceBody(clone(brandItem.patch), 'StaffAccessPatch'),
  200,
  'StaffAccessView',
);
staffPatch.operationId = 'admin.staff.update';
staffPatch['x-capabilities'] = ['staff.manage'];
doc.paths['/api/v1/admin/staff/{id}'] = { get: staffItemGet, patch: staffPatch };

const staffRoles = replaceSuccess(
  replaceBody(clone(brandItem.patch), 'StaffRoleAssignment'),
  200,
  'StaffAccessView',
);
staffRoles.operationId = 'admin.staff.roles';
staffRoles['x-capabilities'] = ['staff.roles.assign'];
doc.paths['/api/v1/admin/staff/{id}/roles'] = { put: staffRoles };

const disable = replaceSuccess(
  replaceBody(clone(categoryActivate), 'Reason'),
  200,
  'StaffAccessView',
);
disable.operationId = 'admin.staff.disable';
disable['x-capabilities'] = ['staff.manage'];
doc.paths['/api/v1/admin/staff/{id}/disable'] = { post: disable };

const roleListGet = replaceSuccess(removePathParam(clone(brandItem.get)), 200, 'AdminRoleViewPage');
roleListGet.operationId = 'admin.role.list';
roleListGet['x-capabilities'] = ['role.read'];
roleListGet.parameters = [
  {
    in: 'query',
    name: 'cursor',
    required: false,
    schema: { type: 'string', minLength: 1, maxLength: 2000 },
  },
  {
    in: 'query',
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100 },
  },
];
const roleCreate = replaceSuccess(
  replaceBody(clone(brandList.post), 'AdminRoleCreate'),
  201,
  'AdminRoleView',
);
roleCreate.operationId = 'admin.role.create';
roleCreate['x-capabilities'] = ['role.manage'];
doc.paths['/api/v1/admin/roles'] = { get: roleListGet, post: roleCreate };

const roleGet = replaceSuccess(clone(brandItem.get), 200, 'AdminRoleView');
roleGet.operationId = 'admin.role.get';
roleGet['x-capabilities'] = ['role.read'];
const rolePut = replaceSuccess(
  replaceBody(clone(brandItem.patch), 'AdminRoleWrite'),
  200,
  'AdminRoleView',
);
rolePut.operationId = 'admin.role.update';
rolePut['x-capabilities'] = ['role.manage'];
doc.paths['/api/v1/admin/roles/{id}'] = { get: roleGet, put: rolePut };

const retire = replaceSuccess(replaceBody(clone(categoryActivate), 'Reason'), 200, 'AdminRoleView');
retire.operationId = 'admin.role.retire';
retire['x-capabilities'] = ['role.manage'];
doc.paths['/api/v1/admin/roles/{id}/retire'] = { post: retire };

const permissionGet = replaceSuccess(
  removePathParam(clone(brandItem.get)),
  200,
  'PermissionCatalogView',
);
permissionGet.operationId = 'admin.permission.list';
permissionGet['x-capabilities'] = ['role.read'];
permissionGet.parameters = [];
doc.paths['/api/v1/admin/permissions'] = { get: permissionGet };

const schemaEntries = Object.fromEntries(
  Object.entries(doc.components.schemas).filter(([key]) => !existingSchemaKeys.has(key)),
);
const pathEntries = Object.fromEntries(
  Object.entries(doc.paths).filter(([key]) => !existingPathKeys.has(key)),
);
function members(value, extraIndent) {
  return JSON.stringify(value, null, 2)
    .split('\n')
    .slice(1, -1)
    .map((line) => ' '.repeat(extraIndent) + line)
    .join('\n');
}
const pathsMarker = '\n  },\n  "components": {';
const pathsAt = source.indexOf(pathsMarker);
if (pathsAt < 0) throw new Error('paths boundary not found');
source = source.slice(0, pathsAt) + ',\n' + members(pathEntries, 2) + source.slice(pathsAt);
const schemasMarker = '\n    },\n    "securitySchemes": {';
const schemasAt = source.indexOf(schemasMarker);
if (schemasAt < 0) throw new Error('schemas boundary not found');
source = source.slice(0, schemasAt) + ',\n' + members(schemaEntries, 4) + source.slice(schemasAt);
JSON.parse(source);
await writeFile(path, source);
console.log('Admin access-control contracts patched surgically');
