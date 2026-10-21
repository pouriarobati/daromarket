import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router';
import { CommerceApp } from '../../src/CommerceApp.tsx';
import { api } from '../../src/api.ts';
import { CommerceError } from '@daromarket/api-client';
const pending = new Map();
const calls = [];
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
  ],
  principalId: 'test',
  expiresAt: '2099-01-01T00:00:00Z',
};
api.call = async (op, options = {}) => {
  const id = options.params?.id;
  calls.push({ op, id });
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
  if (op === 'admin.order.get' || op === 'admin.product.get')
    return new Promise((resolve, reject) => pending.set(op + ':' + id, { resolve, reject }));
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
      job.resolve(
        op === 'admin.order.get'
          ? {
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
              notes: [],
              history: [],
            }
          : {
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
            },
      );
    },
  };
  return React.createElement(
    Routes,
    null,
    ...['/orders/:id', '/products/:id'].map((path) =>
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
