/* ============================================================
   STORE — real per-account state. Lessons, transcripts, glossary,
   reviews and drafts belong to the signed-in user and are saved in
   the account itself (Firestore, users/{uid}); localStorage is only
   the offline cache, so clearing the browser does not lose anything.
   ============================================================ */
import { GLOSSARY } from './data.js';
import { profileOf, getUser } from './auth.js';
import { STORE_PREFIX } from './config.js';
import { loadStudio, saveStudio } from './cloud.js';

/* Firestore caps one document at 1 MiB; keep headroom for the wrapper. */
const LIMIT = 900_000;
const SAVE_DELAY = 700;

const clone = v => JSON.parse(JSON.stringify(v));
const emit = detail => { try { window.dispatchEvent(new CustomEvent('akol:store', { detail })); } catch { /* no window */ } };

function defaults(user) {
  const profile = profileOf(user);
  return {
    user: profile,
    theme: 'light',
    fontSize: 1,
    lessons: [],
    transcripts: {},
    glossary: clone(GLOSSARY),
    settings: {
      model: 'accurate', language: 'he', punctuation: true, timestamps: true,
      speakers: true, autosave: true, glossaryId: 'torah', density: 'comfortable',
      defaultSpeed: 1, autoScroll: true
    },
    tourSeen: false,
    aiHistory: {},
    editorDrafts: {},
    reviews: {},
    comments: [],
    viewAs: 'owner',
    helpSeen: false,
    savedAt: 0
  };
}

/* One shape for both the local cache and the cloud document. */
function merge(saved, user) {
  const base = defaults(user);
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    ...saved,
    user: { ...base.user, ...(saved.user || {}), uid: base.user.uid, email: base.user.email || saved.user?.email },
    settings: { ...base.settings, ...(saved.settings || {}) },
    lessons: Array.isArray(saved.lessons) ? saved.lessons : [],
    transcripts: saved.transcripts && typeof saved.transcripts === 'object' ? saved.transcripts : {},
    glossary: Array.isArray(saved.glossary) && saved.glossary.length ? saved.glossary : base.glossary,
    comments: Array.isArray(saved.comments) ? saved.comments : [],
    savedAt: Number(saved.savedAt) || 0
  };
}

const keyFor = user => `${STORE_PREFIX}:${user?.uid || 'guest'}`;

function loadLocal(user) {
  try {
    const raw = localStorage.getItem(keyFor(user));
    return raw ? merge(JSON.parse(raw), user) : defaults(user);
  } catch {
    return defaults(user);
  }
}

export const store = {
  state: defaults(getUser()),
  limit: LIMIT,

  /* idle | syncing | saved | error */
  syncState: 'idle',
  lastError: null,
  lastSavedAt: 0,
  _timer: null,
  _pushing: false,
  _queued: false,
  _errorShown: false,

  init(user) {
    this._cancel();
    this.state = loadLocal(user);
    this.syncState = 'idle';
    this.lastError = null;
    this.lastSavedAt = this.state.savedAt || 0;
    return this.state;
  },

  /* every write: cache locally first, then push to the account shortly after */
  save({ silent = false, stamp = true } = {}) {
    if (stamp) this.state.savedAt = Date.now();
    try { localStorage.setItem(keyFor(getUser()), JSON.stringify(this.state)); } catch { /* cache full — the cloud copy is the real one */ }
    if (!silent) this._schedule();
  },

  update(mutator) {
    mutator(this.state);
    this.save();
    return this.state;
  },

  reset() {
    const user = getUser();
    this.state = defaults(user);
    this.state.savedAt = Date.now();
    try { localStorage.removeItem(keyFor(user)); } catch { /* ignore */ }
    this.save();
    return this.state;
  },

  lesson(id) {
    return this.state.lessons.find(l => l.id === id) || null;
  },

  transcript(id) {
    return this.state.transcripts[id] || null;
  },

  setTranscript(id, transcript) {
    this.state.transcripts[id] = transcript;
    this.save();
    return transcript;
  },

  addLesson(lesson, transcript) {
    this.state.lessons.unshift(lesson);
    if (transcript) this.state.transcripts[lesson.id] = transcript;
    this.save();
    return lesson;
  },

  removeLesson(id) {
    this.state.lessons = this.state.lessons.filter(l => l.id !== id);
    delete this.state.transcripts[id];
    delete this.state.editorDrafts[id];
    this.state.comments = (this.state.comments || []).filter(c => c.lessonId !== id);
    this.save();
  },

  addTerm(term) {
    this.state.glossary.unshift(term);
    this.save();
  },

  removeTerm(id) {
    this.state.glossary = this.state.glossary.filter(t => t.id !== id);
    this.save();
  },

  /* lessons that actually have a transcript, newest first */
  transcribed() {
    return this.state.lessons.filter(l => this.state.transcripts[l.id]);
  },

  /* ---------------- cloud ---------------- */

  bytes() {
    try { return new TextEncoder().encode(JSON.stringify(this.state)).length; } catch { return 0; }
  },

  _cancel() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
  },

  _schedule() {
    this._cancel();
    this._timer = setTimeout(() => { this._timer = null; this.push(); }, SAVE_DELAY);
  },

  /* send the current state to the account's document */
  async push() {
    const user = getUser();
    if (!user) return { ok: false };
    this._cancel();
    if (this._pushing) { this._queued = true; return { ok: false, error: 'busy' }; }
    if (!this.state.savedAt) this.state.savedAt = Date.now();
    const size = this.bytes();
    if (size > LIMIT) {
      this.syncState = 'error';
      this.lastError = 'size';
      emit({ type: 'push-error', error: 'size', size, limit: LIMIT });
      return { ok: false, error: 'size' };
    }
    this._pushing = true;
    this.syncState = 'syncing';
    try {
      await saveStudio(user.uid, this.state, this.state.savedAt);
      this.syncState = 'saved';
      this.lastError = null;
      this.lastSavedAt = this.state.savedAt;
      this._errorShown = false;
      emit({ type: 'pushed', at: this.lastSavedAt, size });
      return { ok: true };
    } catch (err) {
      this.syncState = 'error';
      this.lastError = err?.code || 'network';
      emit({ type: 'push-error', error: this.lastError, size });
      return { ok: false, error: this.lastError };
    } finally {
      this._pushing = false;
      if (this._queued) { this._queued = false; setTimeout(() => this.push(), 0); }
    }
  },

  flush() {
    this._cancel();
    return this.push();
  },

  /* load the account's copy; adopt it when this device does not have anything newer */
  async sync() {
    const user = getUser();
    if (!user || !user.uid) return false;
    this.syncState = 'syncing';
    emit({ type: 'syncing' });
    try {
      const remote = await loadStudio(user.uid);
      const remoteAt = remote?.savedAt || 0;
      const localAt = this.state.savedAt || 0;
      /* the account wins unless this device has edits the account has not seen */
      if (remote && remoteAt >= localAt) {
        this.state = merge(remote.state, user);
        this.state.savedAt = remoteAt;
        this.save({ silent: true, stamp: false });
        this.syncState = 'saved';
        this.lastSavedAt = remoteAt;
        this.lastError = null;
        if (remoteAt > localAt) emit({ type: 'remote-applied', at: remoteAt });
        return remoteAt > localAt;
      }
      const res = await this.push();
      if (!res.ok && res.error && res.error !== 'busy') emit({ type: 'sync-error', error: res.error });
      return false;
    } catch (err) {
      this.syncState = 'error';
      this.lastError = err?.code || 'network';
      emit({ type: 'sync-error', error: this.lastError });
      return false;
    }
  }
};

export const ROLES = {
  owner: { label: 'בעלים', canEdit: true, canComment: true, canDelete: true },
  editor: { label: 'מגיה', canEdit: true, canComment: true, canDelete: false },
  viewer: { label: 'צופה', canEdit: false, canComment: false, canDelete: false }
};

export function role() {
  return ROLES[store.state.viewAs] || ROLES.owner;
}
export function canEdit() { return role().canEdit; }
export function canComment() { return role().canComment; }

export function uid(prefix = 'x') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function slugWords(s) {
  return s.split(/\s+/).filter(Boolean).length;
}
