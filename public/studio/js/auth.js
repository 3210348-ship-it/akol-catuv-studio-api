/* ============================================================
   AUTH — real Firebase Authentication (the live studio project).
   Email + password accounts, password reset and Google sign-in.
   ============================================================ */
import { FIREBASE_CONFIG } from './config.js';

const V = 'https://www.gstatic.com/firebasejs/10.8.1';

const [
  { initializeApp },
  fbAuth
] = await Promise.all([
  import(`${V}/firebase-app.js`),
  import(`${V}/firebase-auth.js`)
]);

const {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail,
  signOut: fbSignOut, GoogleAuthProvider, signInWithPopup,
  updateProfile, browserPopupRedirectResolver, setPersistence,
  browserLocalPersistence
} = fbAuth;

export const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});

let current = null;
let firstResolved = false;
const readyWaiters = [];
const listeners = new Set();

onAuthStateChanged(auth, user => {
  current = user;
  if (!firstResolved) {
    firstResolved = true;
    readyWaiters.splice(0).forEach(fn => fn());
  }
  listeners.forEach(cb => { try { cb(user); } catch (e) { console.error(e); } });
});

export const ready = () => firstResolved
  ? Promise.resolve()
  : new Promise(resolve => readyWaiters.push(resolve));

export const getUser = () => current;

export function watch(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/* Profile used across the UI. Stored name/role in the store can override. */
export function profileOf(user) {
  if (!user) return { uid: null, name: 'אורח', email: '', initials: 'א', role: '' };
  const name = user.displayName || (user.email ? user.email.split('@')[0] : 'משתמש');
  const clean = name.replace(/^(הרב|הרבנית|ד"ר)\s+/, '');
  const initials = clean.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('') || 'א';
  return { uid: user.uid, name, email: user.email || '', initials, role: 'מכון מים חיים · צוות תוכן' };
}

export async function idToken(forceRefresh = false) {
  const u = auth.currentUser;
  if (!u) return null;
  return u.getIdToken(forceRefresh);
}

export async function signIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signUp(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name && name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
    await cred.user.reload().catch(() => {});
  }
  return auth.currentUser;
}

export async function resetPassword(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  return cred.user;
}

export async function signOutUser() {
  await fbSignOut(auth);
}

export async function updateDisplayName(name) {
  if (!auth.currentUser) return;
  await updateProfile(auth.currentUser, { displayName: name });
  await auth.currentUser.reload().catch(() => {});
}

/* Hebrew messages for the errors people actually hit. */
export function authError(code, message = '') {
  const map = {
    'auth/invalid-email': 'כתובת הדוא״ל אינה תקינה.',
    'auth/missing-password': 'יש להזין סיסמה.',
    'auth/weak-password': 'הסיסמה קצרה מדי — לפחות 6 תווים.',
    'auth/email-already-in-use': 'כתובת הדוא״ל הזו כבר רשומה. אפשר להתחבר איתה.',
    'auth/user-not-found': 'לא נמצא חשבון עם הכתובת הזו.',
    'auth/wrong-password': 'הסיסמה שגויה.',
    'auth/invalid-credential': 'הדוא״ל או הסיסמה שגויים.',
    'auth/too-many-requests': 'יותר מדי נסיונות. נסו שוב בעוד כמה דקות.',
    'auth/network-request-failed': 'אין חיבור לרשת. בדקו את האינטרנט ונסו שוב.',
    'auth/popup-closed-by-user': 'חלון הכניסה של Google נסגר לפני הסיום.',
    'auth/popup-blocked': 'הדפדפן חסם את חלון הכניסה. אפשרו חלונות קופצים ונסו שוב.',
    'auth/unauthorized-domain': 'הדומיין הזה עדיין לא מורשה בפרויקט Firebase. יש להוסיף אותו ב-Authentication → Settings → Authorized domains.',
    'auth/operation-not-allowed': 'שיטת הכניסה הזו אינה מופעלת בפרויקט Firebase.'
  };
  return map[code] || message || 'ההתחברות נכשלה. נסו שוב.';
}
