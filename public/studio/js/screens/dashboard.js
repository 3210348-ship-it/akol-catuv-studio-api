import { icon } from '../icons.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { esc, fmtDuration, fmtDate, toneOf, toast } from '../ui.js';
import { reviewPending } from '../insights.js';
import { startGuidedDemo, openHelp, openShortcuts } from '../help.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'לילה טוב';
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  if (h < 21) return 'ערב טוב';
  return 'לילה טוב';
}

export function render() {
  const user = store.state.user;
  const name = user.name.replace('הרב ', 'הרב ');
  const lessons = store.state.lessons;
  const recent = lessons.slice(0, 4);
  const processing = lessons.find(l => l.status === 'processing');
  const totalWords = lessons.reduce((a, l) => a + (l.words || 0), 0);
  const pending = reviewPending().length;
  const reviewN = lessons.filter(l => l.status === 'review').length;
  const audioHours = (lessons.reduce((a, l) => a + (l.duration || 0), 0) / 3600);
  const readyN = lessons.filter(l => l.status === 'ready').length;
  const activity = lessons.slice(0, 5).map(l => ({
    text: `שיעור „${l.title}” · ${l.words ? l.words.toLocaleString('he-IL') + ' מילים' : 'בתהליך'}`,
    time: fmtDate(l.date),
    tone: l.status === 'ready' ? 'green' : l.status === 'processing' ? 'gold' : ''
  }));

  return `
  <div class="page-head" style="margin-bottom:16px">
    <div>
      <div class="eyebrow">לוח בקרה</div>
      <h1 class="page-title">${greeting()}, ${esc(name)}</h1>
      <p class="page-sub">${fmtDate(new Date().toISOString().slice(0, 10))} · ${lessons.filter(l => l.status === 'ready').length} שיעורים מוכנים, ${reviewN} ${reviewN === 1 ? 'ממתין' : 'ממתינים'} לבדיקה.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn" data-go="/library">${icon('library', 17)} לספרייה</button>
      <button class="btn btn--primary" data-go="/new">${icon('plus', 17)} תמלול חדש</button>
    </div>
  </div>

  <section class="greet-card">
    <div class="greet-card__text">
      <div class="eyebrow" style="color:#D9C79A">הקריאה של הבוקר</div>
      <h1 style="margin-top:6px">${lessons.length
        ? (pending ? `${pending} מילים ממתינות לאימות` : 'התמלולים שלך מוכנים')
        : 'מתחילים בשיעור הראשון'}</h1>
      <p>${lessons.length
        ? 'כל שיעור עובר תמלול, אימות מקורות וייצוא — במקום אחד, בלי לאבד את הרצף.'
        : 'מעלים קובץ שמע, בוחרים מודל ומילון — והתמלול האמיתי מתחיל לעבוד בשרת.'}</p>
      <div class="greet-card__meta">
        <div><b>${totalWords.toLocaleString('he-IL')}</b> מילים בתמלול</div>
        <div><b>${lessons.length}</b> שיעורים בארכיון</div>
        <div><b>${store.state.glossary.length}</b> מונחים במילון</div>
      </div>
    </div>
    <div class="greet-card__side">
      <button class="btn btn--gold btn--lg" data-go="/new">${icon('upload', 18)} העלאת קובץ</button>
      <button class="btn btn--lg" style="background:rgba(255,255,255,.10);color:#fff;border-color:rgba(255,255,255,.16)" data-go="/ai">${icon('sparkles', 18)} מרכז AI</button>
    </div>
  </section>

  <div class="stat-grid" style="margin-top:var(--gap)">
    <div class="stat-card">
      <div class="stat-card__top"><span class="stat-card__icon">${icon('mic', 15)}</span> שיעורים בארכיון</div>
      <div class="stat-card__value">${lessons.length}</div>
      <div class="stat-card__delta"><b>${readyN}</b> מוכנים · ${reviewN} לבדיקה</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__top"><span class="stat-card__icon">${icon('clock', 15)}</span> שעות שמע</div>
      <div class="stat-card__value">${audioHours.toFixed(1)}</div>
      <div class="stat-card__delta"><b>${lessons.length}</b> הקלטות שתומללו</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__top"><span class="stat-card__icon">${icon('type', 15)}</span> מילים בתמלול</div>
      <div class="stat-card__value">${totalWords.toLocaleString('he-IL')}</div>
      <div class="stat-card__delta"><b>${pending}</b> מילים בתור האימות</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__top"><span class="stat-card__icon">${icon('book', 15)}</span> מונחים במילון</div>
      <div class="stat-card__value">${store.state.glossary.length}</div>
      <div class="stat-card__delta"><b>${store.state.glossary.length}</b> מונחים פעילים</div>
    </div>
  </div>

  <div class="dash-cols">
    <div>
      <div class="section-head">
        <h2>שיעורים אחרונים</h2>
        <div class="spacer"></div>
        <button class="link" data-go="/library">לכל השיעורים ${icon('arrowLeft', 13)}</button>
      </div>
      <div class="card" style="padding:4px 6px">
        ${recent.length ? recent.map(l => {
          const [tone, label] = toneOf(l.status);
          return `<button class="lesson-row" data-lesson="${l.id}">
            <span class="lesson-row__art">${esc((l.title.split('·')[0] || '').trim().slice(0, 2))}</span>
            <span class="lesson-row__main">
              <span class="lesson-row__title">${esc(l.title)}</span>
              <span class="lesson-row__meta">
                <span>${icon('clock', 11)} ${fmtDuration(l.duration)}</span><i>•</i>
                <span>${fmtDate(l.date)}</span><i>•</i>
                <span>${l.words ? l.words.toLocaleString('he-IL') + ' מילים' : 'בתהליך'}</span>
              </span>
            </span>
            <span class="badge badge--${tone}"><span class="badge__dot"></span>${label}</span>
            ${icon('chevronLeft', 16, 'muted')}
          </button>`;
        }).join('') : `<div class="empty" style="padding:26px 18px">
          <span class="empty__icon">${icon('mic', 22)}</span>
          <div class="empty__title">עוד אין שיעורים</div>
          <div class="empty__text">מעלים קובץ שמע ומתמללים — השיעור יופיע כאן.</div>
          <button class="btn btn--primary btn--sm" data-go="/new" style="margin-top:8px">${icon('plus', 14)} תמלול חדש</button>
        </div>`}
      </div>

      <div class="section-head" style="margin-top:20px">
        <h2>פעילות אחרונה</h2>
        <div class="spacer"></div>
        <span class="tiny muted">מסונכרן מקומית</span>
      </div>
      <div class="card card--pad">
        <div class="activity">
          ${activity.length ? activity.map(a => `<div class="activity__item">
            <span class="activity__dot activity__dot--${a.tone}"></span>
            <span>${esc(a.text)}</span>
            <time>${esc(a.time)}</time>
          </div>`).join('') : `<div class="tiny muted" style="padding:6px">הפעילות תופיע כאן אחרי התמלול הראשון.</div>`}
        </div>
      </div>
    </div>

    <div>
      ${processing ? `
      <div class="resume-card">
        <div class="resume-card__top">${icon('zap', 13)} ממשיך לעבוד על</div>
        <div class="resume-card__body">
          <h3>${esc(processing.title)}</h3>
          <div class="tiny muted">${fmtDuration(processing.duration)} · מודל ${esc(processing.model)}</div>
          <div class="resume-card__bar">
            <div class="row" style="justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:5px">
              <span>תמלול</span><b style="color:var(--ink)">${processing.progress}%</b>
            </div>
            <div class="progress"><div class="progress__bar" style="width:${processing.progress}%"></div></div>
          </div>
          <button class="btn btn--primary btn--block" style="margin-top:12px" data-lesson="${processing.id}">
            ${icon('play', 15)} חזרה לעבודה
          </button>
        </div>
      </div>` : ''}

      <div class="section-head" style="margin-top:20px"><h2>פעולות מהירות</h2></div>
      <div class="quick-list">
        <button class="quick-action" data-go="/new">
          <span class="quick-action__icon">${icon('upload', 16)}</span>
          <span class="quick-action__text"><b>תמלול שיעור חדש</b><span>העלאת קובץ או הקלטה</span></span>
          ${icon('chevronLeft', 15)}
        </button>
        <button class="quick-action" data-go="/ai">
          <span class="quick-action__icon quick-action__icon--gold">${icon('sparkles', 16)}</span>
          <span class="quick-action__text"><b>סיכום בעזרת AI</b><span>סעיפים, מקורות ונושאים</span></span>
          ${icon('chevronLeft', 15)}
        </button>
        <button class="quick-action" data-go="/glossary">
          <span class="quick-action__icon quick-action__icon--green">${icon('book', 16)}</span>
          <span class="quick-action__text"><b>הוספת מונח למילון</b><span>${store.state.glossary.length} מונחים קיימים</span></span>
          ${icon('chevronLeft', 15)}
        </button>
        <button class="quick-action" data-go="/settings">
          <span class="quick-action__icon">${icon('settings', 16)}</span>
          <span class="quick-action__text"><b>העדפות עבודה</b><span>ערכת נושא, גופן וברירות מחדל</span></span>
          ${icon('chevronLeft', 15)}
        </button>
      </div>

      <div class="next-step">
        <div class="next-step__top">${icon('target', 13)} הצעד הבא שלך</div>
        <b>${pending ? `${pending} מילים ממתינות לאימות` : 'התמלול מאומת — אפשר לייצא'}</b>
        <span>${pending ? 'תור האימות עובר עליהן אחת־אחת, עם ההקשר והשמע.' : 'בחר שיעור, בדוק מקורות וייצא ל-Word או PDF.'}</span>
        <div class="row" style="gap:8px;margin-top:10px">
          <button class="btn btn--sm btn--primary" data-go="${lessons[0] ? `${pending ? `/workspace/${lessons[0].id}?review=1` : `/workspace/${lessons[0].id}?export=1`}` : '/new'}">
            ${icon(lessons[0] ? (pending ? 'target' : 'download') : 'plus', 13)} ${lessons[0] ? (pending ? 'פתיחת תור האימות' : 'פתיחת הייצוא') : 'תמלול חדש'}
          </button>
          <button class="btn btn--sm btn--ghost" id="dashDemo">${icon('playCircle', 13)} סיור מודרך</button>
        </div>
      </div>

      <div class="card card--pad help-card" style="margin-top:16px">
        <div class="row" style="align-items:flex-start;gap:9px">
          ${icon('info', 17)}
          <div style="flex:1">
            <div class="strong" style="font-size:13px">לא בטוח מה לעשות?</div>
            <div class="tiny muted" style="margin-top:4px;line-height:1.7">בכל מסך יש כפתור עזרה שמסביר את השלבים. אפשר גם לראות את כל התהליך בסיור קצר.</div>
            <div class="row row--wrap" style="gap:6px;margin-top:10px">
              <button class="btn btn--sm" id="dashHelp">${icon('info', 13)} עזרה במסך הזה</button>
              <button class="btn btn--sm btn--ghost" id="dashKeys">${icon('keyboard', 13)} קיצורים</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-go]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.go)));
  root.querySelector('#dashDemo')?.addEventListener('click', () => startGuidedDemo());
  root.querySelector('#dashHelp')?.addEventListener('click', () => openHelp('/dashboard'));
  root.querySelector('#dashKeys')?.addEventListener('click', () => openShortcuts());
  root.querySelectorAll('[data-lesson]').forEach(btn => btn.addEventListener('click', () => {
    const l = store.lesson(btn.dataset.lesson);
    if (!l) return;
    if (l.status === 'processing') toast('התמלול עדיין בתהליך — פותח את סביבת העבודה', 'info');
    navigate(`/workspace/${l.id}`);
  }));
}
