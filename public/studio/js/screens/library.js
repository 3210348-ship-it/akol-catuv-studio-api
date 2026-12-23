import { icon } from '../icons.js';
import { store, uid } from '../store.js';
import { navigate } from '../router.js';
import { $, $$, esc, fmtDuration, fmtDate, relTime, toneOf, toast, openModal, confirmDialog, openMenu, debounce, copyText } from '../ui.js';
import { FOLDERS } from '../data.js';
import { shareUrl } from '../export.js';

const view = { folder: 'all', query: '', status: 'all', sort: 'date', mode: 'grid' };

function filtered() {
  let list = [...store.state.lessons];
  if (view.folder !== 'all') list = list.filter(l => l.folder === view.folder);
  if (view.status !== 'all') list = list.filter(l => l.status === view.status);
  if (view.query.trim()) {
    const q = view.query.trim();
    list = list.filter(l => (l.title + ' ' + l.tags.join(' ') + ' ' + (l.excerpt || '')).includes(q));
  }
  list.sort((a, b) => view.sort === 'date' ? b.date.localeCompare(a.date)
    : view.sort === 'duration' ? b.duration - a.duration
    : a.title.localeCompare(b.title, 'he'));
  return list;
}

function card(l) {
  const [tone, label] = toneOf(l.status);
  const tags = Array.isArray(l.tags) ? l.tags : [];
  return `<article class="lesson-card" data-id="${l.id}">
    <div class="lesson-card__cover lesson-card__cover--${l.cover || 'violet'}">
      <span>${esc((tags[0] || 'שיעור'))}</span>
      <span class="badge badge--${tone === 'neutral' ? 'gold' : tone}">${label}</span>
    </div>
    <div class="lesson-card__body">
      <h3 class="lesson-card__title">${esc(l.title)}</h3>
      <div class="lesson-card__meta">
        <span>${icon('calendar', 11)} ${fmtDate(l.date)}</span>
        <span>·</span>
        <span>${icon('clock', 11)} ${fmtDuration(l.duration)}</span>
        ${l.words ? `<span>·</span><span>${l.words.toLocaleString('he-IL')} מילים</span>` : ''}
      </div>
      <div class="lesson-card__tags">${tags.slice(0, 3).map(t => `<span class="lesson-card__tag">${esc(t)}</span>`).join('')}</div>
    </div>
    <div class="lesson-card__foot">
      <button class="btn btn--sm" data-open="${l.id}">${icon('play', 12)} פתח</button>
      <button class="btn btn--sm btn--ghost" data-rename="${l.id}" aria-label="שנה שם">${icon('edit', 13)}</button>
      <div class="spacer"></div>
      <button class="icon-btn lesson-card__menu-btn" data-more="${l.id}" aria-label="פעולות נוספות">${icon('more', 16)}</button>
    </div>
  </article>`;
}

function row(l) {
  const [tone, label] = toneOf(l.status);
  return `<div class="lesson-row" data-id="${l.id}" style="padding:12px 14px">
    <span class="lesson-row__art">${esc((l.title.split('·')[0] || '').trim().slice(0, 2))}</span>
    <span class="lesson-row__main">
      <span class="lesson-row__title">${esc(l.title)}</span>
      <span class="lesson-row__meta"><span>${fmtDate(l.date)}</span><i>•</i><span>${fmtDuration(l.duration)}</span><i>•</i><span>${esc(l.folder)}</span></span>
    </span>
    <span class="badge badge--${tone}">${label}</span>
    <button class="btn btn--sm" data-open="${l.id}">פתח</button>
    <button class="icon-btn" data-more="${l.id}" aria-label="פעולות">${icon('more', 16)}</button>
  </div>`;
}

export function render() {
  const count = store.state.lessons.length;
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">ספרייה</div>
      <h1 class="page-title">שיעורים ותמלולים</h1>
      <p class="page-sub">${count} שיעורים בארכיון. חיפוש, סינון ופתיחה של כל תמלול — בלחיצה.</p>
    </div>
    <div class="page-head__actions">
      <div class="segmented" role="group" aria-label="תצוגה">
        <button data-mode="grid" class="is-active" aria-label="תצוגת כרטיסים">${icon('grid', 14)}</button>
        <button data-mode="list" aria-label="תצוגת רשימה">${icon('list', 14)}</button>
      </div>
      <button class="btn btn--primary" data-go="/new">${icon('plus', 16)} שיעור חדש</button>
    </div>
  </div>

  <div class="lib-toolbar">
    <label class="search-field">
      ${icon('search', 16)}
      <input id="libSearch" type="search" placeholder="חיפוש לפי שם, תגית או תוכן…" value="${esc(view.query)}">
    </label>
    <button class="btn" id="statusBtn">${icon('filter', 15)} ${view.status === 'all' ? 'כל הסטטוסים' : toneOf(view.status)[1]}</button>
    <button class="btn" id="sortBtn">${icon('sliders', 15)} ${view.sort === 'date' ? 'לפי תאריך' : view.sort === 'duration' ? 'לפי אורך' : 'לפי שם'}</button>
    <div class="spacer"></div>
    <span class="tiny muted" id="resultCount">${filtered().length} תוצאות</span>
  </div>

  <div class="folder-rail" id="folders">
    ${FOLDERS.map(f => {
      const real = store.state.lessons.filter(l => l.folder === f.id).length;
      return `<button class="chip ${view.folder === f.id ? 'is-active' : ''}" data-folder="${f.id}">
        ${icon(f.id === 'all' ? 'library' : 'folder', 13)} ${esc(f.name)}
        <span class="tiny" style="opacity:.7">(${f.id === 'all' ? store.state.lessons.length : real})</span>
      </button>`;
    }).join('')}
  </div>

  <div id="libResults"></div>`;
}

export function mount(root) {
  const paint = () => {
    const list = filtered();
    const box = $('#libResults');
    if (!list.length) {
      box.innerHTML = `<div class="card card--pad"><div class="empty">
        <span class="empty__icon">${icon('search', 22)}</span>
        <div class="empty__title">לא נמצאו שיעורים</div>
        <div class="empty__text">נסה לשנות את החיפוש או את הסינון. אפשר גם להוסיף שיעור חדש ולהתחיל לתמלל.</div>
        <button class="btn btn--primary btn--sm" data-go="/new" style="margin-top:8px">${icon('plus', 14)} שיעור חדש</button>
      </div></div>`;
    } else {
      box.innerHTML = view.mode === 'grid'
        ? `<div class="lesson-grid">${list.map(card).join('')}</div>`
        : `<div class="lib-list">${list.map(row).join('')}</div>`;
    }
    $('#resultCount').textContent = `${list.length} תוצאות`;
    $$('#libResults [data-open]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); navigate(`/workspace/${b.dataset.open}`); }));
    $$('#libResults [data-rename]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); rename(b.dataset.rename); }));
    $$('#libResults [data-more]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); more(b.dataset.more, b); }));
    $$('#libResults .lesson-row').forEach(r => r.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      navigate(`/workspace/${r.dataset.id}`);
    }));
    $$('#libResults [data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
  };

  const rename = id => {
    const l = store.lesson(id);
    if (!l) return;
    const m = openModal({
      title: 'שינוי שם השיעור',
      sub: 'השם מופיע בספרייה, בייצוא ובמרכז ה-AI',
      body: `<div class="field"><label class="field__label" for="renameInput">שם השיעור</label>
        <input class="input" id="renameInput" value="${esc(l.title)}" maxlength="90"></div>`,
      footer: `<button class="btn" data-x>ביטול</button><button class="btn btn--primary" data-ok>שמירה</button>`,
      onMount(modal, close) {
        const inp = modal.querySelector('#renameInput');
        const save = () => {
          const v = inp.value.trim();
          if (v.length < 2) { toast('השם קצר מדי', 'err'); inp.focus(); return; }
          l.title = v;
          store.save();
          close(); paint(); toast('השם עודכן', 'ok');
        };
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('[data-ok]').addEventListener('click', save);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
        inp.select();
      }
    });
  };

  const more = (id, anchor) => {
    const l = store.lesson(id);
    if (!l) return;
    openMenu(anchor, [
      { label: 'פתיחה בעורך', icon: 'edit', onClick: () => navigate(`/workspace/${id}`) },
      { label: 'עמוד ציבורי לשיתוף', icon: 'external', onClick: () => navigate(`/p/${id}`) },
      { label: 'העתקת קישור ציבורי', icon: 'link', onClick: async () => {
        const ok = await copyText(shareUrl(id));
        toast(ok ? 'הקישור הציבורי הועתק' : 'ההעתקה נחסמה', ok ? 'ok' : 'err');
      } },
      { label: 'שינוי שם', icon: 'type', onClick: () => rename(id) },
      {
        label: 'שכפול שיעור', icon: 'copy', onClick: () => {
          const copy = { ...l, id: uid('l'), title: l.title + ' (עותק)', date: new Date().toISOString().slice(0, 10) };
          store.addLesson(copy); paint(); toast('השיעור שוכפל', 'ok');
        }
      },
      {
        label: 'הוספה לסיכום AI', icon: 'sparkles', onClick: () => navigate(`/ai?lesson=${id}`)
      },
      '-',
      {
        label: 'מחיקת שיעור', icon: 'trash', danger: true, onClick: async () => {
          const ok = await confirmDialog({
            title: 'למחוק את השיעור?',
            body: `השיעור "<b>${esc(l.title)}</b>" והתמלול שלו יימחקו מהדפדפן. הפעולה אינה ניתנת לשחזור.`,
            confirmLabel: 'מחיקה', danger: true
          });
          if (ok) { store.removeLesson(id); paint(); toast('השיעור נמחק', 'ok'); }
        }
      }
    ], { align: 'end' });
  };

  $('#libSearch').addEventListener('input', debounce(e => { view.query = e.target.value; paint(); }, 220));
  $('#statusBtn').addEventListener('click', e => {
    openMenu(e.currentTarget, [
      { label: 'כל הסטטוסים', key: 'all', onClick: () => { view.status = 'all'; sync(); } },
      { label: 'מוכן', key: 'ready', onClick: () => { view.status = 'ready'; sync(); } },
      { label: 'לבדיקה', key: 'review', onClick: () => { view.status = 'review'; sync(); } },
      { label: 'בתמלול', key: 'processing', onClick: () => { view.status = 'processing'; sync(); } },
      { label: 'טיוטה', key: 'draft', onClick: () => { view.status = 'draft'; sync(); } }
    ]);
  });
  $('#sortBtn').addEventListener('click', e => {
    openMenu(e.currentTarget, [
      { label: 'לפי תאריך', key: 'date', onClick: () => { view.sort = 'date'; sync(); } },
      { label: 'לפי אורך', key: 'duration', onClick: () => { view.sort = 'duration'; sync(); } },
      { label: 'לפי שם', key: 'title', onClick: () => { view.sort = 'title'; sync(); } }
    ]);
  });
  $$('#folders [data-folder]').forEach(chip => chip.addEventListener('click', () => {
    view.folder = chip.dataset.folder;
    $$('#folders .chip').forEach(c => c.classList.toggle('is-active', c === chip));
    paint();
  }));
  $$('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
    view.mode = btn.dataset.mode;
    $$('[data-mode]').forEach(b => b.classList.toggle('is-active', b === btn));
    paint();
  }));
  const sync = () => { $('#statusBtn').innerHTML = `${icon('filter', 15)} ${view.status === 'all' ? 'כל הסטטוסים' : toneOf(view.status)[1]}`; $('#sortBtn').innerHTML = `${icon('sliders', 15)} ${view.sort === 'date' ? 'לפי תאריך' : view.sort === 'duration' ? 'לפי אורך' : 'לפי שם'}`; paint(); };
  paint();
}
