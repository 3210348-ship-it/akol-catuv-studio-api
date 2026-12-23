import { icon } from '../icons.js';
import { navigate } from '../router.js';
import { $, $$, esc, fmtClock, fmtDuration, fmtDate, debounce, toast, toneOf } from '../ui.js';
import { searchAll, FULLTEXT_LESSONS } from '../insights.js';
import { store } from '../store.js';

const view = { q: '' };

export function render(route = {}) {
  if (route.query && route.query.q != null && route.query.q !== view.q) view.q = route.query.q;
  const results = searchAll(view.q);

  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">חיפוש בכל השיעורים</div>
      <h1 class="page-title">איפה דיברנו על זה?</h1>
      <p class="page-sub">חיפוש בטקסט התמלול עצמו — לא רק בשמות. כל תוצאה מחזירה אותך לרגע המדויק בשיעור.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn btn--ghost" id="scrHelp">${icon('info', 15)} איך זה עובד</button>
    </div>
  </div>

  <div class="search-hero">
    <label class="search-field search-field--lg">
      ${icon('search', 20)}
      <input id="gSearch" type="search" placeholder="חפש מילה או ביטוי בתמלולים…" value="${esc(view.q)}" autofocus>
      <span class="kbd">Ctrl K</span>
    </label>
    <div class="search-suggest">
      ${store.state.glossary.slice(0, 5).map(g =>
        `<button class="chip" data-q="${esc(g.term)}">${esc(g.term)}</button>`).join('')}
    </div>
    <div class="search-meta">
      <span class="tiny muted">${FULLTEXT_LESSONS().length} שיעורים עם תמלול מלא · ${store.state.lessons.length} שיעורים בספרייה</span>
      <div class="spacer"></div>
      <span class="tiny muted" id="gCount">${view.q ? results.total + ' תוצאות' : 'הקלד כדי לחפש'}</span>
    </div>
  </div>

  <div id="gResults"></div>`;
}

export function mount(root) {
  const input = $('#gSearch');
  const box = $('#gResults');

  const jump = (lessonId, t) => navigate(`/workspace/${lessonId}?t=${Math.round(t)}`);

  const paint = () => {
    const q = view.q.trim();
    const r = searchAll(q);
    $('#gCount').textContent = q ? `${r.total} תוצאות` : 'הקלד כדי לחפש';
    if (!q) {
      box.innerHTML = `<div class="search-empty">
        <span class="empty__icon">${icon('search', 22)}</span>
        <div class="empty__title">חיפוש בתוכן, לא רק בשמות</div>
        <p class="empty__text">${FULLTEXT_LESSONS().length
          ? 'הקלד מילה או ביטוי. התוצאות ייקחו אותך לשנייה המדויקת בנגן.'
          : 'עוד אין תמלולים לחפש בהם. מעלים שיעור ומתמללים — ואז כל מילה כאן ניתנת לחיפוש.'}</p>
      </div>`;
      return;
    }
    if (!r.total) {
      box.innerHTML = `<div class="card card--pad"><div class="empty">
        <span class="empty__icon">${icon('search', 22)}</span>
        <div class="empty__title">לא נמצא “${esc(q)}”</div>
        <div class="empty__text">אפשר לחפש מילה בודדת, או לנסות ביטוי אחר. החיפוש רץ על ${FULLTEXT_LESSONS().length} שיעורים מתומללים.</div>
      </div></div>`;
      return;
    }

    const groups = [];
    if (r.transcripts.length) {
      groups.push(`<section class="search-group">
        <header><h2>בתמלולים</h2><span class="badge badge--violet">${r.transcripts.length}</span>
        <div class="spacer"></div><span class="tiny muted">לחיצה מקפיצה לנגן</span></header>
        <div class="card search-list">
          ${r.transcripts.slice(0, 12).map((h, i) => `<button class="search-hit" data-ts="${h.t}" data-les="${h.lesson.id}">
            <span class="search-hit__time">${icon('playCircle', 13)} ${fmtClock(h.t)}</span>
            <span class="search-hit__body">
              <span class="search-hit__lesson">${esc(h.lesson.title)}</span>
              <span class="search-hit__text">${esc(h.before)}<mark>${esc(h.hit)}</mark>${esc(h.after)}</span>
            </span>
            ${icon('chevronLeft', 15, 'muted')}
          </button>`).join('')}
        </div></section>`);
    }
    if (r.lessons.length) {
      groups.push(`<section class="search-group">
        <header><h2>שיעורים</h2><span class="badge badge--green">${r.lessons.length}</span></header>
        <div class="card search-list">
          ${r.lessons.map(l => {
            const [tone, label] = toneOf(l.status);
            return `<button class="search-hit" data-open="${l.id}">
              <span class="search-hit__time">${icon('mic', 13)}</span>
              <span class="search-hit__body">
                <span class="search-hit__lesson">${esc(l.title)}</span>
                <span class="search-hit__text">${fmtDate(l.date)} · ${fmtDuration(l.duration)} · ${l.words ? l.words.toLocaleString('he-IL') + ' מילים' : 'בתהליך'}</span>
              </span>
              <span class="badge badge--${tone}">${label}</span>
              ${icon('chevronLeft', 15, 'muted')}
            </button>`;
          }).join('')}
        </div></section>`);
    }
    if (r.terms.length) {
      groups.push(`<section class="search-group">
        <header><h2>מונחים במילון</h2><span class="badge badge--gold">${r.terms.length}</span></header>
        <div class="card search-list">
          ${r.terms.map(g => `<button class="search-hit" data-term="${g.id}">
            <span class="search-hit__time">${icon('book', 13)}</span>
            <span class="search-hit__body">
              <span class="search-hit__lesson">${esc(g.term)}</span>
              <span class="search-hit__text">${esc(g.definition)}</span>
            </span>
            ${icon('chevronLeft', 15, 'muted')}
          </button>`).join('')}
        </div></section>`);
    }
    box.innerHTML = groups.join('');

    $$('[data-ts]', box).forEach(b => b.addEventListener('click', () => jump(b.dataset.les, +b.dataset.ts)));
    $$('[data-open]', box).forEach(b => b.addEventListener('click', () => navigate(`/workspace/${b.dataset.open}`)));
    $$('[data-term]', box).forEach(b => b.addEventListener('click', () => navigate('/glossary')));
  };

  input.addEventListener('input', debounce(() => {
    view.q = input.value;
    paint();
    const url = view.q ? `#/search?q=${encodeURIComponent(view.q)}` : '#/search';
    history.replaceState(null, '', url);
  }, 200));

  $$('[data-q]').forEach(b => b.addEventListener('click', () => {
    view.q = b.dataset.q;
    input.value = view.q;
    paint();
  }));

  $('#scrHelp').addEventListener('click', () => {
    toast('החיפוש רץ על טקסט התמלול, על שמות השיעורים ועל המילון. תוצאת תמלול כוללת זמן מדויק.', 'info', { duration: 4600 });
  });

  paint();
  input.focus();
}
