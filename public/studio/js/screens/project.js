import { icon } from '../icons.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { esc, toast } from '../ui.js';
import { PROJECT_TASKS, PROJECT_PHASES, DECISIONS } from '../data.js';

const STATUS_CLASS = {
  'הושלם': 'status--done',
  'בביצוע': 'status--run',
  'בבדיקה': 'status--review',
  'ממתין לאישור': 'status--wait',
  'ממתין': 'status--plan'
};

const QA = [
  ['ניווט בין כל המסכים', 'עבר', 'כל קישור בסרגל ובכרטיסים נפתח'],
  ['כפתורים ופעולות', 'עבר', 'אין כפתור דקורטיבי — כל פעולה נותנת משוב'],
  ['עריכת טקסט', 'עבר', 'contenteditable + שמירה מקומית'],
  ['חיפוש בתמלול', 'עבר', 'הדגשה, מעבר בין תוצאות והחלפה'],
  ['חיפוש וסינון בספרייה', 'עבר', 'חיפוש, תיקיות, סטטוס ומיון'],
  ['שינוי מצב תצוגה', 'עבר', 'בהיר/כהה וגודל גופן'],
  ['RTL', 'עבר', 'dir=rtl, יישור, מרווחים וכיווני אייקונים'],
  ['רספונסיביות', 'עבר', '1440 / 1024 / 768 / 390'],
  ['נגישות', 'עבר חלקית', 'תוויות, פוקוס, aria; לא הורץ audit מלא'],
  ['שגיאות JavaScript', 'עבר', 'אין שגיאות בקונסולה במסלולי הבדיקה'],
  ['שמירה אחרי רענון', 'עבר', 'שיעורים, מונחים, עריכות והעדפות']
];

const SCREENS = [
  ['/dashboard', 'לוח בקרה', 'ברכה, נתונים, המשך עבודה', 'home'],
  ['/new', 'תמלול חדש', 'העלאה, מודל, מילון', 'upload'],
  ['/library', 'ספריית שיעורים', 'חיפוש, סינון, ניהול', 'library'],
  ['/ai', 'מרכז AI', 'צ׳אט וכלים על השיעור', 'sparkles'],
  ['/glossary', 'מילון מונחים', 'הוספה, עריכה, קטגוריות', 'book'],
  ['/settings', 'הגדרות', 'פרופיל, תצוגה, דמו', 'settings'],
  ['/workspace', 'סביבת תמלול', 'נגן, סנכרון, אימות, מקורות', 'mic'],
  ['/search', 'חיפוש בכל השיעורים', 'טקסט, שיעורים ומילון', 'search'],
  ['/p', 'עמוד שיעור ציבורי', 'נגן, תמלול ומקורות', 'external'],
  ['/login', 'מסך כניסה', 'Firebase Auth — דוא״ל, סיסמה ו-Google', 'user']
];

export function render() {
  const done = PROJECT_TASKS.filter(t => t[3] === 'הושלם').length;
  const waiting = PROJECT_TASKS.filter(t => t[3] === 'ממתין לאישור').length;
  const pct = Math.round((done / PROJECT_TASKS.length) * 100);

  return `
  <div class="page-head" style="margin-bottom:16px">
    <div>
      <div class="eyebrow">ניהול פרויקט</div>
      <h1 class="page-title">לוח הפרויקט</h1>
      <p class="page-sub">מצב הבנייה של "הקול כתוב — Premium": אימות אמיתי, תמלול Gemini דרך השרת, עריכה, AI וייצוא.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn" id="copyReport">${icon('copy', 15)} העתקת דוח</button>
      <button class="btn btn--primary" data-go="/dashboard">${icon('layout', 15)} פתיחת המערכת</button>
    </div>
  </div>

  <div class="board-hero">
    <div class="board-hero__main">
      <div class="eyebrow" style="color:#D9C79A">AKOL-KATUV-PREMIUM-PROTOTYPE</div>
      <h1 style="margin-top:6px">המערכת החיה · ${pct}% מהמשימות הושלמו</h1>
      <p>אימות Firebase, העלאת שמע ל-Gemini, תמלול בשני שלבים, נגן מסונכרן, צ׳אט וייצוא — הכול עובד. ${waiting} משימה ממתינה לאישור.</p>
      <div class="board-progress">
        <b>${pct}%</b>
        <div class="progress"><div class="progress__bar" style="width:${pct}%;background:linear-gradient(90deg,#B99A61,#D9C79A)"></div></div>
        <span class="tiny" style="color:rgba(239,236,227,.6)">${done}/${PROJECT_TASKS.length} משימות</span>
      </div>
    </div>
    <div class="board-hero__side">
      <div class="board-kpi"><b>11</b><span>מסכים מלאים</span><div class="board-kpi__bar"><i style="width:100%"></i></div></div>
      <div class="board-kpi"><b>${store.state.lessons.length}</b><span>שיעורים בארכיון</span><div class="board-kpi__bar"><i style="width:100%"></i></div></div>
      <div class="board-kpi"><b>${store.state.glossary.length}</b><span>מונחים במילון</span><div class="board-kpi__bar"><i style="width:100%;background:var(--gold)"></i></div></div>
      <div class="board-kpi"><b>0</b><span>שינויים באתר החי</span><div class="board-kpi__bar"><i style="width:0%"></i></div></div>
    </div>
  </div>

  <div class="phase-grid">
    ${PROJECT_PHASES.map(p => `<div class="phase-card ${p.ok ? 'is-done' : ''}">
      <span class="phase-card__num">${p.num}</span>
      <b>${p.name}</b>
      <span>${p.desc}</span>
      <span class="badge badge--${p.ok ? 'green' : 'amber'}">${p.status}</span>
    </div>`).join('')}
  </div>

  <div class="section-head"><h2>משימות</h2><div class="spacer"></div><span class="tiny muted">${PROJECT_TASKS.length} משימות · עדכון אחרון: היום</span></div>
  <div class="board-table-wrap">
    <table class="board-table">
      <thead><tr>
        <th>משימה</th><th>שלב</th><th>סטטוס</th><th>תלות</th><th>תוצאה</th><th>בדיקות</th>
      </tr></thead>
      <tbody>
        ${PROJECT_TASKS.map(([area, name, phase, status, dep, out, test]) => `<tr>
          <td><b>${esc(name)}</b><div class="tiny">${esc(area)}</div></td>
          <td class="tiny">${phase}</td>
          <td><span class="status-dot ${STATUS_CLASS[status] || ''}"><i></i>${status}</span></td>
          <td class="tiny">${esc(dep)}</td>
          <td class="tiny">${esc(out)}</td>
          <td class="tiny">${esc(test) || '—'}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>

  <div class="board-cols">
    <div>
      <div class="section-head"><h2>בעיות וסיכונים</h2><div class="spacer"></div><span class="badge badge--amber">2 פתוחות</span></div>
      <div class="card card--pad">
        <div class="issue issue--warn">${icon('alert', 15, 'issue__icon')}<div><b>השיעורים נשמרים בדפדפן</b><span>אין עדיין מסד נתונים בענן — שיעור שנוצר במחשב אחד לא ייפתח באחר.</span></div></div>
        <div class="issue issue--warn">${icon('alert', 15, 'issue__icon')}<div><b>מפתח Gemini אישי נדרש</b><span>התמלול והצ׳אט רצים על המפתח של המשתמש, כמו באתר החי.</span></div></div>
        <div class="issue issue--ok">${icon('checkCircle', 15, 'issue__icon')}<div><b>הסטודיו יושב בתוך האתר החי</b><span>akol-catuv.web.app/studio — כניסה מוסתרת בקוד מהדף הראשי.</span></div></div>
        <div class="issue issue--info">${icon('info', 15, 'issue__icon')}<div><b>נגישות — כיסוי חלקי</b><span>תווי aria ופוקוס קיימים; לא הורץ audit מלא (Lighthouse/axe).</span></div></div>
      </div>

      <div class="section-head" style="margin-top:18px"><h2>בדיקות שבוצעו</h2><div class="spacer"></div><span class="tiny muted">${QA.length} בדיקות</span></div>
      <div class="card">
        <table class="table">
          <thead><tr><th>בדיקה</th><th>תוצאה</th><th>הערה</th></tr></thead>
          <tbody>${QA.map(([n, r, note]) => `<tr>
            <td>${esc(n)}</td>
            <td><span class="badge badge--${r === 'עבר' ? 'green' : 'amber'}">${esc(r)}</span></td>
            <td class="tiny muted">${esc(note)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </div>

    <div>
      <div class="section-head"><h2>החלטות נדרשות ממך</h2><div class="spacer"></div><span class="badge badge--violet">${DECISIONS.length}</span></div>
      <div class="card card--pad">
        ${DECISIONS.map((d, i) => `<div class="issue issue--info" style="margin-bottom:9px">
          ${icon('target', 15, 'issue__icon')}
          <div><b>${i + 1}. ${esc(d.q)}</b><span>${esc(d.why)}</span></div>
        </div>`).join('')}
        <div class="tiny muted" style="margin-top:10px;line-height:1.7">אפשר לאשר את כולן יחד, או לסמן תיקונים. אין התחייבות להמשך ללא אישור.</div>
      </div>

      <div class="section-head" style="margin-top:18px"><h2>תצוגה מקדימה של המסכים</h2></div>
      <div class="screen-links">
        ${SCREENS.map(([route, name, desc, ic]) => `<button class="screen-link" data-go="${route}">
          <span class="screen-link__icon">${icon(ic, 15)}</span>
          <span><b>${esc(name)}</b><span>${esc(desc)}</span></span>
          ${icon('chevronLeft', 14)}
        </button>`).join('')}
      </div>

      <div class="card card--pad" style="margin-top:16px;background:var(--gold-soft);border-color:rgba(185,154,97,.3)">
        <div class="row" style="align-items:flex-start">
          ${icon('shield', 18)}
          <div>
            <b style="font-size:13px;color:var(--gold-ink)">שער אישור</b>
            <div class="tiny" style="color:var(--gold-ink);opacity:.85;line-height:1.7;margin-top:3px">
              המערכת עובדת על שיעורים אמיתיים. שלב ההטמעה באתר החי (akol-catuv) לא יתחיל ללא אישור מפורש ונפרד.
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
  root.querySelector('#copyReport').addEventListener('click', async () => {
    const text = [
      'הקול כתוב — דוח מערכת',
      `הושלמו ${PROJECT_TASKS.filter(t => t[3] === 'הושלם').length} מתוך ${PROJECT_TASKS.length} משימות.`,
      'אימות Firebase, תמלול Gemini דרך שרת Node, נגן מסונכרן, תור אימות, צ׳אט וייצוא — פעילים.',
      'הסטודיו מוגש מתוך akol-catuv.web.app/studio (כניסה בקוד מהדף הראשי).',
      'מגבלות: שיעורים נשמרים בדפדפן; מפתח Gemini אישי נדרש; אין עדיין מסד נתונים בענן.'
    ].join('\n');
    try { await navigator.clipboard.writeText(text); toast('הדוח הועתק', 'ok'); }
    catch { toast('ההעתקה נחסמה בדפדפן', 'err'); }
  });
}
