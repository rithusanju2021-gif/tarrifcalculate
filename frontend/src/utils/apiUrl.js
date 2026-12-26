/** Pure API base URL normalizer (works whether VITE_API_BASE_URL includes /api or not).
 * Examples:
 *   ""                                     -> "/api"
 *   "/api/"                                -> "/api"
 *   "https://your-backend.onrender.com"    -> "https://your-backend.onrender.com/api"
 *   "https://your-backend.onrender.com/"   -> "https://your-backend.onrender.com/api"
 *   "https://your-backend.onrender.com/api"-> "https://your-backend.onrender.com/api"
 */
export function normalizeApiBaseUrl(raw) {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '/api';
  if (cleaned === '/api' || cleaned.endsWith('/api')) return cleaned;
  return `${cleaned}/api`;
}
