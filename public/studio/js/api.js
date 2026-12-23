/* ============================================================
   API — the studio backend (server.js).
   Every call carries a Firebase ID token; the server verifies it.
   ============================================================ */
import { API_BASE } from './config.js';
import { idToken } from './auth.js';

export class ApiError extends Error {
  constructor(message, status = 0, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const token = await idToken();
  if (!token) throw new ApiError('פג תוקף ההתחברות — יש להתחבר מחדש.', 401, 'no-token');
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError('השרת לא זמין כרגע. אם הוא בתהליך התעוררות — נסו שוב בעוד חצי דקה.', 0, 'offline');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `שגיאת שרת (${res.status})`, res.status, data.reason || data.code || '');
  return data;
}

export const health = () => fetch(API_BASE + '/api/health').then(r => r.ok).catch(() => false);

export const startTranscription = payload =>
  request('/api/transcribe', { method: 'POST', body: payload });

export const jobStatus = jobId =>
  request(`/api/transcribe/status/${encodeURIComponent(jobId)}`);

export const chat = payload => request('/api/chat', { method: 'POST', body: payload });
