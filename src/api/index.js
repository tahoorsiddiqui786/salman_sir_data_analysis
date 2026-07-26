/* ============================================================================
   The single door to data. Components import `api` from here and nothing else;
   no component may reach into mockAdapter or httpAdapter directly.
   ========================================================================= */

import { mockAdapter } from './mockAdapter.js';
import { httpAdapter } from './httpAdapter.js';

const which = (import.meta.env.VITE_API || 'mock').toLowerCase();

export const api = which === 'http' ? httpAdapter : mockAdapter;
export const ADAPTER = api.name;

export { TRIAL } from './mockAdapter.js';
