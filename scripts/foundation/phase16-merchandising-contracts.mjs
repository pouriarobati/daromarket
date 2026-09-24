import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../../packages/api-contracts/openapi.json', import.meta.url);
const doc = JSON.parse(await readFile(path, 'utf8'));
const schemas = doc.components.schemas;
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const uuid = { type: 'string', format: 'uuid' };
const version = { type: 'string', pattern: '^[1-9][0-9]*$' };
const smallText = (max=200) => ({ type: 'string', minLength: 1, maxLength: max });
const optionalText = (max=200) => nullable({ type: 'string', minLength: 1, maxLength: max });
const idArray = (max=100) => ({ type: 'array', items: uuid, maxItems: max, uniqueItems: true });
const clone = (value) => structuredClone(value);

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

schemas.ProductCollectionCreate = {
  type: 'object',
  additionalProperties: false,
  properties: {
    adminName: smallText(200),
    displayName: optionalText(200),
    sortMode: { type: 'string', enum: ['manual','newest','price_asc','price_desc','discount_desc','name_asc'] },
    minDiscountPercent: nullable({ type: 'integer', minimum: 0, maximum: 100 }),
    maxDiscountPercent: nullable({ type: 'integer', minimum: 0, maximum: 100 }),
    includeDescendantCategories: { type: 'boolean' },
  },
  required: ['adminName'],
};
schemas.ProductCollectionPatch = {
  ...clone(schemas.ProductCollectionCreate),
  required: [],
  minProperties: 1,
};
schemas.ProductCollectionSelection = {
  type: 'object',
  additionalProperties: false,
  properties: {
    productIds: idArray(500),
    brandIds: idArray(100),
    categoryIds: idArray(100),
  },
  required: ['productIds','brandIds','categoryIds'],
};
schemas.ProductCollectionAdmin = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    version,
    adminName: smallText(200),
    displayName: optionalText(200),
    status: { type: 'string', enum: ['draft','active','archived'] },
    sortMode: { type: 'string', enum: ['manual','newest','price_asc','price_desc','discount_desc','name_asc'] },
    minDiscountPercent: nullable({ type: 'integer', minimum: 0, maximum: 100 }),
    maxDiscountPercent: nullable({ type: 'integer', minimum: 0, maximum: 100 }),
    includeDescendantCategories: { type: 'boolean' },
    productIds: idArray(500),
    brandIds: idArray(100),
    categoryIds: idArray(100),
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
  required: ['id','version','adminName','displayName','status','sortMode','minDiscountPercent','maxDiscountPercent','includeDescendantCategories','productIds','brandIds','categoryIds','createdAt','updatedAt'],
};
const pageInfo = {
  type: 'object',
  additionalProperties: false,
  properties: {
    nextCursor: nullable({ type: 'string', minLength: 0, maxLength: 2000 }),
    hasNextPage: { type: 'boolean' },
  },
  required: ['nextCursor','hasNextPage'],
};
schemas.ProductCollectionAdminPage = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: { type: 'array', items: ref('ProductCollectionAdmin'), maxItems: 100 },
    pageInfo,
  },
  required: ['items','pageInfo'],
};
schemas.MerchandisingBannerCreate = {
  type: 'object',
  additionalProperties: false,
  properties: {
    adminName: smallText(200),
    title: optionalText(300),
    mediaAssetId: nullable(uuid),
    altText: { type: 'string', minLength: 0, maxLength: 500 },
    targetPath: nullable({ type: 'string', pattern: '^/', minLength: 1, maxLength: 2000 }),
  },
  required: ['adminName'],
};
schemas.MerchandisingBannerPatch = {
  ...clone(schemas.MerchandisingBannerCreate),
  required: [],
  minProperties: 1,
};
schemas.MerchandisingBannerAdmin = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    version,
    adminName: smallText(200),
    title: optionalText(300),
    mediaAssetId: nullable(uuid),
    altText: { type: 'string', minLength: 0, maxLength: 500 },
    targetPath: nullable({ type: 'string', pattern: '^/', minLength: 1, maxLength: 2000 }),
    status: { type: 'string', enum: ['draft','active','archived'] },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
  required: ['id','version','adminName','title','mediaAssetId','altText','targetPath','status','createdAt','updatedAt'],
};
schemas.MerchandisingBannerListItem = {
  ...clone(schemas.MerchandisingBannerAdmin),
  properties:{...clone(schemas.MerchandisingBannerAdmin.properties),media:nullable(ref('MediaView'))},
  required:[...schemas.MerchandisingBannerAdmin.required,'media'],
};
schemas.MerchandisingBannerAdminPage = {
  type:'object', additionalProperties:false,
  properties:{items:{type:'array',items:ref('MerchandisingBannerListItem'),maxItems:100},pageInfo},
  required:['items','pageInfo'],
};
schemas.MerchandisingLandingCreate = {
  type: 'object',
  additionalProperties: false,
  properties: {
    adminName: smallText(200),
    title: smallText(300),
    subtitle: optionalText(500),
    mediaAssetId: nullable(uuid),
    targetPath: { type: 'string', pattern: '^/', minLength: 1, maxLength: 2000 },
  },
  required: ['adminName','title','targetPath'],
};
schemas.MerchandisingLandingPatch = {
  ...clone(schemas.MerchandisingLandingCreate),
  required: [],
  minProperties: 1,
};
schemas.MerchandisingLandingAdmin = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: uuid,
    version,
    adminName: smallText(200),
    title: smallText(300),
    subtitle: optionalText(500),
    mediaAssetId: nullable(uuid),
    targetPath: { type: 'string', pattern: '^/', minLength: 1, maxLength: 2000 },
    status: { type: 'string', enum: ['draft','active','archived'] },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
  required: ['id','version','adminName','title','subtitle','mediaAssetId','targetPath','status','createdAt','updatedAt'],
};
schemas.MerchandisingLandingListItem = {
  ...clone(schemas.MerchandisingLandingAdmin),
  properties:{...clone(schemas.MerchandisingLandingAdmin.properties),media:nullable(ref('MediaView'))},
  required:[...schemas.MerchandisingLandingAdmin.required,'media'],
};
schemas.MerchandisingLandingAdminPage = {
  type:'object', additionalProperties:false,
  properties:{items:{type:'array',items:ref('MerchandisingLandingListItem'),maxItems:100},pageInfo},
  required:['items','pageInfo'],
};
schemas.HomeSectionWrite = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sectionType: { type:'string', enum:['mega_banner','banner','banner_list','product_collection','landing_row','category_row','brand_row'] },
    title: optionalText(300),
    enabled: { type:'boolean' },
    maxItems: nullable({ type:'integer', minimum:1, maximum:100 }),
    productCollectionId: nullable(uuid),
    bannerIds: idArray(30),
    landingIds: idArray(30),
    brandIds: idArray(100),
    categoryIds: idArray(100),
  },
  required:['sectionType','title','enabled','maxItems','productCollectionId','bannerIds','landingIds','brandIds','categoryIds'],
};
schemas.HomeSectionAdmin = {
  type:'object', additionalProperties:false,
  properties:{ id:uuid, position:{type:'integer',minimum:0}, ...clone(schemas.HomeSectionWrite.properties) },
  required:['id','position',...schemas.HomeSectionWrite.required],
};
schemas.HomeTemplateDraftWrite = {
  type:'object', additionalProperties:false,
  properties:{
    sections:{type:'array',items:ref('HomeSectionWrite'),maxItems:30},
    reason:{type:'string',minLength:1,maxLength:1000},
  },
  required:['sections','reason'],
};
schemas.HomeTemplateAdmin = {
  type:'object', additionalProperties:false,
  properties:{
    id:uuid,
    version,
    code:{type:'string',pattern:'^[a-z][a-z0-9_-]{0,63}$'},
    draftRevisionNumber:version,
    publishedRevisionNumber:nullable(version),
    sections:{type:'array',items:ref('HomeSectionAdmin'),maxItems:30},
  },
  required:['id','version','code','draftRevisionNumber','publishedRevisionNumber','sections'],
};

schemas.HomeBannerView = {
  type:'object', additionalProperties:false,
  properties:{
    id:uuid,
    title:optionalText(300),
    targetPath:nullable({type:'string',pattern:'^/',minLength:1,maxLength:2000}),
    media:ref('MediaView'),
  },
  required:['id','title','targetPath','media'],
};
schemas.HomeLandingView = {
  type:'object', additionalProperties:false,
  properties:{
    id:uuid,
    title:smallText(300),
    subtitle:optionalText(500),
    targetPath:{type:'string',pattern:'^/',minLength:1,maxLength:2000},
    media:nullable(ref('MediaView')),
  },
  required:['id','title','subtitle','targetPath','media'],
};
schemas.HomeBrandView = {
  type:'object', additionalProperties:false,
  properties:{
    id:uuid,
    name:{type:'string',minLength:0,maxLength:300},
    path:{type:'string',minLength:0,maxLength:2048},
  },
  required:['id','name','path'],
};
schemas.HomeCategoryView = {
  type:'object', additionalProperties:false,
  properties:{
    id:uuid,
    name:{type:'string',minLength:0,maxLength:300},
    path:{type:'string',minLength:0,maxLength:2048},
    parentId:nullable(uuid),
  },
  required:['id','name','path','parentId'],
};
schemas.HomeSectionView = {
  type:'object', additionalProperties:false,
  properties:{
    sectionType:{type:'string',enum:['mega_banner','banner','banner_list','product_collection','landing_row','category_row','brand_row']},
    title:optionalText(300),
    products:{type:'array',items:ref('ProductCard'),maxItems:100},
    banners:{type:'array',items:ref('HomeBannerView'),maxItems:30},
    landings:{type:'array',items:ref('HomeLandingView'),maxItems:30},
    brands:{type:'array',items:ref('HomeBrandView'),maxItems:100},
    categories:{type:'array',items:ref('HomeCategoryView'),maxItems:100},
  },
  required:['sectionType','title','products','banners','landings','brands','categories'],
};
schemas.HomePageView = {
  type:'object', additionalProperties:false,
  properties:{
    sections:{type:'array',items:ref('HomeSectionView'),maxItems:30},
    evaluatedAt:{type:'string',format:'date-time'},
  },
  required:['sections','evaluatedAt'],
};

schemas.MerchandisingCommand = {
  type:'object', additionalProperties:false,
  properties:{reason:{type:'string',minLength:1,maxLength:1000}},
  required:['reason'],
};
schemas.BrandDeleteView = {
  type:'object', additionalProperties:false,
  properties:{deleted:{const:true}},
  required:['deleted'],
};

const brandList = doc.paths['/api/v1/admin/brands'];
const brandItem = doc.paths['/api/v1/admin/brands/{id}'];
const categoryActivate = doc.paths['/api/v1/admin/categories/{id}/activate'].post;

function listCreatePath(prefix, listId, createId, pageSchema, createSchema, viewSchema, readCap='content.read', editCap='content.edit') {
  const get = replaceSuccess(clone(brandList.get), 200, pageSchema);
  get.operationId=listId; get['x-capabilities']=[readCap];
  const post = replaceSuccess(replaceBody(clone(brandList.post), createSchema), 201, viewSchema);
  post.operationId=createId; post['x-capabilities']=[editCap];
  return {get,post};
}
function itemPath(getId, updateId, viewSchema, patchSchema, readCap='content.read', editCap='content.edit') {
  const get=replaceSuccess(clone(brandItem.get),200,viewSchema);
  get.operationId=getId; get['x-capabilities']=[readCap];
  const patch=replaceSuccess(replaceBody(clone(brandItem.patch),patchSchema),200,viewSchema);
  patch.operationId=updateId; patch['x-capabilities']=[editCap];
  return {get,patch};
}
function commandOp(operationId, viewSchema, capability='content.publish') {
  const op=replaceSuccess(replaceBody(clone(categoryActivate),'MerchandisingCommand'),200,viewSchema);
  op.operationId=operationId; op['x-capabilities']=[capability];
  return op;
}

doc.paths['/api/v1/admin/product-collections'] = listCreatePath(
  'product-collections','admin.collection.list','admin.collection.create','ProductCollectionAdminPage','ProductCollectionCreate','ProductCollectionAdmin'
);
doc.paths['/api/v1/admin/product-collections/{id}'] = itemPath(
  'admin.collection.get','admin.collection.update','ProductCollectionAdmin','ProductCollectionPatch'
);
{
  const op=replaceSuccess(replaceBody(clone(brandItem.patch),'ProductCollectionSelection'),200,'ProductCollectionAdmin');
  op.operationId='admin.collection.selection';
  op['x-capabilities']=['content.edit'];
  doc.paths['/api/v1/admin/product-collections/{id}/selection']={put:op};
}
doc.paths['/api/v1/admin/product-collections/{id}/activate']={post:commandOp('admin.collection.activate','ProductCollectionAdmin')};
doc.paths['/api/v1/admin/product-collections/{id}/archive']={post:commandOp('admin.collection.archive','ProductCollectionAdmin','content.edit')};

doc.paths['/api/v1/admin/merchandising/banners'] = listCreatePath(
  'banners','admin.banner.list','admin.banner.create','MerchandisingBannerAdminPage','MerchandisingBannerCreate','MerchandisingBannerAdmin'
);
doc.paths['/api/v1/admin/merchandising/banners/{id}'] = itemPath(
  'admin.banner.get','admin.banner.update','MerchandisingBannerAdmin','MerchandisingBannerPatch'
);
doc.paths['/api/v1/admin/merchandising/banners/{id}/activate']={post:commandOp('admin.banner.activate','MerchandisingBannerAdmin')};
doc.paths['/api/v1/admin/merchandising/banners/{id}/archive']={post:commandOp('admin.banner.archive','MerchandisingBannerAdmin','content.edit')};

doc.paths['/api/v1/admin/merchandising/landings'] = listCreatePath(
  'landings','admin.landing.list','admin.landing.create','MerchandisingLandingAdminPage','MerchandisingLandingCreate','MerchandisingLandingAdmin'
);
doc.paths['/api/v1/admin/merchandising/landings/{id}'] = itemPath(
  'admin.landing.get','admin.landing.update','MerchandisingLandingAdmin','MerchandisingLandingPatch'
);
doc.paths['/api/v1/admin/merchandising/landings/{id}/activate']={post:commandOp('admin.landing.activate','MerchandisingLandingAdmin')};
doc.paths['/api/v1/admin/merchandising/landings/{id}/archive']={post:commandOp('admin.landing.archive','MerchandisingLandingAdmin','content.edit')};

{
  const get=replaceSuccess(removePathParam(clone(brandItem.get)),200,'HomeTemplateAdmin');
  get.operationId='admin.homeTemplate.get'; get['x-capabilities']=['content.read'];
  const put=replaceSuccess(replaceBody(removePathParam(clone(brandItem.patch)),'HomeTemplateDraftWrite'),200,'HomeTemplateAdmin');
  put.operationId='admin.homeTemplate.updateDraft'; put['x-capabilities']=['content.edit'];
  doc.paths['/api/v1/admin/merchandising/home-template']={get,put};
}
{
  const op=commandOp('admin.homeTemplate.publish','HomeTemplateAdmin','content.publish');
  removePathParam(op);
  doc.paths['/api/v1/admin/merchandising/home-template/publish']={post:op};
}

{
  const get=replaceSuccess(clone(doc.paths['/api/v1/storefront/navigation'].get),200,'HomePageView');
  get.operationId='storefront.home';
  doc.paths['/api/v1/storefront/home']={get};
}

doc.paths['/api/v1/admin/brands/{id}/archive']={post:commandOp('admin.brand.archive','BrandAdmin','catalog.brand.manage')};
doc.paths['/api/v1/admin/brands/{id}/delete']={post:commandOp('admin.brand.delete','BrandDeleteView','catalog.brand.manage')};

await writeFile(path, JSON.stringify(doc,null,2)+'\n');
console.log('Merchandising and Brand Admin contracts patched');
