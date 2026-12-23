import { icon, logoSvg } from '../icons.js';
import { navigate } from '../router.js';
import { $, toast } from '../ui.js';
import { signIn, signUp, resetPassword, signInWithGoogle, authError, getUser } from '../auth.js';
import { store } from '../store.js';

const view = { mode: 'signin', busy: false, error: '' };

export function render() {
  const signup = view.mode === 'signup';
  return `
  <div class="auth">
    <section class="auth__hero" aria-label="הקול כתוב">
      <div class="auth__brand">
        ${logoSvg(42)}
        <div class="brand__text">
          <div class="brand__name">הקול כתוב</div>
          <div class="brand__sub">Premium Editorial AI</div>
        </div>
      </div>
      <div class="auth__mark">${logoSvg(420, '#B99A61')}</div>

      <div class="auth__quote">
        <div class="eyebrow" style="color:#D9C79A">אולפן תמלול תורני</div>
        <blockquote style="margin-top:14px">הקול נשמע פעם אחת.<br>הטקסט נשאר <em>לדורות</em>.</blockquote>
        <p>מעלים קובץ שמע, מתמללים בעברית תורנית, עורכים ומאמתים — ומייצאים טקסט מדויק.</p>
        <div class="auth__hero-foot">
          <div class="auth__stat"><b>2</b><span>שלבי תמלול</span></div>
          <div class="auth__stat"><b>SRT</b><span>חותמות זמן אמיתיות</span></div>
          <div class="auth__stat"><b>Gemini</b><span>מודל התמלול</span></div>
        </div>
      </div>
    </section>

    <section class="auth__panel">
      <div class="auth__card">
        <div class="auth__panel-head">
          ${logoSvg(34)}
          <div class="brand__name" style="font-family:var(--font-display);font-size:var(--fs-18)">הקול כתוב</div>
        </div>
        <h1 class="auth__hello">${signup ? 'פתיחת חשבון באולפן' : 'ברוכים השבים לאולפן'}</h1>
        <p class="auth__sub">${signup
          ? 'החשבון נשמר בפרויקט Firebase של המערכת. השיעורים יישמרו בחשבון הזה בדפדפן.'
          : 'כניסה עם החשבון שלך. השיעורים, המילון וההעדפות ייפתחו איתך.'}</p>

        ${view.error ? `<div class="auth-error" role="alert">${icon('alert', 16)}<span>${view.error}</span></div>` : ''}

        <form class="auth__form" id="loginForm" novalidate>
          ${signup ? `<div class="field">
            <label class="field__label" for="name">שם מלא</label>
            <input class="input" id="name" name="name" type="text" placeholder="הרב דוד כהן" autocomplete="name">
          </div>` : ''}
          <div class="field">
            <label class="field__label" for="email">כתובת דוא״ל</label>
            <input class="input" id="email" name="email" type="email" inputmode="email" placeholder="you@example.com" autocomplete="email" dir="ltr" required>
          </div>
          <div class="field">
            <label class="field__label" for="password">סיסמה</label>
            <input class="input" id="password" name="password" type="password" placeholder="••••••••" autocomplete="${signup ? 'new-password' : 'current-password'}" required>
            ${signup ? `<div class="field__hint tiny muted">לפחות 6 תווים</div>` : ''}
          </div>
          <div class="row" style="justify-content:space-between;font-size:12px">
            <span class="tiny muted">${signup ? 'ההרשמה יוצרת חשבון אמיתי ומאובטח.' : 'הסיסמה מנוהלת על ידי Firebase.'}</span>
            <button type="button" class="btn btn--ghost btn--sm" id="forgot">שכחתי סיסמה</button>
          </div>
          <button class="btn btn--primary btn--lg btn--block" type="submit" id="submitBtn" ${view.busy ? 'disabled' : ''}>
            ${view.busy ? '<span class="spinner"></span> מתחבר…' : `${icon('arrowLeft', 18)} ${signup ? 'פתיחת חשבון' : 'כניסה למערכת'}`}
          </button>
        </form>

        <div class="auth__sep">או</div>

        <button class="btn btn--block" id="googleBtn" style="height:44px" ${view.busy ? 'disabled' : ''}>
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6z"/><path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.6-2-6.5-4.8H1.7v3A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.5 14.6a7.2 7.2 0 0 1 0-4.6v-3H1.7a12 12 0 0 0 0 10.6z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.2-3.2A12 12 0 0 0 1.7 7l3.8 3c.9-2.8 3.5-5.2 6.5-5.2z"/></svg>
          כניסה עם Google
        </button>

        <button class="btn btn--ghost btn--block btn--sm" id="switchMode" style="margin-top:8px">
          ${icon('user', 15)} ${signup ? 'יש לי כבר חשבון — כניסה' : 'אין לי חשבון — פתיחת חשבון'}
        </button>

        <p class="auth__legal">
          הכניסה عبر Firebase Authentication של המערכת.<br>
          אין שליחת קבצים לשרת לפני לחיצה על „התחל תמלול”.
        </p>
      </div>
    </section>
  </div>`;
}

const setError = msg => {
  view.error = msg || '';
  const box = document.querySelector('.auth-error');
  if (box) { box.querySelector('span').textContent = msg; box.hidden = !msg; }
  else if (msg) {
    const form = document.getElementById('loginForm');
    if (form) form.insertAdjacentHTML('beforebegin', `<div class="auth-error" role="alert">${icon('alert', 16)}<span>${msg}</span></div>`);
  }
};

const busy = (on, label) => {
  view.busy = on;
  const btn = document.getElementById('submitBtn');
  if (!btn) return;
  btn.disabled = on;
  btn.innerHTML = on ? `<span class="spinner"></span> ${label}` : `${icon('arrowLeft', 18)} ${view.mode === 'signup' ? 'פתיחת חשבון' : 'כניסה למערכת'}`;
};

export function mount() {
  const form = $('#loginForm');
  const email = $('#email');
  const pass = $('#password');

  const go = fn => async () => {
    setError('');
    try {
      busy(true, 'מתחבר…');
      await fn();
      // Reload the account state (the display name is set right after sign-up)
      // and let the router render the app for the signed-in user.
      store.init(getUser());
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      toast('נכנסת למערכת', 'ok', { duration: 1600 });
    } catch (err) {
      busy(false);
      setError(authError(err?.code, err?.message));
    }
  };

  form.addEventListener('submit', e => {
    e.preventDefault();
    const mail = email.value.trim();
    const password = pass.value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setError('כתובת הדוא״ל אינה תקינה.'); email.focus(); return; }
    if (password.length < 6) { setError('הסיסמה צריכה להיות באורך 6 תווים לפחות.'); pass.focus(); return; }
    go(() => view.mode === 'signup'
      ? signUp($('#name')?.value || '', mail, password)
      : signIn(mail, password))();
  });

  $('#googleBtn').addEventListener('click', go(() => signInWithGoogle()));

  $('#forgot').addEventListener('click', async () => {
    const mail = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError('כדי לאפס סיסמה צריך למלא קודם את כתובת הדוא״ל.');
      email.focus();
      return;
    }
    try {
      await resetPassword(mail);
      toast('נשלח מייל לאיפוס סיסמה — בדקו את התיבה', 'ok', { duration: 5200 });
    } catch (err) {
      setError(authError(err?.code, err?.message));
    }
  });

  $('#switchMode').addEventListener('click', () => {
    view.mode = view.mode === 'signup' ? 'signin' : 'signup';
    view.error = '';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  email.value = '';
  email.focus();
}
