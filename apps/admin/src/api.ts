import { createCommerceClient } from '@daromarket/api-client';
import { publicConfig } from './config/browser.js';
export const api = createCommerceClient(publicConfig.apiOrigin);
