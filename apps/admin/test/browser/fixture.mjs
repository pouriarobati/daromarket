import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router';
import { CommerceApp } from '../../src/CommerceApp.tsx';
import { api } from '../../src/api.ts';
import { CommerceError } from '@daromarket/api-client';
const pending = new Map();
const calls = [];
const orderNotes = new Map();
const detailOps = new Set([
  'admin.order.get',
  'admin.product.get',
  'admin.payment.get',
  'admin.customer.get',
  'admin.review.get',
]);
const at = '2026-01-01T00:00:00Z';
function detail(op, id) {
  if (op === 'admin.order.get')
    return {
      id,
      orderNumber: 'ORDER-' + id,
      version: '1',
      status: 'pending',
      paymentStatus: 'unpaid',
      fulfillmentStatus: 'unfulfilled',
      subtotalIrr: '10000',
      discountIrr: '0',
      shippingIrr: '0',
      totalIrr: '10000',
      lines: [],
      notes: orderNotes.get(id) ?? [],
      history: [],
    };
  if (op === 'admin.payment.get')
    return {
      id,
      orderId: 'order-' + id,
      orderNumber: 'PAY-' + id,
      amountIrr: '10000',
      currency: 'IRR',
      state: 'captured',
      attempts: [],
      refunds: [],
    };
  if (op === 'admin.customer.get')
    return {
      id,
      displayName: 'CUSTOMER-' + id,
      contactHint: null,
      status: 'active',
      orderCount: 0,
      lifetimeSpendIrr: '0',
      lastOrderAt: null,
      marketingConsent: false,
      phone: null,
      email: null,
      createdAt: at,
      orders: [],
      notes: [],
    };
  if (op === 'admin.review.get')
    return {
      review: {
        id,
        version: '1',
        reviewerDisplayName: 'REVIEWER-' + id,
        productTitle: 'Product ' + id,
        rating: 5,
        status: 'pending',
        verifiedPurchase: false,
        verifiedPurchaseEvidence: null,
        sourceKind: 'daromarket',
        createdAt: at,
      },
      text: 'Review ' + id,
      sourceReviewId: null,
      sourceProductId: null,
      replies: [],
      history: [],
    };
  return {
    id,
    title: 'PRODUCT-' + id,
    version: '1',
    active: false,
    categoryIds: [],
    primaryCategoryId: null,
    shortDescription: '',
    saleChannelMode: 'online_and_in_store',
    effectiveSaleChannel: 'online_and_in_store',
    saleChannelSource: 'product',
    quickView: null,
  };
}
// Money screens: amounts are exact IRR on the wire and Toman in the UI.
const pricingItem = {
  timelineId: 'timeline-1',
  skuId: 'sku-1',
  productTitle: 'Pricing product',
  skuCode: 'SKU-1',
  currentSellingRial: '1000000',
  currentComparisonRial: null,
  currentValidTo: null,
  scheduledSellingRial: null,
  scheduledComparisonRial: null,
  scheduledAt: null,
  version: '3',
  revisionCount: 1,
};
const stockSku = {
  id: 'sku-stock',
  code: 'SKU-STOCK',
  status: 'enabled',
  version: '2',
  weightG: '250',
};
const stockAccount = {
  id: 'account-1',
  version: '4',
  onHand: '10',
  available: '10',
  reserved: '0',
};
const checkoutPolicy = {
  version: '7',
  minimumOrderSubtotalIrr: '0',
  updatedAt: at,
};
// Reorderable selection: three active banners for a new banner list.
const banners = ['اول', 'دوم', 'سوم'].map((name, index) => ({
  id: 'banner-' + (index + 1),
  adminName: 'بنر ' + name,
  title: '',
  altText: '',
  status: 'active',
  media: null,
}));
const mode = new URLSearchParams(location.search).get('mode');
let csrfFails = mode === 'csrf-failure';
let sessionFails = mode === 'session-failure';
let signedOut = mode?.startsWith('signed-out');
const session = {
  capabilities: [
    'order.read',
    'order.transition',
    'catalog.product.read',
    'catalog.product.update',
    'payment.read',
    'customer.read',
    'content.review',
    'pricing.change',
    'promotion.manage',
    'inventory.read',
    'inventory.adjust',
    'content.edit',
  ],
  principalId: 'test',
  expiresAt: '2099-01-01T00:00:00Z',
};
api.call = async (op, options = {}) => {
  const id = options.params?.id;
  calls.push({ op, id, version: options.version, body: options.body, query: options.query });
  if (op === 'admin.order.note') {
    if (mode === 'note-denied') throw new CommerceError(403, 'PermissionDenied', 'test');
    const note = { id: 'note-1', body: options.body.body, createdAt: at };
    orderNotes.set(id, [...(orderNotes.get(id) ?? []), note]);
    return note;
  }
  if (op === 'admin.identity.session') {
    if (sessionFails) throw new Error('Injected session network failure');
    if (signedOut) throw new CommerceError(401, 'AuthenticationRequired', 'test');
    return session;
  }
  if (op === 'admin.identity.challenge')
    return {
      challengeId: 'challenge',
      nextAction: mode === 'signed-out-totp' ? 'verify_totp' : 'complete_password_login',
    };
  if (op === 'admin.identity.verify') {
    signedOut = false;
    return session;
  }
  if (op === 'admin.identity.logout') {
    signedOut = true;
    return {};
  }
  if (detailOps.has(op))
    return new Promise((resolve, reject) => pending.set(op + ':' + id, { resolve, reject }));
  if (op === 'admin.pricing.control')
    return {
      items: [pricingItem],
      count: 1,
      scheduledCount: 0,
      unpricedCount: 0,
      pageInfo: { hasNextPage: false, nextCursor: null },
    };
  if (op === 'admin.price.schedule') return {};
  if (op === 'admin.checkout.policy.get') return checkoutPolicy;
  if (op === 'admin.checkout.policy.update')
    return {
      ...checkoutPolicy,
      version: '8',
      minimumOrderSubtotalIrr: options.body.minimumOrderSubtotalIrr,
    };
  if (op === 'admin.promotion.create') return { id: 'promotion-1' };
  if (op === 'admin.banner.list')
    return { items: banners, pageInfo: { hasNextPage: false, nextCursor: null } };
  if (op === 'admin.bannerList.create') return { id: 'banner-list-1' };
  if (op === 'admin.review.list')
    return {
      items: [
        {
          id: 'review-native',
          version: '1',
          productId: 'product-1',
          productTitle: 'Review product',
          status: 'pending',
          reviewerDisplayName: 'سارا',
          rating: 5,
          verifiedPurchase: true,
          verifiedPurchaseEvidence: 'order_line',
          sourceKind: 'native_customer',
          createdAt: at,
          updatedAt: at,
          moderatedAt: null,
        },
      ],
      pageInfo: { hasNextPage: false, nextCursor: null },
      pendingCount: options.query?.sourceKind === 'native_customer' ? 2 : 3,
    };
  // Product STOCK has one SKU with a stock account and a current price.
  if (op === 'admin.sku.list' && id === 'STOCK') return { items: [stockSku] };
  if (op === 'admin.inventory.read') return { items: [stockAccount] };
  if (op === 'admin.pricing.policy')
    return { moneyUnitId: 'money-unit-1', financePolicyVersion: 'consumer-price-v1' };
  if (op === 'admin.price.current')
    return { timelineId: 'timeline-sku-1', version: '5', selling: { minor: '1000000' } };
  if (op === 'admin.shipment.get') throw new CommerceError(404, 'ResourceNotFound', 'test');
  if (op === 'admin.sku.list' || op === 'admin.catalog-presentation.list') return { items: [] };
  return { items: [], pageInfo: { hasNextPage: false, nextCursor: null } };
};
api.csrf = async () => {
  calls.push({ op: 'csrf' });
  if (csrfFails) throw new Error('Injected CSRF failure');
};
function Harness() {
  const navigate = useNavigate();
  window.reliability = {
    navigate,
    recover: () => {
      csrfFails = false;
      sessionFails = false;
    },
    calls,
    failCsrf: (value) => {
      csrfFails = value;
    },
    settle: (op, id, failure = false) => {
      const job = pending.get(op + ':' + id);
      if (!job) throw new Error('Request not pending: ' + op + ':' + id);
      pending.delete(op + ':' + id);
      if (failure) {
        job.reject(new Error('Injected stale failure'));
        return;
      }
      job.resolve(detail(op, id));
    },
  };
  return React.createElement(
    Routes,
    null,
    ...[
      '/orders/:id',
      '/products/:id',
      '/payments/:id',
      '/customers/:id',
      '/content/reviews/:id',
      '/pricing',
      '/settings/checkout',
      '/marketing/promotions/new',
      '/merchandising/banner-lists/new',
      '/content/reviews',
    ].map((path) =>
      React.createElement(Route, { key: path, path, element: React.createElement(CommerceApp) }),
    ),
  );
}
createRoot(document.getElementById('root')).render(
  React.createElement(
    MemoryRouter,
    { initialEntries: ['/orders/A'] },
    React.createElement(Harness),
  ),
);
