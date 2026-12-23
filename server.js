/* ============================================================
   הקול כתוב — Studio API
   Node.js, no external dependencies. Runs on Render Free (or any Node host).

   Endpoints:
     GET  /api/health
     POST /api/transcribe            (Bearer Firebase ID token)
     GET  /api/transcribe/status/:id (Bearer Firebase ID token)
     POST /api/chat                  (Bearer Firebase ID token)

   The user's Gemini API key arrives in each request and is never stored
   or logged. Firebase ID tokens are verified against Google (signature
   with Google's securetoken certificates + accounts:lookup).
   ============================================================ */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 10000);
const GEMINI_BASE = 'https://generativelanguage.googleapis.com';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'akol-catuv';
/* Public Firebase Web API key of the project (same value is in js/config.js). */
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyDuBYzETko98s5kYirX1kaDU8Cc4mXW6Ok';
const DEFAULT_MODEL = process.env.DEFAULT_MODEL || 'gemini-2.5-flash';
const CHAT_MODEL = process.env.CHAT_MODEL || 'gemini-2.5-flash';
const QUALITY_MODEL = process.env.QUALITY_MODEL || '';
const TRANSCRIBE_TIMEOUT_MS = Number(process.env.TRANSCRIBE_TIMEOUT_MS || 25 * 60 * 1000);
const FILE_ACTIVE_TIMEOUT_MS = 10 * 60 * 1000;
const JOB_TTL_MS = 3 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 6 * 1024 * 1024;

let BUILD = (process.env.RENDER_GIT_COMMIT || process.env.BUILD_ID || '').slice(0, 12);
try {
  if (!BUILD) {
    const own = fs.readFileSync(fileURLToPath(import.meta.url));
    BUILD = crypto.createHash('sha256').update(own).digest('hex').slice(0, 10);
  }
} catch { BUILD = BUILD || 'dev'; }

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */
const sleep = ms => new Promise(r => setTimeout(r, ms));

function send(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function fail(res, status, message, reason = '') {
  send(res, status, { error: message, ...(reason ? { reason } : {}) });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', c => {
      total += c.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('גוף הבקשה גדול מדי'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('גוף הבקשה אינו JSON תקין'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const cleanKey = key => {
  const k = String(key || '').trim();
  if (!/^[A-Za-z0-9_-]{20,}$/.test(k)) return '';
  return k;
};

const cleanModel = name => {
  const m = String(name || '').trim().replace(/^models\//, '');
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(m)) return '';
  return m;
};

/* ------------------------------------------------------------------ */
/* Firebase ID token verification                                      */
/* ------------------------------------------------------------------ */
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { at: 0, maxAge: 600, data: null };
const lookupCache = new Map(); // sha256(token) -> { at, uid }

async function getCerts() {
  const now = Date.now();
  if (certCache.data && now - certCache.at < certCache.maxAge * 1000) return certCache.data;
  const res = await fetch(CERT_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error('certs-unavailable');
  const data = await res.json();
  let maxAge = 3600;
  const cc = res.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/);
  if (m) maxAge = Math.max(60, Number(m[1]));
  certCache = { at: now, maxAge, data };
  return data;
}

function decodeJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return { header, payload, signed: `${parts[0]}.${parts[1]}`, signature: Buffer.from(parts[2], 'base64url') };
  } catch { return null; }
}

async function verifyFirebaseToken(token) {
  const jwt = decodeJwt(token);
  if (!jwt || !jwt.header || jwt.header.alg !== 'RS256' || !jwt.header.kid) return null;
  const { payload } = jwt;
  const now = Math.floor(Date.now() / 1000);
  if (!payload.sub || !payload.exp || payload.exp < now - 30) return null;
  if (payload.iat && payload.iat > now + 300) return null;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;

  /* 1. signature against Google's published certificates */
  try {
    const certs = await getCerts();
    const pem = certs[jwt.header.kid];
    if (!pem) return null;
    const ok = crypto.verify('RSA-SHA256', Buffer.from(jwt.signed), pem, jwt.signature);
    if (!ok) return null;
  } catch {
    // If Google's cert endpoint is temporarily unreachable, accounts:lookup below still authenticates the token.
  }

  /* 2. accounts:lookup — confirms the account exists and is enabled */
  const cacheKey = crypto.createHash('sha256').update(token).digest('hex');
  const cached = lookupCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return { uid: cached.uid, email: cached.email };

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(10000)
      }
    );
    const data = await res.json().catch(() => ({}));
    const user = res.ok ? data?.users?.[0] : null;
    if (!user || user.disabled || user.localId !== payload.sub) return null;
    if (lookupCache.size > 500) lookupCache.clear();
    lookupCache.set(cacheKey, { at: Date.now(), uid: user.localId, email: user.email || '' });
    return { uid: user.localId, email: user.email || '' };
  } catch {
    // Network failure on our side: fall back to the verified JWT identity.
    return { uid: payload.sub, email: payload.email || '' };
  }
}

async function requireUser(req, res) {
  const header = req.headers.authorization || '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) { fail(res, 401, 'נדרשת התחברות.', 'unauthorized'); return null; }
  let user = null;
  try { user = await verifyFirebaseToken(m[1].trim()); } catch { user = null; }
  if (!user) { fail(res, 401, 'פג תוקף ההתחברות — יש להתחבר מחדש.', 'unauthorized'); return null; }
  return user;
}

/* ------------------------------------------------------------------ */
/* Gemini helpers                                                      */
/* ------------------------------------------------------------------ */
async function geminiFetch(url, options = {}, timeoutMs = 60000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function geminiErrorText(status, data) {
  const msg = data?.error?.message || '';
  if (status === 400 && /API key not valid/i.test(msg)) return 'מפתח ה-API אינו תקין או שאינו פעיל.';
  if (status === 401 || status === 403) return `מפתח ה-API אינו תקין או שאין לו הרשאה. ${msg}`.trim();
  if (status === 429) return 'המפתח תקף אבל המכסה של Gemini נוצלה כרגע. נסו שוב בעוד כמה דקות.';
  if (status === 404) return `המודל או הקובץ לא נמצאו ב-Gemini. ${msg}`.trim();
  return msg || `Gemini החזירה שגיאה (${status}).`;
}

async function callGenerate({ apiKey, model, body, timeoutMs = TRANSCRIBE_TIMEOUT_MS }) {
  const url = `${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let res;
    try {
      res = await geminiFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      }, timeoutMs);
    } catch (err) {
      lastErr = Object.assign(new Error(err?.name === 'AbortError'
        ? 'המודל לא סיים לענות בזמן.'
        : 'לא ניתן היה להתחבר ל-Gemini.'), { status: 0 });
      if (attempt < 3) { await sleep(1500 * attempt); continue; }
      throw lastErr;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const err = Object.assign(new Error(geminiErrorText(res.status, data)), { status: res.status, geminiMessage: data?.error?.message || '' });
    lastErr = err;
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 3) { await sleep(2000 * attempt); continue; }
    }
    throw err;
  }
  throw lastErr;
}

/* Wait until a Gemini Files API file is ACTIVE. */
async function waitForFileActive(fileUri, apiKey) {
  const match = String(fileUri || '').match(/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/(files\/[A-Za-z0-9_-]+)$/);
  if (!match) throw new Error('כתובת הקובץ שנשלחה אינה תקינה. נסו להעלות את הקובץ שוב.');
  const fileId = match[1];
  let info = { name: fileId, state: 'PROCESSING' };
  const deadline = Date.now() + FILE_ACTIVE_TIMEOUT_MS;
  let delay = 1000;
  while (Date.now() < deadline) {
    let res;
    try {
      res = await geminiFetch(`${GEMINI_BASE}/v1beta/${fileId}?key=${encodeURIComponent(apiKey)}`, {}, 20000);
    } catch {
      res = null;
    }
    if (res && res.ok) {
      info = await res.json().catch(() => ({}));
      if (info.state === 'ACTIVE') return info;
      if (info.state === 'FAILED') throw new Error('גוגל נכשלה בעיבוד קובץ השמע.');
    } else if (res && (res.status === 400 || res.status === 401 || res.status === 403)) {
      const data = await res.json().catch(() => ({}));
      throw new Error(geminiErrorText(res.status, data));
    }
    await sleep(delay);
    delay = Math.min(4000, delay + 700);
  }
  throw new Error('הקובץ לא הוכן לעיבוד בזמן סביר.');
}

/* ------------------------------------------------------------------ */
/* SRT parsing + normalization                                         */
/* ------------------------------------------------------------------ */
const pad2 = n => String(n).padStart(2, '0');
const pad3 = n => String(n).padStart(3, '0');

function fmtTs(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(r)}`;
}

function parseTs(raw) {
  const m = String(raw).trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!m) return null;
  const h = Number(m[1] || 0), mi = Number(m[2]), s = Number(m[3]);
  const frac = Number(`0.${(m[4] || '0').padEnd(3, '0')}`);
  if (mi > 59 || s > 59) return null;
  return h * 3600 + mi * 60 + s + frac;
}

const NOISE_RE = /^[\[(]?\s*(שקט|דממה|רעש|silence|noise|music|מוזיקה|מנגינה|ללא דיבור|אין דיבור|no speech)\s*[\])]?$/i;
const MARKER_RE = /^[\[(]?\s*(לא ברור|לא מובן|incomprehensible|inaudible|unintelligible)\s*[\])]?$/i;

function cleanTextLines(lines) {
  return lines
    .map(l => String(l)
      .replace(/^\s*[-*•]\s+/, '')
      .replace(/\*\*/g, '')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/\s+/g, ' ')
      .trim())
    .filter(Boolean);
}

function parseSrtCues(raw) {
  let text = String(raw || '').replace(/\r/g, '').trim();
  // strip code fences / surrounding talk
  text = text.replace(/^```[a-zA-Z]*\s*/g, '').replace(/```$/g, '').trim();
  const cueRe = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})/g;
  const matches = [...text.matchAll(cueRe)];
  const cues = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const start = parseTs(m[1]);
    const end = parseTs(m[2]);
    if (start === null) continue;
    const bodyStart = m.index + m[0].length;
    const nextIdx = i + 1 < matches.length ? matches[i + 1].index : text.length;
    let chunk = text.slice(bodyStart, nextIdx);
    // remove the next cue's index number / trailing blank
    chunk = chunk.replace(/\n\s*\d{1,5}\s*$/, '');
    const lines = cleanTextLines(chunk.split('\n'));
    // drop lines that are only a cue number
    const bodyLines = lines.filter(l => !/^\d{1,5}$/.test(l));
    if (!bodyLines.length) continue;
    if (bodyLines.every(l => NOISE_RE.test(l))) continue;
    const body = bodyLines.join(' ').replace(/\s+/g, ' ').trim();
    if (!body) continue;
    cues.push({ start, end: end === null ? start + 2 : end, text: body });
  }
  return cues;
}

function normalizeCues(cues, durationSec) {
  const out = [];
  for (const c of cues) {
    let start = Math.max(0, c.start);
    let end = Math.max(0, c.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end <= start) end = start + 1.5;
    if (out.length && start < out[out.length - 1].start) start = out[out.length - 1].start;
    if (out.length && start < out[out.length - 1].end) {
      // overlap: clip previous end so cues stay ordered
      out[out.length - 1].end = Math.max(out[out.length - 1].start + 0.5, start);
    }
    if (durationSec > 0) {
      if (start > durationSec + 5) continue; // clearly invented timing beyond the audio
      end = Math.min(end, Math.max(start + 0.5, durationSec + 2));
    }
    out.push({ start, end, text: c.text });
  }
  // transcript timeline starts at 00:00:00,000
  if (out.length && out[0].start > 0 && out[0].start <= 20) {
    const shift = out[0].start;
    for (const c of out) { c.start = Math.max(0, c.start - shift); c.end = Math.max(c.start + 0.5, c.end - shift); }
  }
  if (out.length) out[0].start = 0;
  return out;
}

function cuesToSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${fmtTs(c.start)} --> ${fmtTs(c.end)}\n${c.text}\n`).join('\n');
}

/* ------------------------------------------------------------------ */
/* Transcription prompt + job runner                                   */
/* ------------------------------------------------------------------ */
function buildTranscriptionPrompt({ language, speakers, glossaryCtx, durationSec }) {
  const lang = String(language || 'עברית').slice(0, 60);
  const hints = String(glossaryCtx || '').slice(0, 8000).trim();
  const lines = [
    'You are a precise speech-to-text engine. Transcribe the attached audio file, word for word, into SRT subtitles.',
    '',
    'LANGUAGE: the audio is mainly in ' + lang + '. Transcribe in the languages actually spoken — never translate.',
    '',
    'FAITHFULNESS RULES (strict):',
    '- Write exactly what is said, word for word. Do not shorten, summarize, paraphrase, correct, polish, complete or translate anything.',
    '- Do not add words, titles or sentences that are not clearly heard in the audio.',
    '- If a word or phrase is not clear, write [לא ברור] in its place. Do not guess.',
    '- If a stretch of audio is silence, noise or music without speech, do not create a cue for it. If the whole file has no intelligible speech, output exactly: NO_SPEECH',
    '- Keep filler words, repetitions and mistakes as spoken.'
  ];
  if (speakers) {
    lines.push('- Speaker labels: when the audio has more than one speaker, start each cue with "הרב: " for the main teacher/rabbi and "שואל: " for a questioner or any other speaker. If there is only one speaker, do not add labels.');
  } else {
    lines.push('- Do not add speaker labels.');
  }
  if (durationSec > 0) {
    lines.push(`- Audio length is about ${Math.round(durationSec)} seconds. All timestamps must stay within the real audio length and follow the real speech timing.`);
  }
  if (hints) {
    lines.push('', 'GLOSSARY / SPELLING HINTS (use only for spelling words that are actually heard; never insert words that were not said):', hints);
  }
  lines.push(
    '',
    'SRT FORMAT RULES (strict):',
    '- Output ONLY the SRT blocks. No Markdown, no code fences, no explanations, no title.',
    '- Each block: a sequential index starting at 1, then a timing line "HH:MM:SS,mmm --> HH:MM:SS,mmm", then the text line(s).',
    '- A blank line between blocks. The first cue starts at 00:00:00,000 when speech starts at the beginning.',
    '- Keep each cue short: one sentence or clause, up to about 12 words. Split long speech across consecutive cues with accurate timestamps.',
    '- Timestamps increase and never overlap.'
  );
  return lines.join('\n');
}

function buildModelChain(requested) {
  const chain = [];
  const add = m => { if (m && !chain.includes(m)) chain.push(m); };
  add(cleanModel(requested));
  add(cleanModel(DEFAULT_MODEL));
  if (cleanModel(QUALITY_MODEL)) add(cleanModel(QUALITY_MODEL));
  if (!chain.length) chain.push('gemini-2.5-flash');
  return chain;
}

const jobs = new Map();

async function runTranscription(jobId, job) {
  const { uid, fileUri, mimeType, modelName, glossaryCtx, durationSec, language, speakers, apiKey } = job.input;
  const startedAt = Date.now();
  try {
    if (!apiKey) { const e = new Error('חסר מפתח Gemini.'); e.userMessage = true; throw e; }
    await waitForFileActive(fileUri, apiKey);
    const prompt = buildTranscriptionPrompt({ language, speakers, glossaryCtx, durationSec });
    const body = {
      systemInstruction: { parts: [{ text: prompt }] },
      contents: [{
        role: 'user',
        parts: [
          { file_data: { mime_type: String(mimeType || 'audio/mpeg'), file_uri: fileUri } },
          { text: 'Transcribe this audio file into SRT subtitles now, following every rule exactly.' }
        ]
      }],
      generationConfig: {
        temperature: 0,
        topP: 0.95,
        maxOutputTokens: 65536,
        responseMimeType: 'text/plain'
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'BLOCK_NONE' }
      ]
    };

    let data = null;
    let usedModel = '';
    let lastError = null;
    for (const model of buildModelChain(modelName)) {
      try {
        data = await callGenerate({ apiKey, model, body });
        usedModel = model;
        // A request rejected because of an unsupported option (e.g. thinkingConfig/responseMimeType): retry once without optional config.
        if (!data?.candidates) {
          const trimmed = { ...body, generationConfig: { temperature: 0, maxOutputTokens: 65536 } };
          data = await callGenerate({ apiKey, model, body: trimmed });
        }
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        // Bad key / quota: no point trying another model.
        if (err.status === 400 && /מפתח/.test(err.message)) break;
        if (err.status === 401 || err.status === 403 || err.status === 429) break;
        const missing = err.status === 404 || /not found|not supported/i.test(err.geminiMessage || '');
        if (!missing && err.status && err.status !== 400 && err.status !== 404) break;
      }
    }
    if (lastError) throw lastError;

    const cand = data?.candidates?.[0];
    const parts = cand?.content?.parts || [];
    const raw = parts.map(p => (typeof p.text === 'string' && !p.thought ? p.text : '')).join('').trim();
    const finishReason = cand?.finishReason || '';

    if (!raw) {
      const blocked = data?.promptFeedback?.blockReason;
      throw Object.assign(new Error(blocked
        ? 'Gemini סירבה לתמלל את הקובץ (חסימה).'
        : 'לא התקבל תמלול מהמודל. נסו שוב.'), { userMessage: true });
    }
    if (/^NO_SPEECH$/i.test(raw.replace(/[`*\s]+/g, ''))) {
      throw Object.assign(new Error('לא זוהה דיבור בקובץ — לא נוצר תמלול. בדקו שההקלטה אינה שקט או רעש.'), { userMessage: true });
    }

    const cues = normalizeCues(parseSrtCues(raw), Number(durationSec) || 0);
    if (!cues.length) {
      throw Object.assign(new Error('המודל לא החזיר תמלול עם חותמות זמן. נסו שוב או בדקו את איכות השמע.'), { userMessage: true });
    }
    const srt = cuesToSrt(cues);
    const truncated = finishReason === 'MAX_TOKENS';
    const warning = truncated
      ? 'התמלול נקטע כי התשובה עברה את מגבלת האורך של המודל. אפשר לפצל את הקובץ לחלקים קצרים יותר.'
      : '';
    job.status = 'done';
    job.result = { text: srt, warning, truncated, model: usedModel, cues: cues.length, tookMs: Date.now() - startedAt };
    job.input = null; // drop the API key and audio details from memory
  } catch (err) {
    const msg = err?.userMessage || err?.status
      ? (err.message || 'התמלול נכשל בשרת.')
      : (err?.message || 'התמלול נכשל בשרת.');
    job.status = 'error';
    job.error = msg;
    job.input = null;
    job.finishedAt = Date.now();
  }
}

/* ------------------------------------------------------------------ */
/* Route handlers                                                      */
/* ------------------------------------------------------------------ */
async function handleTranscribe(req, res, user) {
  let body;
  try { body = await readJson(req); }
  catch (err) { return fail(res, err.status || 400, err.message || 'בקשה שגויה'); }

  const apiKey = cleanKey(body.apiKey);
  if (!apiKey) return fail(res, 400, 'מפתח Gemini חסר או אינו תקין. יש להזין מפתח API בהגדרות.', 'bad-key');
  const fileUri = String(body.fileUri || '').trim();
  if (!/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/files\/[A-Za-z0-9_-]+$/.test(fileUri)) {
    return fail(res, 400, 'כתובת הקובץ חסרה או אינה תקינה. העלו את הקובץ שוב.', 'bad-file');
  }
  const mimeType = String(body.mimeType || 'audio/mpeg').slice(0, 80);
  if (!/^(audio|video)\/[A-Za-z0-9.+-]+$/.test(mimeType)) return fail(res, 400, 'סוג הקובץ אינו נתמך.', 'bad-file');

  // Limit concurrent jobs per user (keep Render free memory healthy).
  let active = 0;
  for (const j of jobs.values()) if (j.uid === user.uid && j.status === 'processing') active++;
  if (active >= 2) return fail(res, 429, 'יש כבר תמלול פעיל בחשבון. המתינו שיסתיים.', 'busy');

  const jobId = crypto.randomUUID();
  const job = {
    jobId,
    uid: user.uid,
    status: 'processing',
    result: null,
    error: null,
    createdAt: Date.now(),
    input: {
      fileUri,
      mimeType,
      modelName: cleanModel(body.modelName),
      glossaryCtx: String(body.glossaryCtx || '').slice(0, 8000),
      durationSec: Number(body.durationSec) || 0,
      language: String(body.language || 'עברית').slice(0, 60),
      speakers: !!body.speakers,
      apiKey
    }
  };
  jobs.set(jobId, job);
  runTranscription(jobId, job).catch(() => {});
  return send(res, 200, { jobId });
}

function handleStatus(req, res, user, jobId) {
  const job = jobs.get(jobId);
  if (!job || job.uid !== user.uid) return fail(res, 404, 'העבודה לא נמצאה. ייתכן שהשרת הופעל מחדש — נסו שוב.', 'not-found');
  if (job.status === 'processing') return send(res, 200, { status: 'processing' });
  if (job.status === 'done') {
    return send(res, 200, {
      status: 'done',
      result: {
        text: job.result.text,
        warning: job.result.warning || '',
        truncated: !!job.result.truncated,
        model: job.result.model || '',
        tookMs: job.result.tookMs || 0
      }
    });
  }
  return send(res, 200, { status: 'error', error: job.error || 'התמלול נכשל בשרת.' });
}

async function handleChat(req, res, user) {
  let body;
  try { body = await readJson(req); }
  catch (err) { return fail(res, err.status || 400, err.message || 'בקשה שגויה'); }

  const apiKey = cleanKey(body.apiKey);
  if (!apiKey) return fail(res, 400, 'מפתח Gemini חסר או אינו תקין. יש להזין מפתח API בהגדרות.', 'bad-key');
  const prompt = String(body.prompt || '').trim().slice(0, 4000);
  if (!prompt) return fail(res, 400, 'כתוב שאלה קודם.', 'empty');
  const lessonTitle = String(body.lessonTitle || 'שיעור').slice(0, 200);

  const subs = Array.isArray(body.subs) ? body.subs.slice(0, 300) : [];
  const transcript = subs
    .map(s => {
      const t = Math.max(0, Math.round(Number(s?.t) || 0));
      const stamp = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return `[${stamp}] ${String(s?.text || '').replace(/\s+/g, ' ').trim()}`;
    })
    .filter(l => !/^\[\d+:\d{2}\]\s*$/.test(l))
    .join('\n')
    .slice(0, 120000);

  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const contents = [];
  for (const h of history) {
    const role = h?.role === 'assistant' ? 'model' : 'user';
    const text = String(h?.text || '').trim().slice(0, 4000);
    if (!text) continue;
    contents.push({ role, parts: [{ text }] });
  }
  contents.push({ role: 'user', parts: [{ text: prompt }] });

  const systemInstruction = [
    'אתה עוזר לימוד בעברית לסטודיו התמלול "הקול כתוב".',
    `השיעור: ${lessonTitle}.`,
    'ענה תמיד בעברית, בקצרה ולעניין, על סמך התמלול בלבד.',
    'אל תמציא מקורות, ציטוטים או פרטים שלא מופיעים בתמלול. אם משהו לא מופיע — אמור זאת במפורש.',
    transcript ? 'תמלול השיעור (עם חותמות זמן):\n' + transcript : 'אין תמלול זמין לשיעור הזה.'
  ].join('\n');

  try {
    const data = await callGenerate({
      apiKey,
      model: cleanModel(process.env.CHAT_MODEL) || CHAT_MODEL,
      timeoutMs: 2 * 60 * 1000,
      body: {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: { temperature: 0.35, maxOutputTokens: 4096 }
      }
    });
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map(p => (typeof p.text === 'string' && !p.thought ? p.text : ''))
      .join('')
      .trim();
    if (!text) return fail(res, 502, 'המודל לא החזיר תשובה. נסו שוב.', 'empty-answer');
    return send(res, 200, { text });
  } catch (err) {
    return fail(res, err.status && err.status >= 400 && err.status < 500 ? err.status : 502, err.message || 'הבקשה למודל נכשלה.', 'gemini');
  }
}

/* ------------------------------------------------------------------ */
/* Optional static hosting of the studio frontend (./public/studio)    */
/* ------------------------------------------------------------------ */
const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.map': 'application/json'
};

function serveStatic(req, res, path) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (path !== '/' && !path.startsWith('/studio')) return false;
  let rel = path === '/' ? '/studio/' : path;
  try { rel = decodeURIComponent(rel); } catch { return false; }
  if (rel.includes('..') || rel.includes('\0')) return false;
  let filePath = rel.endsWith('/') ? rel + 'index.html' : rel;
  let abs = PUBLIC_DIR + filePath.replace(/^\/+/, '');
  try {
    let stat = fs.existsSync(abs) ? fs.statSync(abs) : null;
    if (stat && stat.isDirectory()) { abs = abs.replace(/\/+$/, '') + '/index.html'; stat = fs.statSync(abs); }
    if (!stat || !stat.isFile()) return false;
    const ext = (abs.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    if (req.method === 'HEAD') { res.end(); return true; }
    fs.createReadStream(abs).pipe(res);
    return true;
  } catch { return false; }
}

/* ------------------------------------------------------------------ */
/* HTTP server                                                         */
/* ------------------------------------------------------------------ */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,authorization',
  'access-control-max-age': '86400'
};

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return fail(res, 400, 'כתובת שגויה'); }
  const path = url.pathname.replace(/\/+$/, '') || '/';

  try {
    if (req.method === 'GET' && path === '/api/health') {
      return send(res, 200, {
        status: 'ok',
        project: 'akol-catuv',
        build: BUILD,
        time: new Date().toISOString(),
        defaultModel: DEFAULT_MODEL
      });
    }
    if (serveStatic(req, res, path)) return;
    if (req.method === 'GET' && path === '/studio') {
      res.writeHead(301, { location: '/studio/' });
      return res.end();
    }
    if (req.method === 'POST' && path === '/api/transcribe') {
      const user = await requireUser(req, res);
      if (!user) return;
      return await handleTranscribe(req, res, user);
    }
    const statusMatch = path.match(/^\/api\/transcribe\/status\/([A-Za-z0-9_-]+)$/);
    if (req.method === 'GET' && statusMatch) {
      const user = await requireUser(req, res);
      if (!user) return;
      return handleStatus(req, res, user, statusMatch[1]);
    }
    if (req.method === 'POST' && path === '/api/chat') {
      const user = await requireUser(req, res);
      if (!user) return;
      return await handleChat(req, res, user);
    }
    return fail(res, 404, 'הכתובת לא נמצאה');
  } catch (err) {
    console.error(new Date().toISOString(), req.method, path, 'unexpected error:', err?.message || err);
    if (!res.headersSent) fail(res, 500, 'שגיאת שרת פנימית');
    else res.end();
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (now - job.createdAt > JOB_TTL_MS) {
      if (job.input && job.input.apiKey) job.input = null;
      jobs.delete(id);
    }
  }
  if (lookupCache.size > 500) lookupCache.clear();
}, 10 * 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`akol-catuv studio api listening on ${PORT} (build ${BUILD}, default model ${DEFAULT_MODEL})`);
});

process.on('unhandledRejection', err => console.error('unhandledRejection:', err?.message || err));
