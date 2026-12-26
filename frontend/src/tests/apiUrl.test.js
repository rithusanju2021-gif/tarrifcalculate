import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiBaseUrl } from '../utils/apiUrl.js';

test('normalizeApiBaseUrl supports bare Render URLs, /api suffix, trailing slashes, and empty fallback', () => {
  assert.equal(normalizeApiBaseUrl(''), '/api');
  assert.equal(normalizeApiBaseUrl('/api'), '/api');
  assert.equal(normalizeApiBaseUrl('/api/'), '/api');
  assert.equal(normalizeApiBaseUrl('https://your-backend.onrender.com'), 'https://your-backend.onrender.com/api');
  assert.equal(normalizeApiBaseUrl('https://your-backend.onrender.com/'), 'https://your-backend.onrender.com/api');
  assert.equal(normalizeApiBaseUrl('https://your-backend.onrender.com/api'), 'https://your-backend.onrender.com/api');
  assert.equal(normalizeApiBaseUrl('https://your-backend.onrender.com/api/'), 'https://your-backend.onrender.com/api');
});
