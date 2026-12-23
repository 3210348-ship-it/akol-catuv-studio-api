/* The user's own Gemini API key, kept in this browser only.
   Same model as the live studio: the key belongs to the user, is sent to
   our backend per request and is never written to any database. */
import { KEY_STORAGE, GEMINI } from './config.js';

export const getApiKey = () => (localStorage.getItem(KEY_STORAGE) || '').trim();

export function setApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) localStorage.removeItem(KEY_STORAGE);
  else localStorage.setItem(KEY_STORAGE, clean);
  return clean;
}

export const hasApiKey = () => getApiKey().length > 0;
export const maskKey = key => key ? `${key.slice(0, 6)}…${key.slice(-4)}` : '';

/* Real check against Google: list one model. Throws a readable error. */
export async function testApiKey(key = getApiKey()) {
  if (!key) throw new Error('לא הוזן מפתח');
  const res = await fetch(`${GEMINI}/v1beta/models?key=${encodeURIComponent(key)}`, { method: 'GET' });
  if (res.ok) return true;
  let reason = '';
  try { reason = (await res.json())?.error?.message || ''; } catch { /* ignore */ }
  if (res.status === 400 || res.status === 403) throw new Error('המפתח אינו תקין או שאינו פעיל.');
  if (res.status === 429) throw new Error('המפתח תקף אבל המכסה היומית נוצלה.');
  throw new Error(reason || `בדיקת המפתח נכשלה (${res.status})`);
}
