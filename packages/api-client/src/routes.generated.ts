// Generated from api-contracts/openapi.json; do not edit.
export const operationRoutes = {
  "admin.systemConfig.list": {
    "method": "GET",
    "path": "/api/v1/admin/system-configuration"
  },
  "admin.systemConfig.replace": {
    "method": "PUT",
    "path": "/api/v1/admin/system-configuration/{id}"
  },
  "admin.checkout.policy.get": {
    "method": "GET",
    "path": "/api/v1/admin/checkout-policy"
  },
  "admin.checkout.policy.update": {
    "method": "PUT",
    "path": "/api/v1/admin/checkout-policy"
  },
  "getLiveness": {
    "method": "GET",
    "path": "/api/v1/health/live"
  },
  "getReadiness": {
    "method": "GET",
    "path": "/api/v1/health/ready"
  },
  "admin.reporting.analytics": {
    "method": "GET",
    "path": "/api/v1/admin/reporting/analytics"
  },
  "admin.reporting.rum": {
    "method": "GET",
    "path": "/api/v1/admin/reporting/rum"
  },
  "admin.reporting.marketing": {
    "method": "GET",
    "path": "/api/v1/admin/reporting/marketing"
  },
  "admin.identity.csrf": {
    "method": "GET",
    "path": "/api/v1/admin/identity/csrf"
  },
  "admin.identity.challenge": {
    "method": "POST",
    "path": "/api/v1/admin/identity/challenges"
  },
  "admin.identity.verify": {
    "method": "POST",
    "path": "/api/v1/admin/identity/challenge-verifications"
  },
  "admin.identity.session": {
    "method": "GET",
    "path": "/api/v1/admin/identity/session"
  },
  "admin.identity.logout": {
    "method": "POST",
    "path": "/api/v1/admin/identity/logout"
  },
  "admin.brand.list": {
    "method": "GET",
    "path": "/api/v1/admin/brands"
  },
  "admin.brand.create": {
    "method": "POST",
    "path": "/api/v1/admin/brands"
  },
  "admin.brand.get": {
    "method": "GET",
    "path": "/api/v1/admin/brands/{id}"
  },
  "admin.brand.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/brands/{id}"
  },
  "admin.category.list": {
    "method": "GET",
    "path": "/api/v1/admin/categories"
  },
  "admin.category.create": {
    "method": "POST",
    "path": "/api/v1/admin/categories"
  },
  "admin.category.get": {
    "method": "GET",
    "path": "/api/v1/admin/categories/{id}"
  },
  "admin.category.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/categories/{id}"
  },
  "admin.product.list": {
    "method": "GET",
    "path": "/api/v1/admin/products"
  },
  "admin.product.create": {
    "method": "POST",
    "path": "/api/v1/admin/products"
  },
  "admin.product.get": {
    "method": "GET",
    "path": "/api/v1/admin/products/{id}"
  },
  "admin.product.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/products/{id}"
  },
  "admin.category.move": {
    "method": "POST",
    "path": "/api/v1/admin/categories/{id}/move"
  },
  "admin.category.activate": {
    "method": "POST",
    "path": "/api/v1/admin/categories/{id}/activate"
  },
  "admin.product.archive": {
    "method": "POST",
    "path": "/api/v1/admin/products/{id}/archive"
  },
  "admin.product.eligibility": {
    "method": "POST",
    "path": "/api/v1/admin/products/{id}/sale-eligibility"
  },
  "admin.sku.create": {
    "method": "POST",
    "path": "/api/v1/admin/products/{id}/skus"
  },
  "admin.sku.list": {
    "method": "GET",
    "path": "/api/v1/admin/products/{id}/skus"
  },
  "admin.sku.get": {
    "method": "GET",
    "path": "/api/v1/admin/skus/{id}"
  },
  "admin.sku.enable": {
    "method": "POST",
    "path": "/api/v1/admin/skus/{id}/enable"
  },
  "admin.sku.disable": {
    "method": "POST",
    "path": "/api/v1/admin/skus/{id}/disable"
  },
  "admin.sku.archive": {
    "method": "POST",
    "path": "/api/v1/admin/skus/{id}/archive"
  },
  "admin.media.authorize": {
    "method": "POST",
    "path": "/api/v1/admin/media/upload-intents"
  },
  "admin.media.finalize": {
    "method": "POST",
    "path": "/api/v1/admin/media/{id}/finalize"
  },
  "admin.media.get": {
    "method": "GET",
    "path": "/api/v1/admin/media/{id}"
  },
  "admin.media.retire": {
    "method": "POST",
    "path": "/api/v1/admin/media/{id}/retire"
  },
  "admin.media.retry": {
    "method": "POST",
    "path": "/api/v1/admin/media/{id}/retry"
  },
  "admin.product.media.list": {
    "method": "GET",
    "path": "/api/v1/admin/products/{id}/media"
  },
  "admin.product.media.attach": {
    "method": "POST",
    "path": "/api/v1/admin/products/{id}/media"
  },
  "admin.product.media.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/products/{id}/media/{usageId}"
  },
  "admin.product.media.detach": {
    "method": "DELETE",
    "path": "/api/v1/admin/products/{id}/media/{usageId}"
  },
  "admin.product.media.primary": {
    "method": "POST",
    "path": "/api/v1/admin/products/{id}/media/{usageId}/primary"
  },
  "admin.product.media.reorder": {
    "method": "PUT",
    "path": "/api/v1/admin/products/{id}/media-order"
  },
  "admin.pricing.policy": {
    "method": "GET",
    "path": "/api/v1/admin/pricing-policy"
  },
  "admin.price.current": {
    "method": "GET",
    "path": "/api/v1/admin/skus/{id}/price"
  },
  "admin.price.create": {
    "method": "POST",
    "path": "/api/v1/admin/skus/{id}/price-timelines"
  },
  "admin.price.change": {
    "method": "PUT",
    "path": "/api/v1/admin/price-timelines/{id}"
  },
  "admin.price.history": {
    "method": "GET",
    "path": "/api/v1/admin/price-timelines/{id}/revisions"
  },
  "admin.inventory.locations": {
    "method": "GET",
    "path": "/api/v1/admin/stock-locations"
  },
  "admin.inventory.create": {
    "method": "POST",
    "path": "/api/v1/admin/inventory-accounts"
  },
  "admin.inventory.read": {
    "method": "GET",
    "path": "/api/v1/admin/skus/{id}/inventory"
  },
  "admin.inventory.adjust": {
    "method": "POST",
    "path": "/api/v1/admin/inventory-accounts/{id}/adjustments"
  },
  "admin.inventory.movements": {
    "method": "GET",
    "path": "/api/v1/admin/inventory-accounts/{id}/movements"
  },
  "admin.seo.reserve": {
    "method": "POST",
    "path": "/api/v1/admin/routes"
  },
  "admin.seo.owner": {
    "method": "GET",
    "path": "/api/v1/admin/routes"
  },
  "admin.seo.get": {
    "method": "GET",
    "path": "/api/v1/admin/routes/{id}"
  },
  "admin.seo.metadata.get": {
    "method": "GET",
    "path": "/api/v1/admin/routes/{id}/metadata"
  },
  "admin.seo.metadata.update": {
    "method": "PUT",
    "path": "/api/v1/admin/routes/{id}/metadata"
  },
  "admin.seo.slug": {
    "method": "POST",
    "path": "/api/v1/admin/routes/{id}/slug-changes"
  },
  "storefront.route": {
    "method": "GET",
    "path": "/api/v1/storefront/route"
  },
  "storefront.navigation": {
    "method": "GET",
    "path": "/api/v1/storefront/navigation"
  },
  "storefront.product": {
    "method": "GET",
    "path": "/api/v1/storefront/products/{id}"
  },
  "storefront.category": {
    "method": "GET",
    "path": "/api/v1/storefront/categories/{id}/page"
  },
  "storefront.search.products": {
    "method": "GET",
    "path": "/api/v1/storefront/search/products"
  },
  "admin.seo.namespaces": {
    "method": "GET",
    "path": "/api/v1/admin/route-namespaces"
  },
  "admin.job.list": {
    "method": "GET",
    "path": "/api/v1/admin/job-deliveries"
  },
  "admin.job.action": {
    "method": "POST",
    "path": "/api/v1/admin/job-deliveries/{id}/actions"
  },
  "admin.audit.search": {
    "method": "GET",
    "path": "/api/v1/admin/audit-log"
  },
  "admin.audit.get": {
    "method": "GET",
    "path": "/api/v1/admin/audit-log/{id}"
  },
  "admin.media.source": {
    "method": "PUT",
    "path": "/api/v1/admin/media/{id}/source"
  },
  "storefront.brand": {
    "method": "GET",
    "path": "/api/v1/storefront/brands/{id}/page"
  },
  "storefront.seo.sitemap.summary": {
    "method": "GET",
    "path": "/api/v1/storefront/seo/sitemap/summary"
  },
  "storefront.seo.sitemap.routes": {
    "method": "GET",
    "path": "/api/v1/storefront/seo/sitemap/routes"
  },
  "admin.collection.list": {
    "method": "GET",
    "path": "/api/v1/admin/product-collections"
  },
  "admin.collection.create": {
    "method": "POST",
    "path": "/api/v1/admin/product-collections"
  },
  "admin.collection.get": {
    "method": "GET",
    "path": "/api/v1/admin/product-collections/{id}"
  },
  "admin.collection.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/product-collections/{id}"
  },
  "admin.collection.selection": {
    "method": "PUT",
    "path": "/api/v1/admin/product-collections/{id}/selection"
  },
  "admin.collection.activate": {
    "method": "POST",
    "path": "/api/v1/admin/product-collections/{id}/activate"
  },
  "admin.collection.archive": {
    "method": "POST",
    "path": "/api/v1/admin/product-collections/{id}/archive"
  },
  "admin.banner.list": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/banners"
  },
  "admin.banner.create": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banners"
  },
  "admin.banner.get": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/banners/{id}"
  },
  "admin.banner.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/merchandising/banners/{id}"
  },
  "admin.banner.activate": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banners/{id}/activate"
  },
  "admin.banner.archive": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banners/{id}/archive"
  },
  "admin.landing.list": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/landings"
  },
  "admin.landing.create": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/landings"
  },
  "admin.landing.get": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/landings/{id}"
  },
  "admin.landing.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/merchandising/landings/{id}"
  },
  "admin.landing.activate": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/landings/{id}/activate"
  },
  "admin.landing.archive": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/landings/{id}/archive"
  },
  "admin.homeTemplate.get": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/home-template"
  },
  "admin.homeTemplate.updateDraft": {
    "method": "PUT",
    "path": "/api/v1/admin/merchandising/home-template"
  },
  "admin.homeTemplate.publish": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/home-template/publish"
  },
  "admin.brand.archive": {
    "method": "POST",
    "path": "/api/v1/admin/brands/{id}/archive"
  },
  "admin.brand.delete": {
    "method": "POST",
    "path": "/api/v1/admin/brands/{id}/delete"
  },
  "storefront.home": {
    "method": "GET",
    "path": "/api/v1/storefront/home"
  },
  "admin.product.onboard": {
    "method": "POST",
    "path": "/api/v1/admin/products/onboarding"
  },
  "admin.category.createRoot": {
    "method": "POST",
    "path": "/api/v1/admin/categories/root"
  },
  "admin.subcategory.create": {
    "method": "POST",
    "path": "/api/v1/admin/subcategories"
  },
  "admin.bannerList.list": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/banner-lists"
  },
  "admin.bannerList.create": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banner-lists"
  },
  "admin.bannerList.get": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/banner-lists/{id}"
  },
  "admin.bannerList.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/merchandising/banner-lists/{id}"
  },
  "admin.bannerList.activate": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banner-lists/{id}/activate"
  },
  "admin.bannerList.archive": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banner-lists/{id}/archive"
  },
  "storefront.collection": {
    "method": "GET",
    "path": "/api/v1/storefront/product-collections/{id}/page"
  },
  "admin.promotion.list": {
    "method": "GET",
    "path": "/api/v1/admin/promotions"
  },
  "admin.promotion.create": {
    "method": "POST",
    "path": "/api/v1/admin/promotions"
  },
  "admin.promotion.get": {
    "method": "GET",
    "path": "/api/v1/admin/promotions/{id}"
  },
  "admin.promotion.update": {
    "method": "PUT",
    "path": "/api/v1/admin/promotions/{id}"
  },
  "admin.promotion.activate": {
    "method": "POST",
    "path": "/api/v1/admin/promotions/{id}/activate"
  },
  "admin.promotion.retire": {
    "method": "POST",
    "path": "/api/v1/admin/promotions/{id}/retire"
  },
  "admin.homeTemplate.preview": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/home-template/preview"
  },
  "admin.homeTemplate.history": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising/home-template/history"
  },
  "admin.homeTemplate.rollback": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/home-template/rollback"
  },
  "admin.homeTemplate.schedule": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/home-template/schedule"
  },
  "admin.homeTemplate.schedule.cancel": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/home-template/schedule/cancel"
  },
  "admin.product.bulk": {
    "method": "POST",
    "path": "/api/v1/admin/products/bulk"
  },
  "admin.dataExchange.productExport": {
    "method": "GET",
    "path": "/api/v1/admin/data-exchange/products/export"
  },
  "admin.dataExchange.productImportPreview": {
    "method": "POST",
    "path": "/api/v1/admin/data-exchange/products/import/preview"
  },
  "admin.dataExchange.productImport": {
    "method": "POST",
    "path": "/api/v1/admin/data-exchange/products/import"
  },
  "admin.seo.control": {
    "method": "GET",
    "path": "/api/v1/admin/seo/control"
  },
  "admin.seo.health": {
    "method": "GET",
    "path": "/api/v1/admin/seo/health"
  },
  "admin.inventory.ledger": {
    "method": "GET",
    "path": "/api/v1/admin/inventory/ledger"
  },
  "admin.pricing.control": {
    "method": "GET",
    "path": "/api/v1/admin/pricing/control"
  },
  "admin.price.schedule": {
    "method": "POST",
    "path": "/api/v1/admin/price-timelines/{id}/schedule"
  },
  "admin.order.list": {
    "method": "GET",
    "path": "/api/v1/admin/orders"
  },
  "admin.order.get": {
    "method": "GET",
    "path": "/api/v1/admin/orders/{id}"
  },
  "admin.order.transition": {
    "method": "POST",
    "path": "/api/v1/admin/orders/{id}/transition"
  },
  "admin.order.note": {
    "method": "POST",
    "path": "/api/v1/admin/orders/{id}/notes"
  },
  "admin.notification.list": {
    "method": "GET",
    "path": "/api/v1/admin/notifications"
  },
  "admin.notification.state": {
    "method": "POST",
    "path": "/api/v1/admin/notifications/{id}/state"
  },
  "admin.customer.list": {
    "method": "GET",
    "path": "/api/v1/admin/customers"
  },
  "admin.customer.get": {
    "method": "GET",
    "path": "/api/v1/admin/customers/{id}"
  },
  "admin.customer.note": {
    "method": "POST",
    "path": "/api/v1/admin/customers/{id}/notes"
  },
  "storefront.cart.get": {
    "method": "GET",
    "path": "/api/v1/storefront/cart"
  },
  "storefront.cart.ensure": {
    "method": "POST",
    "path": "/api/v1/storefront/cart"
  },
  "storefront.cart.add": {
    "method": "POST",
    "path": "/api/v1/storefront/cart/items"
  },
  "storefront.cart.quantity": {
    "method": "PATCH",
    "path": "/api/v1/storefront/cart/items/{id}"
  },
  "storefront.cart.remove": {
    "method": "DELETE",
    "path": "/api/v1/storefront/cart/items/{id}"
  },
  "storefront.checkout.start": {
    "method": "POST",
    "path": "/api/v1/storefront/checkout"
  },
  "storefront.checkout.get": {
    "method": "GET",
    "path": "/api/v1/storefront/checkout/{id}"
  },
  "storefront.checkout.result": {
    "method": "GET",
    "path": "/api/v1/storefront/checkout/{id}/result"
  },
  "storefront.checkout.order": {
    "method": "POST",
    "path": "/api/v1/storefront/checkout/{id}/order"
  },
  "admin.payment.list": {
    "method": "GET",
    "path": "/api/v1/admin/payments"
  },
  "admin.payment.get": {
    "method": "GET",
    "path": "/api/v1/admin/payments/{id}"
  },
  "admin.order.cancel": {
    "method": "POST",
    "path": "/api/v1/admin/orders/{id}/cancel"
  },
  "storefront.customer.otp.request": {
    "method": "POST",
    "path": "/api/v1/storefront/auth/otp/request"
  },
  "storefront.customer.otp.verify": {
    "method": "POST",
    "path": "/api/v1/storefront/auth/otp/verify"
  },
  "storefront.customer.session": {
    "method": "GET",
    "path": "/api/v1/storefront/account/session"
  },
  "storefront.customer.logout": {
    "method": "POST",
    "path": "/api/v1/storefront/account/logout"
  },
  "storefront.customer.profile": {
    "method": "PATCH",
    "path": "/api/v1/storefront/account/profile"
  },
  "storefront.customer.address.list": {
    "method": "GET",
    "path": "/api/v1/storefront/account/addresses"
  },
  "storefront.customer.address.create": {
    "method": "POST",
    "path": "/api/v1/storefront/account/addresses"
  },
  "storefront.customer.address.update": {
    "method": "PUT",
    "path": "/api/v1/storefront/account/addresses/{id}"
  },
  "storefront.customer.address.delete": {
    "method": "DELETE",
    "path": "/api/v1/storefront/account/addresses/{id}"
  },
  "storefront.customer.order.list": {
    "method": "GET",
    "path": "/api/v1/storefront/account/orders"
  },
  "storefront.shipping.options": {
    "method": "GET",
    "path": "/api/v1/storefront/checkout/{id}/shipping-options"
  },
  "storefront.shipping.select": {
    "method": "POST",
    "path": "/api/v1/storefront/checkout/{id}/shipping-selection"
  },
  "admin.shipping.rule.list": {
    "method": "GET",
    "path": "/api/v1/admin/shipping/rules"
  },
  "admin.shipping.rule.upsert": {
    "method": "POST",
    "path": "/api/v1/admin/shipping/rules"
  },
  "admin.shipment.get": {
    "method": "GET",
    "path": "/api/v1/admin/orders/{id}/shipment"
  },
  "admin.shipment.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/orders/{id}/shipment"
  },
  "storefront.search.event": {
    "method": "POST",
    "path": "/api/v1/storefront/search/events"
  },
  "admin.category.archive": {
    "method": "POST",
    "path": "/api/v1/admin/categories/{id}/archive"
  },
  "admin.category.delete": {
    "method": "POST",
    "path": "/api/v1/admin/categories/{id}/delete"
  },
  "admin.brand.restore": {
    "method": "POST",
    "path": "/api/v1/admin/brands/{id}/restore"
  },
  "storefront.rum.events": {
    "method": "POST",
    "path": "/api/v1/storefront/rum/events"
  },
  "storefront.analytics.events": {
    "method": "POST",
    "path": "/api/v1/storefront/analytics/events"
  },
  "admin.staff.list": {
    "method": "GET",
    "path": "/api/v1/admin/staff"
  },
  "admin.staff.get": {
    "method": "GET",
    "path": "/api/v1/admin/staff/{id}"
  },
  "admin.staff.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/staff/{id}"
  },
  "admin.staff.roles": {
    "method": "PUT",
    "path": "/api/v1/admin/staff/{id}/roles"
  },
  "admin.staff.disable": {
    "method": "POST",
    "path": "/api/v1/admin/staff/{id}/disable"
  },
  "admin.role.list": {
    "method": "GET",
    "path": "/api/v1/admin/roles"
  },
  "admin.role.create": {
    "method": "POST",
    "path": "/api/v1/admin/roles"
  },
  "admin.role.get": {
    "method": "GET",
    "path": "/api/v1/admin/roles/{id}"
  },
  "admin.role.update": {
    "method": "PUT",
    "path": "/api/v1/admin/roles/{id}"
  },
  "admin.role.retire": {
    "method": "POST",
    "path": "/api/v1/admin/roles/{id}/retire"
  },
  "admin.permission.list": {
    "method": "GET",
    "path": "/api/v1/admin/permissions"
  },
  "admin.feature-flag.list": {
    "method": "GET",
    "path": "/api/v1/admin/feature-flags"
  },
  "admin.feature-flag.create": {
    "method": "POST",
    "path": "/api/v1/admin/feature-flags"
  },
  "admin.feature-flag.get": {
    "method": "GET",
    "path": "/api/v1/admin/feature-flags/{id}"
  },
  "admin.feature-flag.update": {
    "method": "PUT",
    "path": "/api/v1/admin/feature-flags/{id}"
  },
  "storefront.feature-flags.evaluate": {
    "method": "GET",
    "path": "/api/v1/storefront/feature-flags"
  },
  "admin.category-ranking.status": {
    "method": "GET",
    "path": "/api/v1/admin/categories/{id}/ranking"
  },
  "admin.category-ranking.create": {
    "method": "POST",
    "path": "/api/v1/admin/categories/{id}/ranking"
  },
  "admin.category-ranking.activate": {
    "method": "POST",
    "path": "/api/v1/admin/category-rankings/{id}/activate"
  },
  "admin.merchandising-rules.status": {
    "method": "GET",
    "path": "/api/v1/admin/merchandising-rules/{id}"
  },
  "admin.merchandising-rules.create": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising-rules"
  },
  "admin.merchandising-rules.activate": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising-rule-revisions/{id}/activate"
  },
  "storefront.product.reviews": {
    "method": "GET",
    "path": "/api/v1/storefront/products/{id}/reviews"
  },
  "admin.review.list": {
    "method": "GET",
    "path": "/api/v1/admin/reviews"
  },
  "admin.review.get": {
    "method": "GET",
    "path": "/api/v1/admin/reviews/{id}"
  },
  "admin.review.moderate": {
    "method": "POST",
    "path": "/api/v1/admin/reviews/{id}/moderate"
  },
  "admin.review.reply.create": {
    "method": "POST",
    "path": "/api/v1/admin/reviews/{id}/replies"
  },
  "storefront.search.topKeywords": {
    "method": "GET",
    "path": "/api/v1/storefront/search/top-keywords"
  },
  "storefront.search.suggestions": {
    "method": "GET",
    "path": "/api/v1/storefront/search/suggestions"
  },
  "admin.catalog.quality": {
    "method": "GET",
    "path": "/api/v1/admin/catalog/quality"
  },
  "storefront.wishlist.get": {
    "method": "GET",
    "path": "/api/v1/storefront/wishlist"
  },
  "storefront.wishlist.add": {
    "method": "POST",
    "path": "/api/v1/storefront/wishlist/items"
  },
  "storefront.wishlist.remove": {
    "method": "DELETE",
    "path": "/api/v1/storefront/wishlist/items/{id}"
  },
  "storefront.back-in-stock.list": {
    "method": "GET",
    "path": "/api/v1/storefront/back-in-stock"
  },
  "storefront.back-in-stock.subscribe": {
    "method": "POST",
    "path": "/api/v1/storefront/back-in-stock/subscriptions"
  },
  "storefront.back-in-stock.cancel": {
    "method": "DELETE",
    "path": "/api/v1/storefront/back-in-stock/subscriptions/{id}"
  },
  "admin.reporting.checkoutFunnel": {
    "method": "GET",
    "path": "/api/v1/admin/reporting/checkout-funnel"
  },
  "admin.feature-flag.experiment.get": {
    "method": "GET",
    "path": "/api/v1/admin/feature-flags/{id}/experiment"
  },
  "admin.feature-flag.experiment.create": {
    "method": "POST",
    "path": "/api/v1/admin/feature-flags/{id}/experiment"
  },
  "admin.feature-flag.experiment.activate": {
    "method": "POST",
    "path": "/api/v1/admin/feature-flags/{id}/experiment/activate"
  },
  "admin.feature-flag.experiment.close": {
    "method": "POST",
    "path": "/api/v1/admin/feature-flags/{id}/experiment/close"
  },
  "admin.feature-flag.experiment.report": {
    "method": "GET",
    "path": "/api/v1/admin/feature-flags/{id}/experiment/report"
  },
  "admin.operations.reconciliation": {
    "method": "GET",
    "path": "/api/v1/admin/operations/reconciliation"
  },
  "admin.operations.reconciliation.expireReservation": {
    "method": "POST",
    "path": "/api/v1/admin/operations/reconciliation/reservations/{id}/expire"
  },
  "admin.feature-flag.kill-switch": {
    "method": "PUT",
    "path": "/api/v1/admin/feature-flags/kill-switches/{id}"
  },
  "storefront.customer.session.list": {
    "method": "GET",
    "path": "/api/v1/storefront/account/sessions"
  },
  "storefront.customer.session.revoke": {
    "method": "DELETE",
    "path": "/api/v1/storefront/account/sessions/{id}"
  },
  "storefront.customer.order.reorder": {
    "method": "POST",
    "path": "/api/v1/storefront/account/orders/{id}/reorder"
  },
  "storefront.geo.provinces": {
    "method": "GET",
    "path": "/api/v1/storefront/geo/provinces"
  },
  "storefront.geo.cities": {
    "method": "GET",
    "path": "/api/v1/storefront/geo/provinces/{provinceId}/cities"
  },
  "admin.catalog-presentation.list": {
    "method": "GET",
    "path": "/api/v1/admin/product-presentation-definitions"
  },
  "admin.catalog-presentation.create": {
    "method": "POST",
    "path": "/api/v1/admin/product-presentation-definitions"
  },
  "admin.catalog-presentation.update": {
    "method": "PATCH",
    "path": "/api/v1/admin/product-presentation-definitions/{id}"
  },
  "admin.media.reprocess": {
    "method": "POST",
    "path": "/api/v1/admin/media/{id}/reprocess"
  },
  "admin.content.article.list": {
    "method": "GET",
    "path": "/api/v1/admin/content/articles"
  },
  "admin.content.article.create": {
    "method": "POST",
    "path": "/api/v1/admin/content/articles"
  },
  "admin.content.article.get": {
    "method": "GET",
    "path": "/api/v1/admin/content/articles/{id}"
  },
  "admin.content.article.update": {
    "method": "PUT",
    "path": "/api/v1/admin/content/articles/{id}"
  },
  "admin.content.article.publish": {
    "method": "POST",
    "path": "/api/v1/admin/content/articles/{id}/publish"
  },
  "admin.content.article.archive": {
    "method": "POST",
    "path": "/api/v1/admin/content/articles/{id}/archive"
  },
  "admin.content.category.list": {
    "method": "GET",
    "path": "/api/v1/admin/content/categories"
  },
  "admin.content.category.create": {
    "method": "POST",
    "path": "/api/v1/admin/content/categories"
  },
  "admin.content.category.update": {
    "method": "PUT",
    "path": "/api/v1/admin/content/categories/{id}"
  },
  "admin.content.tag.list": {
    "method": "GET",
    "path": "/api/v1/admin/content/tags"
  },
  "admin.content.tag.create": {
    "method": "POST",
    "path": "/api/v1/admin/content/tags"
  },
  "admin.content.tag.update": {
    "method": "PUT",
    "path": "/api/v1/admin/content/tags/{id}"
  },
  "admin.content.author.list": {
    "method": "GET",
    "path": "/api/v1/admin/content/authors"
  },
  "admin.content.author.create": {
    "method": "POST",
    "path": "/api/v1/admin/content/authors"
  },
  "admin.content.author.update": {
    "method": "PUT",
    "path": "/api/v1/admin/content/authors/{id}"
  },
  "storefront.content.article.list": {
    "method": "GET",
    "path": "/api/v1/storefront/content/articles"
  },
  "storefront.content.article.get": {
    "method": "GET",
    "path": "/api/v1/storefront/content/articles/{slug}"
  },
  "storefront.content.sitemap": {
    "method": "GET",
    "path": "/api/v1/storefront/content/sitemap"
  },
  "admin.shipping.provider-service.list": {
    "method": "GET",
    "path": "/api/v1/admin/shipping/services"
  },
  "admin.shipping.provider-service.status": {
    "method": "PATCH",
    "path": "/api/v1/admin/shipping/services/{id}"
  },
  "admin.sms.template.list": {
    "method": "GET",
    "path": "/api/v1/admin/sms/templates"
  },
  "admin.sms.template.update": {
    "method": "PUT",
    "path": "/api/v1/admin/sms/templates/{id}"
  },
  "admin.sms.template.history": {
    "method": "GET",
    "path": "/api/v1/admin/sms/templates/{id}/history"
  },
  "admin.sms.template.publish": {
    "method": "POST",
    "path": "/api/v1/admin/sms/templates/{id}/publish"
  },
  "admin.sms.template.toggle": {
    "method": "POST",
    "path": "/api/v1/admin/sms/templates/{id}/toggle"
  },
  "admin.sms.template.submit": {
    "method": "POST",
    "path": "/api/v1/admin/sms/templates/{id}/submit"
  },
  "admin.sms.template.sync": {
    "method": "POST",
    "path": "/api/v1/admin/sms/templates/{id}/sync"
  },
  "admin.sms.provider.list": {
    "method": "GET",
    "path": "/api/v1/admin/sms/provider-templates"
  },
  "admin.sms.delivery.list": {
    "method": "GET",
    "path": "/api/v1/admin/sms/deliveries"
  },
  "admin.sms.test.send": {
    "method": "POST",
    "path": "/api/v1/admin/sms/test-send"
  },
  "storefront.catalog.categories": {
    "method": "GET",
    "path": "/api/v1/storefront/catalog/categories"
  },
  "admin.sku.weight.update": {
    "method": "PUT",
    "path": "/api/v1/admin/skus/{id}/shipping-weight"
  },
  "admin.sku.weight.history": {
    "method": "GET",
    "path": "/api/v1/admin/skus/{id}/shipping-weight/history"
  },
  "admin.sku.weight.bulk": {
    "method": "POST",
    "path": "/api/v1/admin/skus/shipping-weight/import"
  },
  "admin.sku.weight.missing": {
    "method": "GET",
    "path": "/api/v1/admin/skus/shipping-weight/missing"
  },
  "storefront.customer-review.get": {
    "method": "GET",
    "path": "/api/v1/storefront/customer-reviews/products/{id}"
  },
  "storefront.customer-review.submit": {
    "method": "POST",
    "path": "/api/v1/storefront/customer-reviews/products/{id}"
  },
  "storefront.customer-review.list": {
    "method": "GET",
    "path": "/api/v1/storefront/customer-reviews"
  },
  "admin.collection.delete": {
    "method": "POST",
    "path": "/api/v1/admin/product-collections/{id}/delete"
  },
  "admin.banner.delete": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banners/{id}/delete"
  },
  "admin.bannerList.delete": {
    "method": "POST",
    "path": "/api/v1/admin/merchandising/banner-lists/{id}/delete"
  },
  "storefront.checkout.paymentResult": {
    "method": "GET",
    "path": "/api/v1/storefront/checkout/{id}/payment-result"
  },
  "storefront.checkout.refresh": {
    "method": "POST",
    "path": "/api/v1/storefront/checkout/{id}/refresh"
  },
  "storefront.errors.events": {
    "method": "POST",
    "path": "/api/v1/storefront/errors/events"
  },
  "admin.errors.events": {
    "method": "POST",
    "path": "/api/v1/admin/errors/events"
  },
  "admin.errors.report": {
    "method": "GET",
    "path": "/api/v1/admin/errors/report"
  }
} as const;
