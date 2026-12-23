import { icon, logoSvg } from './icons.js';
import { store, role, ROLES } from './store.js';
import { parseRoute, navigate } from './router.js';
import { $, $$, esc, openModal, openMenu, toast, fmtDuration } from './ui.js';
import { ready, getUser, watch, signOutUser } from './auth.js';
import * as auth from './screens/auth.js';
import * as dashboard from './screens/dashboard.js';
import * as newScreen from './screens/new.js';
import * as workspace from './screens/workspace.js';
import * as library from './screens/library.js';
import * as ai from './screens/ai.js';
import * as glossary from './screens/glossary.js';
import * as settings from './screens/settings.js';
import * as project from './screens/project.js';
import * as searchScreen from './screens/search.js';
import * as publicScreen from './screens/public.js';
import { openHelp, startGuidedDemo, openShortcuts } from './help.js';
import { searchAll } from './insights.js';

const SCREENS = {
  '/login': { mod: auth, label: 'כניסה', bare: true },
  '/dashboard': { mod: dashboard, label: 'לוח בקרה' },
  '/new': { mod: newScreen, label: 'תמלול חדש' },
  '/workspace': { mod: workspace, label: 'סביבת תמלול', flush: true },
  '/search': { mod: searchScreen, label: 'חיפוש בכל השיעורים' },
  '/library': { mod: library, label: 'ספרייה', count: () => store.state.lessons.length },
  '/ai': { mod: ai, label: 'מרכז AI' },
  '/glossary': { mod: glossary, label: 'מילון מונחים' },
  '/settings': { mod: settings, label: 'הגדרות' },
  '/project': { mod: project, label: 'לוח הפרויקט' },
  '/p': { mod: publicScreen, label: 'עמוד שיעור', bare: true }
};

const NAV = [
  { path: '/dashboard', label: 'לוח בקרה', icon: 'home' },
  { path: '/new', label: 'תמלול חדש', icon: 'mic', key: 'N' },
  { path: '/search', label: 'חיפוש בתוכן', icon: 'search' },
  { path: '/library', label: 'ספריית שיעורים', icon: 'library', count: () => store.state.lessons.length },
  { path: '/ai', label: 'מרכז AI', icon: 'sparkles' },
  { path: '/glossary', label: 'מילון מונחים', icon: 'book', count: () => store.state.glossary.length }
];
const NAV_2 = [
  { path: '/settings', label: 'הגדרות', icon: 'settings' },
  { path: '/project', label: 'לוח הפרויקט', icon: 'layout' }
];

let cleanup = null;

function applyTheme() {
  document.documentElement.dataset.theme = store.state.theme || 'light';
  document.documentElement.style.setProperty('--fs-scale', String(store.state.fontSize || 1));
  document.documentElement.classList.toggle('reduce-motion', !!store.state.settings?.reduceMotion);
  document.documentElement.classList.toggle('strong-focus', !!store.state.settings?.strongFocus);
}

export function helpPathOf(path) {
  if (path === '/workspace') return '/workspace';
  if (path === '/p') return '/public';
  return path;
}

function shellHTML(path) {
  const user = store.state.user;
  const navItem = n => `<a class="nav-item ${path === n.path || (n.path === '/library' && path === '/workspace') ? 'is-active' : ''}" href="#${n.path}">
      ${icon(n.icon, 17)}<span>${n.label}</span>
      ${n.count ? `<span class="nav-item__count">${n.count()}</span>` : ''}
      ${n.key ? `<span class="nav-item__kbd">${n.key}</span>` : ''}
    </a>`;
  return `
  <a class="skip-link" href="#view">דלג לתוכן הראשי</a>
  <div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="#/dashboard">
        ${logoSvg(38)}
        <div class="brand__text">
          <div class="brand__name">הקול כתוב</div>
          <div class="brand__sub">Premium Studio</div>
        </div>
      </a>
      <div class="nav-group">
        <div class="nav-group__label">עבודה</div>
        ${NAV.map(navItem).join('')}
      </div>
      <div class="nav-group">
        <div class="nav-group__label">מערכת</div>
        ${NAV_2.map(navItem).join('')}
      </div>
      <div class="sidebar__foot">
        <div class="sidebar-note">${icon('shield', 14)}
          <div><b>מחובר</b><br>תמלול וצ׳אט דרך Gemini · חשבון Firebase.</div>
        </div>
        <button class="user-card" id="userCard">
          <span class="avatar">${esc(user.initials || 'א')}</span>
          <span class="user-card__meta">
            <span class="user-card__name js-user-name">${esc(user.name)}</span>
            <span class="user-card__role js-user-role">${esc(user.role || user.email || '')}</span>
          </span>
          ${icon('chevronDown', 14)}
        </button>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <button class="icon-btn mobile-only" id="menuBtn" aria-label="פתיחת תפריט">${icon('menu', 18)}</button>
        <nav class="crumb" aria-label="מיקום">
          <span>הקול כתוב</span>
          <span class="crumb__sep">/</span>
          <strong>${SCREENS[path]?.label || ''}</strong>
        </nav>
        <div class="topbar__spacer"></div>
        <button class="role-chip" id="roleChip" aria-label="התפקיד" data-tip="צפייה במערכת בתפקיד אחר">
          ${icon('users', 13)} <span id="roleLabel">${role().label}</span> ${icon('chevronDown', 11)}
        </button>
        <button class="topbar__search" id="paletteBtn" aria-label="חיפוש מהיר">
          ${icon('search', 15)}<span>חיפוש מהיר…</span><span class="kbd">Ctrl K</span>
        </button>
        <button class="icon-btn icon-btn--bd" id="themeBtn" aria-label="מצב יום/לילה" data-tip="מצב יום/לילה">${icon(store.state.theme === 'dark' ? 'sun' : 'moon', 17)}</button>
        <button class="icon-btn icon-btn--bd" id="helpBtn" aria-label="עזרה במסך הזה" data-tip="עזרה במסך הזה">${icon('info', 17)}</button>
        <button class="avatar" id="avatarBtn" aria-label="תפריט משתמש" style="cursor:pointer">${esc(user.initials || 'א')}</button>
      </header>
      <main class="view" id="view" tabindex="-1"></main>
    </div>
  </div>`;
}

function mountShell() {
  $('#themeBtn')?.addEventListener('click', () => {
    const next = store.state.theme === 'dark' ? 'light' : 'dark';
    store.update(s => { s.theme = next; });
    applyTheme();
    syncThemeIcon();
    toast(next === 'dark' ? 'עברת למצב כהה' : 'עברת למצב בהיר', 'ok', { duration: 1600 });
  });
  $('#paletteBtn')?.addEventListener('click', openPalette);
  $('#helpBtn')?.addEventListener('click', () => openHelp(helpPathOf(parseRoute().path)));
  $('#roleChip')?.addEventListener('click', e => {
    openMenu(e.currentTarget, [
      { header: true, label: 'צפייה בתפקיד' },
      ...Object.entries(ROLES).map(([key, r]) => ({
        label: r.label, key, icon: store.state.viewAs === key ? 'check' : 'user',
        onClick: () => {
          store.update(s => { s.viewAs = key; });
          $('#roleLabel') && ($('#roleLabel').textContent = r.label);
          window.dispatchEvent(new HashChangeEvent('hashchange'));
          toast(`צפייה בתפקיד: ${r.label}${key === 'viewer' ? ' — ללא עריכה' : ''}`, 'info', { duration: 2200 });
        }
      }))
    ], { align: 'end' });
  });
  $('#avatarBtn')?.addEventListener('click', e => openMenu(e.currentTarget, [
    { label: 'הפרופיל שלי', icon: 'user', onClick: () => navigate('/settings') },
    { label: 'מפתח Gemini', icon: 'key', onClick: () => navigate('/settings') },
    { label: 'עזרה ותמיכה', icon: 'info', onClick: () => openHelp(helpPathOf(parseRoute().path)) },
    '-',
    { label: 'לוח הפרויקט', icon: 'layout', onClick: () => navigate('/project') },
    { label: 'יציאה מהמערכת', icon: 'logOut', danger: true, onClick: async () => {
      await signOutUser().catch(() => {});
      navigate('/login', { replace: true });
    } }
  ], { align: 'end' }));
  $('#userCard')?.addEventListener('click', () => navigate('/settings'));
  $('#menuBtn')?.addEventListener('click', () => {
    const sb = $('#sidebar');
    sb.classList.add('is-open');
    const scrim = document.createElement('div');
    scrim.className = 'sidebar-scrim';
    document.body.appendChild(scrim);
    const close = () => { sb.classList.remove('is-open'); scrim.remove(); };
    scrim.addEventListener('click', close);
    sb.querySelectorAll('.nav-item').forEach(a => a.addEventListener('click', close, { once: true }));
  });
}

function syncThemeIcon() {
  const btn = $('#themeBtn');
  if (btn) btn.innerHTML = icon(store.state.theme === 'dark' ? 'sun' : 'moon', 17);
}
function refreshShell() {
  const u = store.state.user;
  $$('.js-user-name').forEach(el => el.textContent = u.name);
  $$('.js-user-role').forEach(el => el.textContent = u.role || u.email || '');
  $$('.avatar').forEach(el => { if (el.id === 'avatarBtn' || el.closest('.user-card')) el.textContent = u.initials || 'א'; });
  const r = $('#roleLabel');
  if (r) r.textContent = role().label;
}
window.__akol = { refreshShell, syncThemeIcon };

/* ---------------- command palette ---------------- */
function openPalette() {
  const base = [
    ...NAV.concat(NAV_2).map(n => ({ label: n.label, hint: 'מסך', icon: n.icon, go: n.path })),
    ...store.state.lessons.map(l => ({ label: l.title, hint: 'שיעור · ' + fmtDuration(l.duration), icon: 'mic', go: `/workspace/${l.id}` })),
    ...store.state.glossary.map(g => ({ label: g.term, hint: 'מונח · ' + g.category, icon: 'book', go: '/glossary' }))
  ];
  const modal = openModal({
    title: 'חיפוש מהיר',
    sub: 'מסכים, שיעורים, מונחים ותמלול — Enter לפתיחה',
    body: `<label class="search-field" style="max-width:none;min-width:0">
        ${icon('search', 16)}<input id="paletteInput" placeholder="הקלד כדי לחפש…" autocomplete="off" aria-label="חיפוש מהיר">
      </label>
      <div id="paletteResults" style="margin-top:10px;max-height:360px;overflow:auto"></div>
      <button class="palette-all" id="paletteAll">${icon('search', 13)} חיפוש מלא בכל התמלולים ${icon('arrowLeft', 12)}</button>`,
  });
  const input = $('#paletteInput', modal.modal);
  const results = $('#paletteResults', modal.modal);
  let current = [];
  const paint = () => {
    const q = input.value.trim();
    const hits = q ? searchAll(q).transcripts.slice(0, 4).map(h => ({
      label: `…${h.before.replace(/^…/, '').slice(-28)}${h.hit}${h.after.slice(0, 24)}…`,
      hint: `${h.lesson.title.split('·')[0].trim()} · ${(Math.floor(h.t / 60))}:${String(h.t % 60).padStart(2, '0')}`,
      icon: 'quote', go: `/workspace/${h.lesson.id}?t=${h.t}`
    })) : [];
    const list = q ? base.filter(i => i.label.includes(q) || i.hint.includes(q)) : base;
    current = [...hits, ...list].slice(0, 12);
    results.innerHTML = current.length ? current.map((it, i) => `<button class="menu__item" data-i="${i}" style="width:100%">
      ${icon(it.icon, 15)}<span>${esc(it.label)}</span><span class="tiny muted" style="margin-inline-start:auto;white-space:nowrap">${esc(it.hint)}</span>
    </button>`).join('') : `<div class="empty" style="padding:20px"><div class="empty__text">לא נמצאו תוצאות</div></div>`;
    results.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
      const it = current[+b.dataset.i];
      modal.close(); navigate(it.go);
    }));
  };
  input.addEventListener('input', paint);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && current[0]) { modal.close(); navigate(current[0].go); }
  });
  $('#paletteAll', modal.modal).addEventListener('click', () => {
    const q = input.value.trim();
    modal.close();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  });
  paint();
  setTimeout(() => input.focus(), 60);
}

/* ---------------- routing ---------------- */
function dismissOverlays() {
  document.querySelectorAll('.tour, .tour__scrim').forEach(n => n.remove());
}

function renderRoute() {
  applyTheme();
  dismissOverlays();
  const route = parseRoute();
  const def = SCREENS[route.path] || SCREENS['/dashboard'];
  if (!def) return;

  if (!def.bare && !getUser()) {
    navigate('/login', { replace: true });
    return;
  }
  if (route.path === '/login' && getUser()) {
    navigate('/dashboard', { replace: true });
    return;
  }

  if (typeof cleanup === 'function') { try { cleanup(); } catch {} cleanup = null; }
  const app = $('#app');

  if (def.bare) {
    app.innerHTML = def.mod.render(route);
    cleanup = def.mod.mount(app, route) || null;
    document.title = route.path === '/p'
      ? 'שיעור · הקול כתוב'
      : 'הקול כתוב · אולפן תמלול חכם';
    return;
  }

  app.innerHTML = shellHTML(route.path);
  mountShell();
  const view = $('#view');
  if (def.flush) view.classList.add('view--flush');
  view.innerHTML = def.mod.render(route);
  cleanup = def.mod.mount(view, route) || null;
  document.title = `${def.label} · הקול כתוב`;
}

/* ---------------- boot ---------------- */
async function boot() {
  const bootScreen = document.getElementById('app');
  if (bootScreen) {
    bootScreen.innerHTML = `<div class="boot-screen"><span class="spinner"></span><span>מתחבר לאולפן…</span></div>`;
  }
  await ready();
  store.init(getUser());
  if (!location.hash) navigate(getUser() ? '/dashboard' : '/login', { replace: true });
  renderRoute();
  if (getUser()) store.sync();

  watch(user => {
    const prevUid = store.state.user.uid || null;
    const nextUid = user?.uid || null;
    if (prevUid === nextUid) return;   // token refresh — nothing to re-render
    store.init(user);
    const route = parseRoute();
    if (!user && !SCREENS[route.path]?.bare) { navigate('/login', { replace: true }); return; }
    renderRoute();
    if (user) store.sync();
  });
}

/* ---------------- account sync ---------------- */
window.addEventListener('akol:store', e => {
  const d = e.detail || {};
  if (d.type === 'remote-applied') {
    renderRoute();
    toast('השיעורים נטענו מהחשבון שלך', 'ok', { duration: 2400 });
  }
  if (d.type === 'push-error') {
    if (d.error === 'size') {
      toast('אין מקום לשמור עוד שיעורים בחשבון (תקרת 1MB בתוכנית החינמית) — כדאי למחוק שיעורים ישנים.', 'err', { duration: 9000 });
    } else {
      toast('השמירה בשרת נכשלה — השינויים שמורים במחשב ויישלחו כשהחיבור יחזור.', 'err', { duration: 7000 });
    }
  }
});

/* coming back to the tab: pull anything written on another device */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && getUser()) store.sync();
});
window.addEventListener('pagehide', () => { store.flush(); });

window.addEventListener('hashchange', renderRoute);
boot();

document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (getUser()) openPalette();
  }
  if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && getUser()) {
    e.preventDefault();
    openShortcuts();
  }
});
