/* ============================================================
   HELP — contextual help drawer, shortcuts, guided demo.
   Every screen has a short "what to do here" answer.
   ============================================================ */
import { icon } from './icons.js';
import { store } from './store.js';
import { navigate } from './router.js';
import { $, esc, openModal } from './ui.js';

export const HELP = {
  '/dashboard': {
    title: 'לוח הבקרה',
    intro: 'זה המקום לחזור אליו. כל מה שדורש ממך פעולה נמצא כאן — לא צריך לחפש.',
    steps: [
      'לחץ על שיעור כדי לפתוח אותו, או על „תמלול חדש” כדי להתחיל שיעור.',
      'שיעור בסטטוס „בתמלול” ממשיך ברקע — הכרטיס מציג את ההתקדמות.',
      'השתמש ב־Ctrl+K לחיפוש מהיר בכל המערכת.'
    ],
    tip: 'אם אתה לא בטוח מה לעשות עכשיו — פתח את כרטיס „הצעד הבא” ופשוט בצע אותו.',
    actions: [{ label: 'לספריית השיעורים', go: '/library' }, { label: 'תמלול חדש', go: '/new' }]
  },
  '/new': {
    title: 'תמלול חדש',
    intro: 'שלושה צעדים: בוחרים קובץ, מגדירים איך לתמלל, ומתחילים. זהו.',
    steps: [
      'גרור קובץ שמע לאזור ההעלאה — הקובץ נשלח ישירות ל-Gemini.',
      'בחר מודל, תיקייה ומילון מונחים — המילון הוא מה שמשפר שמות פרשנים ומונחים.',
      'לחץ „התחל תמלול”. בסיום תיפתח סביבת העבודה עם התמלול האמיתי.',
    ],
    tip: 'אם מדובר בשיעור עם שמות רבנים ומונחים — הוסף אותם קודם למילון. זה חוסך תיקונים.',
    actions: [{ label: 'לפתוח את המילון', go: '/glossary' }]
  },
  '/workspace': {
    title: 'סביבת התמלול',
    intro: 'כאן עובדים. הנגן מימין, התמלול במרכז, והכלים בצד — מקורות, מונחים והערות.',
    steps: [
      'לחץ על פסקה כדי לשמוע אותה. „תור אימות” עובר על המילים שהתמלול לא בטוח בהן.',
      'סיימת לתקן? פתח את כרטיס „מקורות” ובדוק שהציטוטים זוהו נכון.',
      'בסיום: „ייצוא” לקובץ Word, PDF, SRT או טקסט — או „שיתוף” לעמוד ציבורי.'
    ],
    tip: 'רווח מנגן ועוצר, Ctrl+F מחפש בתמלול, Esc יוצא ממצב מיקוד.',
    actions: [{ label: 'פתח תור אימות', action: 'review' }, { label: 'פתח ייצוא', action: 'export' }]
  },
  '/library': {
    title: 'ספרייה',
    intro: 'כל השיעורים במקום אחד — עם חיפוש, סינון ופעולות לכל שיעור.',
    steps: [
      'חפש לפי שם, תגית או תוכן; סנן לפי תיקייה וסטטוס.',
      'בתפריט השיעור: שינוי שם, שכפול, פתיחת עמוד ציבורי ומחיקה.',
      'שיעור חדש נוצר דרך „שיעור חדש” בלבד — כדי לא לאבד את התמלול.'
    ],
    tip: 'עמוד ציבורי הוא קישור לשיתוף עם תלמידים: נגן, תמלול ומקורות, בלי להוריד קובץ.',
    actions: [{ label: 'חיפוש בכל השיעורים', go: '/search' }]
  },
  '/search': {
    title: 'חיפוש בכל השיעורים',
    intro: 'מחפש בטקסט עצמו, לא רק בשמות. כל תוצאה מחזירה אותך לרגע בשיעור.',
    steps: [
      'הקלד מילה או ביטוי — התוצאות מתעדכנות תוך כדי.',
      'לחץ על תוצאת תמלול כדי לפתוח את השיעור בשנייה המדויקת.',
      'אפשר לחפש גם במילון ובשמות השיעורים, באותו חיפוש.'
    ],
    tip: 'חיפוש ביטוי שלם („גדולה הכנסת אורחים”) מדויק יותר מחיפוש מילה בודדת.',
    actions: [{ label: 'נסה „חסד”', go: '/search?q=%D7%97%D7%A1%D7%93' }]
  },
  '/ai': {
    title: 'מרכז AI',
    intro: 'כלי עריכה על התמלול: סיכום, מקורות, נושאים ותיקון לשוני — בעזרת Gemini.',
    steps: [
      'בחר שיעור למעלה, ואז כלי מהצד — או שאל שאלה חופשית.',
      'תשובות עם זמנים הן קישורים: לחיצה מחזירה אותך לנגן באותו רגע.',
      'צריך מפתח Gemini? מוסיפים אותו בהגדרות → מפתח API.'
    ],
    tip: 'התמלול נשלח כהקשר למודל דרך השרת שלנו. שאלה ממוקדת מקבלת תשובה טובה יותר.',
    actions: [{ label: 'למפתח API', go: '/settings' }]
  },
  '/glossary': {
    title: 'מילון מונחים',
    intro: 'המילון מלמד את התמלול איך לכתוב נכון שמות ומושגים — פעם אחת, לכל השיעורים.',
    steps: [
      'הוסף מונח עם הגדרה, צורות נוספות ודוגמה מהשיעור.',
      'קבץ לפי קטגוריה ומצא בחיפוש.',
      'מונח טוב כולל גם את הצורות שבהן הוא נאמר בפועל.'
    ],
    tip: 'התחל מ־10–15 המונחים שחוזרים אצלך בשיעורים. זו ההשקעה עם התשואה הגבוהה ביותר.',
    actions: []
  },
  '/settings': {
    title: 'הגדרות',
    intro: 'פרופיל, מפתח Gemini, ברירות מחדל, תצוגה ונגישות. ההעדפות נשמרות בחשבון.',
    steps: [
      'במפתח API מזינים מפתח Gemini אישי — בלעדיו אין תמלול ואין צ׳אט.',
      'בנגישות אפשר להפחית אנימציות ולחזק את סימון הפוקוס.',
      'בנתונים אפשר לייצא את השיעורים לקובץ או למחוק אותם מהדפדפן.'
    ],
    tip: 'מצב כהה נועד לעבודה evening; מצב בהיר הוא ברירת המחדל לקריאה ארוכה.',
    actions: [{ label: 'קיצורי מקלדת', action: 'shortcuts' }]
  },
  '/project': {
    title: 'לוח הפרויקט',
    intro: 'מצב הבנייה של המערכת, המשימות וההחלטות.',
    steps: [
      'עיין בשלבים ובטבלת המשימות כדי לראות מה הושלם.',
      'בדוק את המגבלות הידועות של הגרסה הנוכחית.',
      'ההחלטות הנדרשות מרוכזות בצד.'
    ],
    tip: 'השיעורים נשמרים בדפדפן; שיתוף בין מכשירים הוא השלב הבא.',
    actions: []
  },
  '/public': {
    title: 'עמוד שיעור ציבורי',
    intro: 'זה מה שתלמיד מקבל בקישור: נגן, תמלול מתגלגל וקישורי מקורות — בלי התחברות.',
    steps: [
      'לחץ על פסקה כדי לשמוע אותה.',
      '„שיתוף מקטע” מעתיק קישור שמתחיל מהשנייה שבה עצרת.',
      'קישורי המקורות נפתחים בספריא, במקור המלא.'
    ],
    tip: 'זה אותו תוכן שבמערכת — בלי סרגל צד ובלי עריכה. עיצוב קריא, בעברית.',
    actions: [{ label: 'חזרה למערכת', go: '/dashboard' }]
  }
};

export function openHelp(path = '/dashboard') {
  document.querySelectorAll('.help-drawer, .help-scrim').forEach(n => n.remove());
  const data = HELP[path] || HELP['/dashboard'];
  const scrim = document.createElement('div');
  scrim.className = 'help-scrim';
  scrim.innerHTML = `
    <aside class="help-drawer" role="dialog" aria-modal="true" aria-labelledby="helpTitle">
      <header class="help-drawer__head">
        <span class="help-drawer__badge">${icon('info', 15)}</span>
        <div><div class="help-drawer__kicker">עזרה · ${esc(path.replace('/', '') || 'מסך')}</div>
          <h2 id="helpTitle">${esc(data.title)}</h2></div>
        <button class="icon-btn" data-help-close aria-label="סגירת עזרה">${icon('x', 18)}</button>
      </header>
      <div class="help-drawer__body">
        <p class="help-drawer__intro">${esc(data.intro)}</p>
        <div class="help-steps">
          <div class="help-steps__title">${icon('checkCircle', 13)} מה עושים כאן, לפי הסדר</div>
          <ol>${data.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
        </div>
        <div class="help-tip">${icon('zap', 14)}<div><b>טיפ</b><span>${esc(data.tip)}</span></div></div>
        ${data.actions?.length ? `<div class="help-actions">
          ${data.actions.map(a => `<button class="btn btn--sm" data-help-go="${esc(a.go || '')}" data-help-act="${esc(a.action || '')}">${esc(a.label)} ${icon('arrowLeft', 13)}</button>`).join('')}
        </div>` : ''}
        <div class="help-shortcuts">
          <button class="help-link" data-help-shortcuts>${icon('keyboard', 14)} קיצורי מקלדת</button>
          <button class="help-link" data-help-tour>${icon('playCircle', 14)} סיור מודרך (2 דקות)</button>
        </div>
      </div>
      <footer class="help-drawer__foot">
        <span class="tiny muted">${icon('shield', 11)} הקול כתוב · אולפן תמלול</span>
        <div class="spacer"></div>
        <button class="btn btn--sm btn--primary" data-help-close>הבנתי</button>
      </footer>
    </aside>`;
  document.body.appendChild(scrim);

  const close = () => {
    scrim.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(); });
  scrim.querySelectorAll('[data-help-close]').forEach(b => b.addEventListener('click', close));
  scrim.querySelector('[data-help-shortcuts]').addEventListener('click', () => { close(); openShortcuts(); });
  scrim.querySelector('[data-help-tour]').addEventListener('click', () => { close(); startGuidedDemo(); });
  scrim.querySelectorAll('[data-help-go]').forEach(b => b.addEventListener('click', () => {
    const go = b.dataset.helpGo;
    if (go) { close(); navigate(go); }
  }));
  scrim.querySelectorAll('[data-help-act]').forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.helpAct;
    if (!act) return;
    close();
    if (act === 'review') navigate('/workspace?review=1');
    if (act === 'export') navigate('/workspace?export=1');
  }));

  setTimeout(() => scrim.querySelector('[data-help-close]')?.focus(), 40);
  return close;
}

export function openShortcuts() {
  const rows = [
    ['חיפוש מהיר בכל המערכת', 'Ctrl K'],
    ['חיפוש בתמלול', 'Ctrl F'],
    ['נגן / השהה', 'רווח'],
    ['שמירה מקומית', 'Ctrl S'],
    ['החלפת מצב מיקוד', 'Esc'],
    ['פסקה חדשה', 'Enter'],
    ['עזרה במסך הזה', '?'],
    ['סיור מודרך', 'Shift ?']
  ];
  openModal({
    title: 'קיצורי מקלדת',
    sub: 'כל קיצור עובד בכל מקום במערכת, אלא אם צוין אחרת',
    body: `<div class="shortcut-list">${rows.map(([l, k]) => `<div class="shortcut-row"><span>${esc(l)}</span>
      <div class="spacer"></div>${k.split(' ').map(x => `<span class="kbd">${esc(x)}</span>`).join('')}</div>`).join('')}</div>`,
    footer: `<button class="btn btn--primary" data-ok>סגור</button>`,
    onMount(modal, close) {
      modal.querySelector('[data-ok]').addEventListener('click', close);
    }
  });
}

/* ---------------- guided demo ---------------- */
const DEMO = [
  { route: '/dashboard', sel: '.greet-card', title: 'ברוכים הבאים לאולפן', text: 'זה לוח הבקרה: שיעורים, התקדמות ופעולות. מכאן מתחילים כל עבודה.' },
  { route: '/new', sel: '#dropzone', title: '1 · העלאת שיעור', text: 'גוררים קובץ שמע. הקובץ עולה ל-Gemini ומתומלל בשרת.' },
  { route: '/workspace', sel: '.player-card', title: '2 · האזנה וסנכרון', text: 'הנגן והתמלול מסונכרנים. לחיצה על פסקה מנגנת אותה, והפסקה הפעילה מסומנת.' },
  { route: '/workspace', sel: '#reviewBtn', title: '3 · תור האימות', text: 'התמלול מסמן מילים שלא היה בהן ודאות. לוחצים כאן ועוברים עליהן אחת־אחת.' },
  { route: '/workspace', sel: '#sourcesCard', title: '4 · מקורות', text: 'מקורות שזוהו בשיעור, עם זמן וקישור למקור בספריא. אפשר להעתיק גיליון מקורות.' },
  { route: '/workspace', sel: '#exportBtn', title: '5 · ייצוא', text: 'Word, PDF, SRT או טקסט — עם חותמות זמן ומקורות, בעברית וב-RTL.' },
  { route: '/p', sel: '.public-hero', title: '6 · עמוד לשיתוף', text: 'קישור אחד לתלמידים: נגן, תמלול ומקורות, וקטע משותף מהשנייה שבה עצרת.' },
  { route: '/p', sel: null, title: 'סיימת את הסיור', text: 'כל התהליך עובד על שיעור אמיתי. אפשר לחזור לכל מסך, או לפתוח את לוח הפרויקט.' }
];

let demoState = null;

export function startGuidedDemo() {
  if (demoState) return;
  if (!store.state.lessons.length) {
    openModal({
      title: 'צריך שיעור אחד כדי לסייר',
      body: `<p class="tiny muted" style="line-height:1.7">הסיור עובר על שיעור אמיתי — נגן, תמלול, אימות וייצוא. מעלים קובץ שמע ומתמללים, ואז הסיור מלא.</p>`,
      footer: `<button class="btn btn--primary" data-x>לתמלול חדש</button>`,
      onMount(modal, close) { modal.querySelector('[data-x]').addEventListener('click', () => { close(); navigate('/new'); }); }
    });
    return;
  }
  document.querySelectorAll('.gd-card, .gd-spot, .gd-scrim').forEach(n => n.remove());
  const scrim = document.createElement('div');
  scrim.className = 'gd-scrim';
  const spot = document.createElement('div');
  spot.className = 'gd-spot';
  const card = document.createElement('div');
  card.className = 'gd-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-live', 'polite');
  document.body.append(scrim, spot, card);
  demoState = { step: 0, scrim, spot, card };

  const cleanup = () => {
    scrim.remove(); spot.remove(); card.remove();
    window.removeEventListener('resize', place);
    document.removeEventListener('keydown', onKey);
    demoState = null;
    store.update(s => { s.tourSeen = true; });
  };

  const place = () => {
    const st = DEMO[demoState.step];
    const target = st.sel ? document.querySelector(st.sel) : null;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(() => {
        const r = target.getBoundingClientRect();
        spot.style.display = 'block';
        spot.style.insetInlineStart = r.left - 8 + 'px';
        spot.style.top = r.top - 8 + 'px';
        spot.style.width = r.width + 16 + 'px';
        spot.style.height = r.height + 16 + 'px';
      }, 260);
    } else {
      spot.style.display = 'none';
    }
  };

  const paint = () => {
    const st = DEMO[demoState.step];
    card.innerHTML = `
      <div class="gd-card__top">
        <span class="gd-card__step">${demoState.step + 1} / ${DEMO.length}</span>
        <div class="gd-dots">${DEMO.map((_, i) => `<i class="${i === demoState.step ? 'is-on' : ''}"></i>`).join('')}</div>
        <button class="icon-btn" data-gd-x aria-label="סגירת הסיור">${icon('x', 15)}</button>
      </div>
      <h3>${esc(st.title)}</h3>
      <p>${esc(st.text)}</p>
      <div class="gd-card__foot">
        <button class="btn btn--sm btn--ghost" data-gd-skip>יציאה</button>
        <div class="spacer"></div>
        ${demoState.step > 0 ? `<button class="btn btn--sm" data-gd-back>הקודם</button>` : ''}
        <button class="btn btn--sm btn--primary" data-gd-next>${demoState.step === DEMO.length - 1 ? 'סיום' : 'הבא'}</button>
      </div>`;
    card.querySelector('[data-gd-x]').onclick = cleanup;
    card.querySelector('[data-gd-skip]').onclick = cleanup;
    card.querySelector('[data-gd-back]')?.addEventListener('click', () => { demoState.step--; go(); });
    card.querySelector('[data-gd-next]').onclick = () => {
      if (demoState.step === DEMO.length - 1) return cleanup();
      demoState.step++; go();
    };
  };

  const go = () => {
    const st = DEMO[demoState.step];
    if (parseRoutePath() !== st.route.split('?')[0]) navigate(st.route);
    paint();
    setTimeout(place, 520);
  };

  const onKey = e => { if (e.key === 'Escape') cleanup(); };
  window.addEventListener('resize', place);
  document.addEventListener('keydown', onKey);
  go();
  return cleanup;
}

function parseRoutePath() {
  return '/' + ((location.hash || '').replace(/^#/, '').split('?')[0].split('/').filter(Boolean)[0] || 'dashboard');
}

export function helpFor(path) {
  return HELP[path] || HELP['/dashboard'];
}
