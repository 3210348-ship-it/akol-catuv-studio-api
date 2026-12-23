/* ============================================================
   CLOUD — the account's lessons and transcripts live in Firebase
   Firestore, in the signed-in person's own document: users/{uid}.
   The project's security rules already allow each user exactly that
   document, so the browser talks to Firestore directly with the
   Firebase ID token — no server, no key, no extra service (free plan).
   ============================================================ */
import { app } from './auth.js';

const V = 'https://www.gstatic.com/firebasejs/10.8.1';
const { getFirestore, doc, getDoc, setDoc, deleteField } = await import(`${V}/firebase-firestore.js`);

const db = getFirestore(app);
const refFor = uid => doc(db, 'users', String(uid));

/* Our payload lives in one field so that anything else the account's
   document may hold (profile bits from the live site) is left untouched. */
const FIELD = 'hakolStudio';
const STAMP = 'hakolStudioAt';

export async function loadStudio(uid) {
  const snap = await getDoc(refFor(uid));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  const state = data[FIELD];
  if (!state || typeof state !== 'object') return null;
  return { state, savedAt: Number(data[STAMP] || state.savedAt || 0) };
}

export async function saveStudio(uid, state, savedAt) {
  await setDoc(refFor(uid), { [FIELD]: state, [STAMP]: savedAt }, { merge: true });
}

export async function clearStudio(uid) {
  await setDoc(refFor(uid), { [FIELD]: deleteField(), [STAMP]: Date.now() }, { merge: true });
}
