# Request and response schema catalog

This is the normative Markdown shape catalog for the operation tables, not generated OpenAPI/code. `?` means optional field; nullable is explicitly `null`. Fields not declared here are rejected on requests and excluded from responses. `T[]` is an ordered array; IDs are UUID strings; Version is positive decimal string; Instant is UTC; enum alternatives are comma-separated. Types and field limits below compose; domain requiredness/authorization/finance/stock gates remain explicit and cannot be bypassed by an optional draft field.

## Shared types and filters

| Schema | Complete shape / validation |
| --- | --- |
| IdentityRef | `{id:ID, version:Version}` for mutable root; immutable references use ID only |
| Money | `{minor:DecimalIntegerString,currency:"IRR",unit:"rial",scale:0}`; canonical exact integer rials, <=38 digits, no float/fraction/exponent; TOMAN exists only in PriceInput/formatting, never a second currency |
| PriceInput | `{amount:ExactDecimalString,unit:irr or toman}`; nonnegative ASCII decimal, <=6 fractional places and50 characters; exact parse/convert then consumer-price-v1 boundary; see [Money vectors](../contracts/money.md) |
| PricingPolicyView | `{moneyUnitId:ID,money:{currency:"IRR",unit:"rial",scale:0},financePolicyVersion:"consumer-price-v1",acceptedInputUnits:[irr,toman],roundingMode:ROUND_HALF_UP,roundingQuantumIrr:"10",taxStatus:not_calculated}`; no tax rate/exemption or provider configuration |
| PricePeriodView | `{id:ID,validFrom:Instant,validTo:Instant or null,selling:Money,comparison:Money or null,inputSelling:PriceInput,inputComparison:PriceInput or null,roundingPolicyVersion:"consumer-price-v1"}`; immutable normalized history and exact submitted-input provenance |
| Reason | `{reason:Text1to1000}`; privileged consequential actions require meaningful reason; sensitive values prohibited |
| Command | `{operationId:ID,resourceId:ID,version:Version,state:Code}`; caller reads resource separately if necessary; create Location header identifies resource |
| Pending | `{operationId:ID,resourceId:ID,state:Code,statusUrl:RelativePath}`; 202; no secret in URL |
| CursorQuery | `{cursor?:OpaqueString,limit?:Integer1to100}`; sort/filter fingerprint binding |
| CursorPage<T> | `{items:T[],pageInfo:{nextCursor:String or null,hasNextPage:Boolean}}`; stable sort then ID |
| PublicPage<T> | `{items:T[],pageInfo:{page:Integer,pageSize:Integer,total:Integer,pageCount:Integer},evaluatedAt:Instant}` |
| AdminCatalogFilter | CursorQuery plus `{q?:Text1to200,status?:AllowedState,brandId?:ID,categoryId?:ID,sort?:updatedAtDesc or titleAsc}`; no arbitrary sort field |
| PublicCatalogFilter | `{page?:1to1000,pageSize?:1to48,categoryId?:ID,brandId?:ID,attributeValueIds?:ID[0..20],availability?:all or purchasable,sort?:relevance or newest or priceAsc or priceDesc,q?:Text0to200}`; relevance only search; unit-compatible price sort; default sort newest on browse |
| HistoryFilter | CursorQuery plus `{from?:Instant,to?:Instant,actorId?:ID}`; inclusive from/exclusive to; bounded range technical max366 days per request |
| TypedAttribute | `{definitionId:ID,ordinal:Integer0to99,textValue?:Text0to4000,numberValue?:ExactDecimalString,booleanValue?:Boolean,valueId?:ID}`; exactly one value; definition kind/scope/unit validated |
| ContentDocument | `{schemaVersion:1,blocks:Block[0..200]}`; Block `{id:ID,type:paragraph or heading or list,text?:Text0to10000,level?:Integer2to4,items?:Text0to4000[1..100],links?:{start:Integer,end:Integer,target:AllowedHttpsOrInternalUrl}[0..50]}`; type-dependent exactly valid fields; no raw HTML/scripts; bounded to1MiB; link ranges valid/overlap policy rejects ambiguity |
| SeoView | `{routeId:ID,path:RelativePath,canonicalPath:RelativePath,title:Text,description:Text,indexable:Boolean}`; resolved owner state, no arbitrary JSON-LD |
| MediaView | `{assetId:ID,manifestVersion:Version,alt:Text0to1000,derivatives:{profile:Code,url:AllowedHttpsUrl,width:PositiveInteger,height:PositiveInteger,mimeType:AllowedType}[1..20]}`; ready only |

Code = ASCII lowercase code syntax `[a-z][a-z0-9._-]{0,63}`; human title/name max300 Unicode code points, description max4000, route max2048 UTF-8 bytes. Required human text is trimmed nonblank. Content text preserves meaning; sanitization rejects unsafe structure without silently changing identity. Exact decimal strings are validated per approved unit/precision, never float-coerced. Array duplicates reject unless explicitly permitted. PATCH is an explicit partial object: at least one mutable field, absent means unchanged, null only clears nullable fields. Full replacement arrays are atomic and require the owning root version.

## Catalog authoring

| Schema | Complete shape / validation |
| --- | --- |
| ProductCreate | `{title:Text1to300,shortDescription?:Text0to4000,body?:ContentDocument,brandId?:ID,categoryIds?:ID[0..50],primaryCategoryId?:ID,attributes?:TypedAttribute[0..200],variantAxisIds?:ID[0..20]}`; initial draft and pending_review; single category defaults to primary when omitted, multiple require explicit primary; no stock/price/slug/status input |
| ProductPatch | partial ProductCreate fields except variantAxisIds; nullable brandId/primaryCategoryId/body/shortDescription; category/attribute arrays replace; primary must be membership; one category defaults to primary when omitted, multiple categories require explicit primary, empty membership requires null primary |
| VariantAxesChange | `{axisIds:ID[0..20],skuOptions:{skuId:ID,expectedVersion:Version,options:{definitionId:ID,valueId:ID}[0..20]}[0..100],reason:Text1to1000}`; complete affected SKU set/signature revalidation; larger batch requires separate scoped workflow |
| ProductAdmin | IdentityRef plus `{title,shortDescription:Text or null,body:ContentDocument or null,brandId:ID or null,categoryIds:ID[],primaryCategoryId:ID or null,attributes:TypedAttribute[],variantAxisIds:ID[],status:draft or published or unpublished or archived,saleEligibilityStatus:pending_review or approved or restricted or rejected,createdAt:Instant,updatedAt:Instant}`; SKU/media/history queried bounded, not unbounded nested entities |
| SaleEligibilityChange | `{status:pending_review or approved or restricted or rejected,reason:Text1to1000,policyReference:Text1to300}`; staff catalog.product.publish plus Product If-Match; no legal claim or frontend-only approval |
| PublishRequest | `{policyVersion:"product-publish-v1",reason:Text1to1000}`; If-Match Product; server reevaluates title/slug/category/enabled-priced SKU/ready primary media/domain validity; stock quantity not required |
| ContentPublishRequest | {revisionId:ID,policyVersion:content-publish-v1,reason:Text1to1000}; content.publish and current valid revision/route/media, optional review only |
| Readiness | `{productId:ID,version:Version,policyVersion:"product-publish-v1",evaluatedAt:Instant,ready:Boolean,blockingIssues:ReadinessIssue[],warnings:ReadinessIssue[]}`; issue `{code:Code,path:JsonPointer,owner:Code,questionId?:String,message:SafeText}`; explicit missing-field issues; non-approved sale eligibility/tax-not-calculated warnings do not independently block publication |
| SkuCreate | `{code:Text1to100,barcode?:Text1to100,options:{definitionId:ID,valueId:ID}[0..20],attributes?:TypedAttribute[0..200],weightG?:ExactDecimalString,lengthMm?:ExactDecimalString,widthMm?:ExactDecimalString,heightMm?:ExactDecimalString}`; initial disabled; global stable SKU code; optional non-unique barcode metadata |
| SkuPatch | partial SkuCreate fields; code excluded from edits; nullable measurements/barcode, no Product ID reassignment; option changes recompute signature under parent lock |
| SkuAdmin | IdentityRef plus `{productId:ID,code:Text,barcode:Text or null,options:{definitionId:ID,valueId:ID}[],attributes:TypedAttribute[],weightG:DecimalString or null,lengthMm:DecimalString or null,widthMm:DecimalString or null,heightMm:DecimalString or null,status:enabled or disabled or archived}` |
| CategoryCreate | `{name:Text1to300,parentId?:ID,description?:Text0to4000,mediaAssetId?:ID,expectedStructureVersion:Version}`; append at end under guard, draft |
| CategoryPatch | `{name?:Text1to300,description?:Text0to4000 or null,mediaAssetId?:ID or null}`; no parent/position patch |
| CategoryMove | `{parentId:ID or null,expectedStructureVersion:Version,oldSiblingIds:ID[0..500],newSiblingIds:ID[0..500],reason:Text1to1000}`; complete ordered post-move sets; current versions/active ancestry checked |
| CategoryReorder | `{parentId:ID or null,expectedStructureVersion:Version,orderedIds:ID[0..500],reason:Text1to1000}`; complete sibling set |
| CategoryAdmin | IdentityRef plus `{name:Text,parentId:ID or null,description:Text or null,position:Integer,status:draft or active or archived,mediaAssetId:ID or null,structureVersion:Version}` |
| BrandCreate / BrandPatch | Create `{name:Text1to300,description?:Text0to4000,mediaAssetId?:ID}`; Patch partial, nullable description/media; name non-null |
| BrandAdmin | IdentityRef plus `{name:Text,description:Text or null,mediaAssetId:ID or null,status:active or archived}` |
| AttributeCreate | `{code:Code,label:Text1to300,kind:text or number or boolean or select,scope:product or sku or both,unitCode?:Code,filterable:Boolean,groupId?:ID,position:Integer0to10000}` |
| AttributePatch | `{label?:Text1to300,filterable?:Boolean,groupId?:ID or null,position?:Integer0to10000}`; kind/scope/unit/code immutable after use |
| AttributeValueCreate / AttributeValuePatch | Create `{code:Code,label:Text1to300,position:Integer0to10000}`; Patch label/position only |
| AttributeAdmin | IdentityRef plus AttributeCreate fields with nullable groupId/unitCode plus `{status:active or retired}` |
| AttributeValueAdmin | IdentityRef plus `{definitionId:ID,code:Code,label:Text,position:Integer,status:active or retired}` |
| AttributeGroupWrite / AttributeGroupAdmin | Write `{code:Code,label:Text1to300,position:Integer0to10000}`; Admin IdentityRef plus Write and `{status:active or retired}`; used code immutable |
| Impact | `{resourceId:ID,version:Version,counts:{publishedProducts:Integer,activeChildren:Integer,mediaUsages:Integer,routeAliases:Integer},blockingReasons:Code[],sampleIds:ID[0..20]}`; counts only authorized types, no customer details |

## Media, price and inventory

| Schema | Complete shape / validation |
| --- | --- |
| UploadAuthorize | `{filename:Text1to255,contentType:ProvisionalImageType,sizeBytes:PositiveInteger}`; bytes/type limits frozen through media compatibility gate |
| UploadAuthorization | `{assetId:ID,uploadIntentId:ID,uploadUrl:ShortLivedHttpsUrl,requiredHeaders:AllowlistedStringMap,expiresAt:Instant}`; never log URL; server-only key |
| UploadFinalize | `{uploadIntentId:ID,sourceVersion:Text1to300,sha256:Hex64}`; server independently verifies object identity/digest/type/size; client assertion not trusted |
| MediaAdmin | IdentityRef plus `{state:MediaState,mimeType:Text or null,sizeBytes:Integer or null,width:Integer or null,height:Integer or null,manifest:MediaView or null,failureCode:Code or null}` |
| MediaAttach | `{assetId:ID,alt:Text0to1000}`; append usage; ready only |
| MediaUsagePatch | `{alt?:Text0to1000}`; no blob/source mutation |
| MediaReorder | `{orderedUsageIds:ID[0..100]}`; complete usage set |
| MediaUsage | IdentityRef plus `{ownerId:ID,assetId:ID,position:Integer,isPrimary:Boolean,alt:Text,media:MediaView}` |
| PriceTimelineWrite | `{moneyUnitId:ID,financePolicyVersion:"consumer-price-v1",periods:{validFrom:Instant,validTo?:Instant,selling:PriceInput,comparison?:PriceInput}[1..100],reason:Text1to1000}`; backend normalizes once to canonical IRR before positive/nonoverlap/comparison checks; current base prices enabled, future schedules class E |
| PriceCurrent | `{skuId:ID,timelineId:ID or null,version:Version or null,revisionId:ID or null,evaluatedAt:Instant,state:priced or unpriced,priceBasis:base_sellable,taxStatus:not_calculated,consumerPayable:null,selling:Money or null,comparison:Money or null,validUntil:Instant or null}` |
| PriceRevision | `{id:ID,timelineId:ID,revisionNumber:Version,recordedAt:Instant,reason:Text,actorId:ID or null,periods:PricePeriodView[],financePolicyVersion:Code}` |
| InventoryBalance | IdentityRef plus `{skuId:ID,stockLocationId:ID,onHand:Quantity,reserved:Quantity,available:Quantity,quantityUnit:"each",evaluatedAt:Instant}`; exact whole units from authoritative DB; missing account is absent, not synthetic stock |
| StockLocationView | IdentityRef plus `{code:Code,label:Text,status:active or archived}`; one active logical primary location initially |
| InventoryAccountCreate | `{skuId:ID,stockLocationId:ID,initialOnHand:Quantity,reason:Text1to1000}`; explicit nonnegative whole SKU units; reserved0; creates immutable opening movement even for explicit0; unique SKU/location |
| InventoryAdjust | `{onHandDelta:SignedQuantity,reasonCode:Code,reason:Text1to1000,sourceReference?:Text1to300}`; nonzero exact whole-unit delta; reasonCode=manual_count or correction, reason required, no reserved patch; opening handled by account-create |
| InventoryMovement | `{id:ID,accountId:ID,recordedAt:Instant,occurredAt:Instant,operationId:ID,reasonCode:Code,reason:Text,onHandDelta:SignedQuantity,reservedDelta:SignedQuantity,beforeOnHand:Quantity,beforeReserved:Quantity,afterOnHand:Quantity,afterReserved:Quantity,actorId:ID or null,sourceReference:Text or null}` |

Quantity/SignedQuantity are exact whole-SKU integer decimal strings within bigint range, quantityUnit=each. Fractional dispensing is later scope and cannot silently change the unit of existing records. PriceCurrent missing timeline has null version; initial price command uses SKU-scoped create operation, not fabricated ETag v0.

## Storefront and checkout views

| Schema | Complete shape / validation |
| --- | --- |
| OfferView | `{skuId:ID,saleEligibilityStatus:pending_review or approved or restricted or rejected,priceBasis:base_sellable,taxStatus:not_calculated or calculated,consumerPayable:Money or null,purchasable:Boolean,issues:Code[],selling:Money or null,comparison:Money or null,availability:available or unavailable or unknown,evaluatedAt:Instant}`; no price -> null, never zero |
| ProductCard | `{id:ID,title:Text,path:RelativePath,media:MediaView or null,brand:{id:ID,name:Text} or null,offer:OfferView or null}`; absent price remains null, Brand optional, SEO fallbacks per product-publish-v1 |
| ProductPage | `{product:{id:ID,title:Text,shortDescription:Text or null,body:ContentDocument or null,attributes:TypedAttribute[],brand:{id:ID,name:Text} or null},options:{definitionId:ID,label:Text,values:{id:ID,label:Text}[]}[],skus:{id:ID,options:{definitionId:ID,valueId:ID}[],offer:OfferView}[],media:MediaView[],breadcrumb:{label:Text,path:RelativePath}[],seo:SeoView,structuredData:ServerValidatedJsonLd,evaluatedAt:Instant}`; active public snapshot, bounded max100 SKUs pending data evidence; larger catalog needs explicit representation review |
| HomeView | `{sections:{id:Code,kind:category or brand or product or content,title:Text,items:PublicSummary[0..24]}[0..20],seo:SeoView,evaluatedAt:Instant}`; PublicSummary exactly ProductCard or typed `{id,title,path,media?}` category/brand/content; section policy gated approved merchandising, no fake fallback products |
| SearchPage | PublicPage<ProductCard> plus `{query:Text,normalizedQuery:Text,queryState:results or no_results or empty,facets:{definitionId:ID,values:{valueId:ID,label:Text,count:Integer}[]}[]}`; no private tokens/source diagnostics |
| CartItemWrite | `{skuId:ID,quantity:Quantity}`; SetQuantity `{quantity:Quantity}`; no amounts |
| CartView | `{id:ID,version:Version,state:active or converted or expired,items:{id:ID,skuId:ID,title:Text,quantity:Quantity,offer:OfferView,lineTotal:Money or null,issues:Code[]}[],totals:Totals or null,quoteFingerprint:String,issues:Code[],evaluatedAt:Instant}`; totals null if no complete valid quote |
| AddressInput | `{countryCode:Uppercase2,region?:Text1to300,city?:Text1to300,postalCode?:Text1to32,line1:Text1to1000,line2?:Text0to1000,recipientName?:Text1to300,contact?:Text1to100}`; exact mandatory rules and normalization gated |
| QuoteRequest | `{cartId:ID,cartVersion:Version,addressId?:ID,address?:AddressInput,deliveryOptionId?:Code}`; exactly one address source once delivery required; guest/fields gated; no totals |
| Totals | `{subtotal:Money,discount:Money,shipping:Money,tax:Money,total:Money}`; one unit and approved exact reconciliation |
| Quote | `{id:ID,checkoutAttemptId:ID,cartId:ID,cartVersion:Version,items:{skuId:ID,quantity:Quantity,unitPrice:Money,discount:Money,tax:Money,lineTotal:Money,sourceVersions:{product:Version,sku:Version,price:Version,inventory:Version}}[],addressFingerprint:String,delivery:{optionId:Code,label:Text,quoteReference:String,expiresAt:Instant},totals:Totals,policyVersions:{finance:Code,inventory:Code,checkout:Code},fingerprint:String,evaluatedAt:Instant,expiresAt:Instant}`; immutable validated server schema, <=100lines |
| CheckoutSubmit | `{checkoutAttemptId:ID,quoteId:ID,quoteFingerprint:String,acceptedCartVersion:Version}`; no altered amount/address; requote changes |
| CheckoutOutcome | `{checkoutAttemptId:ID,orderId:ID,publicNumber:Text,paymentId:ID,state:order_created}`; no provider-success assertion |
| OrderView | `{id:ID,version:Version,publicNumber:Text,placedAt:Instant,commercialState:OrderState,paymentCondition:PaymentCondition,fulfillmentProgress:FulfillmentState,items:{id:ID,title:Text,skuCode:Text or null,options:{name:Text,value:Text}[],quantity:Quantity,unitPrice:Money,lineTotal:Money}[],address:AddressInput,totals:Totals,history:{at:Instant,operation:Code,state:Code}[]}`; internal reasons/actors/risk/provider payload excluded from customer view; history bounded200 with separate cursor if larger |
| OrderAdmin | OrderView with `address:AddressInput or null`, plus `{customerId:ID or null,paymentId:ID,allowedOperations:Code[],policyIssues:Code[]}`; address null unless justified customer.pii.read field scope; deep payment history separate |
| OrderHistoryView | `{id:ID,orderId:ID,orderVersion:Version,recordedAt:Instant,operation:Code,commercialState:OrderState,paymentCondition:PaymentCondition,fulfillmentProgress:FulfillmentState,reason:SafeText,actorId:ID or null}`; staff operational view, not arbitrary AuditLog |
| OrderFilter | CursorQuery plus `{state?:OrderState,paymentCondition?:PaymentCondition,customerId?:ID,publicNumber?:Text1to100,from?:Instant,to?:Instant,sort?:placedAtDesc}` |
| OrderTransitionRequest | `{operation:start_fulfillment or mark_shipped or mark_delivered or cancel_unpaid,reason:Text1to1000,policyVersion:Code,externalReference?:Text1to300}`; evidence requirements gated, exact state table enforced |
| PaymentInitiate | `{paymentId:ID,returnDestination:checkout_status}`; code maps server-side allowlisted URL, no arbitrary URL |
| PaymentView | `{id:ID,version:Version,orderId:ID,status:pending or paid or exception,expected:Money,attempts:{id:ID,state:AttemptState,initiatedAt:Instant or null,failureCode:Code or null}[],redirectUrl:AllowedHttpsUrl or null,nextAction:wait or redirect or reconcile or complete}`; no merchant token, raw evidence |
| ReconcileRequest | `{reason:Text1to1000,expectedVersion:Version}`; queues trusted query, cannot set paid/refunded |
| ReconciliationCase | IdentityRef plus `{paymentId:ID,reasonCode:Code,state:open or in_review or resolved,evidenceIds:ID[],resolutionCode:Code or null}` |

## Identity, staff, content and operations

| Schema | Complete shape / validation |
| --- | --- |
| CsrfView | `{csrfToken:OpaqueSecret,expiresAt:Instant}`; no-store, preauth cookie bound |
| ChallengeRequest | `{channel:ApprovedChannel,purpose:login or recovery,identifier:Text1to320}`; supported channels policy-gated |
| ChallengeView | `{challengeId:ID,expiresAt:Instant,nextAction:verify}`; generic regardless of existing identity; no destination echo |
| ChallengeVerify | `{challengeId:ID,proof:BoundedSecret}`; purpose/expiry/attempts/rate checked atomically |
| SessionView | `{principalId:ID,realm:customer or staff,expiresAt:Instant,proofStrength:Code}`; token via cookie only |
| StaffLoginRequest | `{identifier:Text1to100,password:SecretText1to1024}`; provisioned staff username, case-normalized lookup, password verification; no provider/channel selection |
| StaffChallengeView | `{challengeId:ID,expiresAt:Instant,nextAction:verify_totp}`; generic shape on unknown/invalid login prevents enumeration; only a genuine password-verified challenge can succeed |
| StaffVerifyRequest | `{challengeId:ID,totp:SixAsciiDigits}`; bound preauth/principal/factor, 5-minute/max5-attempt challenge and counter replay guard |
| ProfilePatch / ProfileView | Patch `{displayName?:Text1to300}`; View IdentityRef plus `{displayName:Text or null,status:active or closed}`; credential changes separate |
| AddressView | IdentityRef plus AddressInput and `{isDefault:Boolean,archivedAt:Instant or null}`; owner only |
| CustomerSupport | IdentityRef plus `{displayName:Text or null,status:Code,contactHint:MaskedText}`; extra approved fields require separate field-scoped detail |
| CustomerContactView | `{customerId:ID,verifiedContacts:{kind:ApprovedChannel,value:Text}[0..10],purpose:Text}`; customer.read plus customer.pii.read; audited justified access; no credential fields |
| StaffCreate | `{principalId:ID,displayName:Text1to300,reason:Text1to1000}`; principal must already be verified staff realm; controlled provisioning per staff-session-v1 |
| StaffView | IdentityRef plus `{principalId:ID,displayName:Text,status:active or disabled,roleIds:ID[]}` |
| RoleWrite | `{code:Code,name:Text1to300,permissionCodes:Code[0..100],reason:Text1to1000}`; managed code immutable on edit; grantable subset, no role-name authorization or universal maker/checker |
| RoleView | IdentityRef plus `{code:Code,name:Text,status:active or retired,permissionCodes:Code[]}` |
| AssignRoles | `{roleIds:ID[0..20],reason:Text1to1000}`; complete assignment replacement, delegated set guard |
| PermissionView | `{code:Code,description:Text,sensitivity:Code}`; maintained executable catalog |
| AuditFilter | CursorQuery plus `{resourceType?:Code,resourceId?:ID,actorId?:ID,actionCode?:Code,requestId?:ID,from:Instant,to:Instant,purpose:Text1to300}`; bounded date range |
| AuditView | `{id:ID,recordedAt:Instant,actorId:ID or null,serviceCode:Code or null,realm:Code,actionCode:Code,resourceType:Code,resourceId:ID,changedFields:Text[],reason:SafeText or null,requestId:ID,operationId:ID}`; redacted diffs additional only if allowlisted |
| ContentCreate / ContentSave | Create `{kind:article or page,title:Text1to300,document:ContentDocument,locale:ApprovedLocale,media:{assetId:ID,position:Integer,alt:Text0to1000}[0..100],productIds:ID[0..50]}`; Save same revision fields except kind plus `{reason:Text1to1000}`; complete immutable revision, ready-media and approved product-link gates |
| ContentAdmin | IdentityRef plus `{kind:Code,status:Code,draftRevisionId:ID or null,publishedRevisionId:ID or null,title:Text,document:ContentDocument,locale:Code,media:{assetId:ID,position:Integer,alt:Text}[],productIds:ID[]}` |
| ContentRevisionView | `{id:ID,contentId:ID,revisionNumber:Version,recordedAt:Instant,title:Text,document:ContentDocument,locale:Code,reviewState:unreviewed or approved or rejected}`; immutable revision read |
| MetadataAdmin | SeoView plus `{metadataId:ID,metadataVersion:Version,canonicalMode:self or internal,canonicalRouteId:ID or null}`; strong ETag uses metadataVersion |
| ContentReview | `{revisionId:ID,decision:approved or rejected,policyVersion:Code,reason:Text1to1000}` |
| MetadataWrite | `{title?:Text1to300 or null,description?:Text0to4000 or null,indexable:Boolean,canonicalMode:self or internal,canonicalRouteId?:ID,reason:Text1to1000}`; canonical pair and owner visibility validated |
| RouteReserve | `{ownerType:product or category or brand or content,ownerId:ID,ownerVersion:Version,namespaceId:ID,path:RelativePath,reason:Text1to1000}`; owner read capability/resource scope plus seo.manage |
| SlugChange | `{newPath:RelativePath,ownerVersion:Version,reason:Text1to1000}`; expected route ETag plus owner revision |
| RedirectCreate | `{namespaceId:ID,sourcePath:RelativePath,targetRouteId:ID,reason:Text1to1000}`; internal final target only, no cycles/path reuse |
| RouteAdmin | IdentityRef plus `{namespaceId:ID,path:RelativePath,kind:entity or redirect,ownerId:ID or null,targetRouteId:ID or null,status:active or retired}` |
| JobView | IdentityRef plus `{eventId:ID,consumerCode:Code,state:Code,attempts:Integer,nextAttemptAt:Instant,lastErrorCode:Code or null}`; no raw payload |
| JobAction | `{action:replay or resolve,reason:Text1to1000,resolutionCode?:Code}`; resolve needs disposition, never fake receipt |

Schemas expose bounded workflow views, not SQL records. API generation must expand composed types and all policy-approved required fields into strict schemas, validate examples from controlled test fixtures and reject unresolved feature-dependent schemas before that feature's implementation; Phase 03.5 resolves foundation and first-slice schemas. No generated schemas/manifests or live endpoints exist yet.

ProvisionalImageType = image/jpeg, image/png or image/webp, still images only. Upload technical acceptance proposal is 10 MiB/40 megapixels/10,000 pixels per side from Phase 02, subject to the documented media compatibility gate. AllowedType on public derivatives is a validated manifest MIME from that profile. Initial locale is fa (Persian observed baseline); additional locales are Q-CON-02/E. ApprovedChannel is the customer proof-channel registry (Q-CUS-02/C), not a gate on staff password+TOTP. Unknown feature registry entries deny activation with PolicyUnresolved. MediaState, AttemptState, OrderState, PaymentCondition and FulfillmentState expand exactly to the finite states in their linked domain documents. DecimalIntegerString rejects negative zero; signed monetary/quantity adjustments use an explicit sign and never change the meaning of Money in an offer.

Offer purchasable is a final command-eligibility flag: approved sale status, published/enabled valid SKU, positive current availability, valid price and enabled Checkout/tax policy must all hold. The first read-only slice can show available stock and base/sellable price with purchasable=false, issues checkout.not_enabled/tax.not_calculated, and consumerPayable=null; this is a successful PLP/PDP read, not a publication failure. Zero inventory is unavailable. Production legal eligibility and final-payable Offer structured data are never inferred from base price alone.
