/* ============================================================
   CONFIG — same Firebase project and same Gemini pipeline as the
   live studio (akol-catuv.web.app). Values here are public.
   ============================================================ */

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDuBYzETko98s5kYirX1kaDU8Cc4mXW6Ok',
  authDomain: 'akol-catuv.firebaseapp.com',
  projectId: 'akol-catuv',
  storageBucket: 'akol-catuv.firebasestorage.app',
  messagingSenderId: '730890634118',
  appId: '1:730890634118:web:c9fb754c33aa239ef62207'
};

/* The studio backend. Same origin when the app is served by the Node
   server; the older static-site host talks to the studio service. Override
   with ?api=https://… for local frontend work. */
const STUDIO_API = 'https://hakol-ktov-studio.onrender.com';
const STATIC_HOSTS = ['hakol-ktov-prototype.onrender.com'];

export const API_BASE = (() => {
  try {
    const q = new URLSearchParams(location.search).get('api');
    if (q) return q.replace(/\/$/, '');
  } catch { /* ignore */ }
  try {
    const h = (location.hostname || '').toLowerCase();
    if (h.indexOf('hakol-ktov-studio-api') === 0) return location.origin;
  } catch { /* ignore */ }
  return STUDIO_API;
})();

export const GEMINI = 'https://generativelanguage.googleapis.com';

/* UI model choice → Gemini model used for the first (audio) pass. */
export const MODELS = {
  accurate: { id: 'gemini-3.6-flash', label: 'עברית מדויקת' },
  fast: { id: 'gemini-3.5-flash-lite', label: 'עברית מהירה' },
  multi: { id: 'gemini-3.8-flash', label: 'רב-לשוני' }
};

export const MODEL_LABELS = Object.fromEntries(
  Object.entries(MODELS).map(([k, v]) => [k, v.label])
);

export const FILE_API_LIMIT_MB = 2000;
export const KEY_STORAGE = 'akol.geminiKey';
export const STORE_PREFIX = 'akol-studio.v3';
