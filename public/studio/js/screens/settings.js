import { icon } from '../icons.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { $, $$, esc, toast, confirmDialog, download } from '../ui.js';
import { signOutUser, updateDisplayName, getUser } from '../auth.js';
import { getApiKey, setApiKey, testApiKey, maskKey, hasApiKey } from '../keys.js';
import { deleteAudio } from '../audio.js';

const SECTIONS = [
  { id: 'profile', label: 'פרופיל', icon: 'user' },
  { id: 'api', label: 'מפתח API', icon: 'key' },
  { id: 'work', label: 'ברירות תמלול', icon: 'mic' },
  { id: 'display', label: 'תצוגה', icon: 'eye' },
  { id: 'a11y', label: 'נגישות', icon: 'target' },
  { id: 'data', label: 'נתונים וחשבון', icon: 'database' },
  { id: 'shortcuts', label: 'קיצורי דרך', icon: 'keyboard' }
];

function syncText() {
  const kb = Math.max(1, Math.round(store.bytes() / 1024));
  const size = `${kb} KB מתוך ~1 MB`;
  const label = {
    syncing: 'מסנכרן…',
    saved: 'מעודכן בחשבון',
    error: store.lastError === 'size' ? 'אין מקום בחשבון' : 'שמירה נכשלה — נשמר במחשב',
    idle: 'ממתין לסנכרון'
  }[store.syncState] || 'מעודכן בחשבון';
  return `${label} · ${size}`;
}

export function render() {
  const st = store.state;
  const s = st.settings;
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">הגדרות</div>
      <h1 class="page-title">העדפות העבודה</h1>
      <p class="page-sub">פרופיל, מפתח Gemini, ברירות מחדל לתמלול ותצוגה. השיעורים והתמלולים נשמרים בחשבון שלך בענן ומסונכרנים לכל מחשב.</p>
    </div>
    <div class="page-head__actions">
      <span class="badge badge--${hasApiKey() ? 'green' : 'amber'}">${icon(hasApiKey() ? 'checkCircle' : 'alert', 11)} ${hasApiKey() ? 'מפתח API מחובר' : 'חסר מפתח API'}</span>
    </div>
  </div>

  <div class="settings-layout">
    <nav class="set-rail" aria-label="ניווט הגדרות">
      ${SECTIONS.map((sec, i) => `<button data-sec="${sec.id}" class="${i === 0 ? 'is-active' : ''}">${icon(sec.icon, 15)} ${sec.label}</button>`).join('')}
    </nav>

    <div>
      <section class="set-section card card--pad" id="sec-profile">
        <div class="section-head"><h2>פרופיל</h2><div class="spacer"></div><span class="tiny muted">חשבון Firebase</span></div>
        <div class="profile-strip">
          <span class="avatar avatar--lg">${esc(st.user.initials || 'א')}</span>
          <div><b>${esc(st.user.name)}</b><span>${esc(st.user.email || '')}</span></div>
          <button class="btn btn--sm" id="signOut" style="background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.2);color:#fff">${icon('logOut', 14)} יציאה</button>
        </div>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:14px;margin-top:16px">
          <div class="field"><label class="field__label" for="setName">שם מלא</label>
            <input class="input" id="setName" value="${esc(st.user.name)}"></div>
          <div class="field"><label class="field__label" for="setEmail">דוא״ל (מהחשבון)</label>
            <input class="input" id="setEmail" value="${esc(st.user.email || '')}" dir="ltr" readonly></div>
        </div>
        <div class="field" style="margin-top:14px"><label class="field__label" for="setRole">תפקיד / מוסד</label>
          <input class="input" id="setRole" value="${esc(st.user.role)}"></div>
        <div class="row" style="margin-top:14px;justify-content:flex-end">
          <button class="btn btn--primary" id="saveProfile">${icon('save', 15)} שמירת פרופיל</button>
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-api">
        <div class="section-head"><h2>מפתח Gemini API</h2><div class="spacer"></div><span class="tiny muted">נשמר בדפדפן בלבד</span></div>
        <p class="tiny muted" style="line-height:1.75;margin-bottom:12px">
          התמלול והצ׳אט רצים על המודל של Google עם המפתח האישי שלך. המפתח נשלח לשרת שלנו בכל בקשה ואינו נכתב במסד נתונים.
          אפשר ליצור מפתח ב-<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>.
        </p>
        <div class="grid" style="grid-template-columns:1fr auto;gap:10px;align-items:end">
          <div class="field" style="margin:0">
            <label class="field__label" for="apiKeyInput">מפתח API</label>
            <input class="input" id="apiKeyInput" dir="ltr" placeholder="AIza…" value="${esc(getApiKey())}" autocomplete="off" spellcheck="false">
          </div>
          <div class="row" style="gap:6px">
            <button class="btn" id="testKey">${icon('target', 14)} בדיקה</button>
            <button class="btn btn--primary" id="saveKey">${icon('save', 14)} שמירה</button>
          </div>
        </div>
        <div class="row" style="margin-top:10px;gap:8px">
          <span class="badge badge--${hasApiKey() ? 'green' : 'amber'}">${icon(hasApiKey() ? 'checkCircle' : 'alert', 11)} ${hasApiKey() ? `שמור · ${maskKey(getApiKey())}` : 'לא הוזן מפתח'}</span>
          <div class="spacer"></div>
          <button class="btn btn--sm btn--ghost" id="clearKey">${icon('trash', 13)} הסרת המפתח מהדפדפן</button>
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-work">
        <div class="section-head"><h2>ברירות מחדל לתמלול</h2></div>
        <div class="set-row">
          <div class="set-row__text"><b>מודל תמלול</b><span>ישמש בכל העלאה חדשה, אלא אם תשנה ידנית</span></div>
          <div class="set-row__control">
            <select class="select" id="defModel">
              <option value="accurate" ${s.model === 'accurate' ? 'selected' : ''}>עברית מדויקת</option>
              <option value="fast" ${s.model === 'fast' ? 'selected' : ''}>עברית מהירה</option>
              <option value="multi" ${s.model === 'multi' ? 'selected' : ''}>רב-לשוני</option>
            </select>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>מילון מונחים פעיל</b><span>${store.state.glossary.length} מונחים זמינים</span></div>
          <div class="set-row__control">
            <select class="select" id="defGlossary">
              <option value="torah">מילון תורני כללי</option>
              <option value="parasha">פרשת השבוע</option>
              <option value="none">ללא מילון</option>
            </select>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>שמירה אוטומטית</b><span>שמירת עריכה מקומית כל 2 שניות</span></div>
          <div class="set-row__control">
            <label class="switch"><input type="checkbox" id="setAutosave" ${s.autosave ? 'checked' : ''}>
              <span class="switch__track"><span class="switch__thumb"></span></span></label>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>גלילה אוטומטית בנגן</b><span>העורך עוקב אחרי הפסקה המתנגנת</span></div>
          <div class="set-row__control">
            <label class="switch"><input type="checkbox" id="setAutoScroll" ${s.autoScroll ? 'checked' : ''}>
              <span class="switch__track"><span class="switch__thumb"></span></span></label>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>מהירות השמעה</b><span>ברירת מחדל לפתיחת שיעור</span></div>
          <div class="set-row__control">
            <select class="select" id="defSpeed">
              ${[0.75, 1, 1.25, 1.5].map(v => `<option value="${v}" ${Number(s.defaultSpeed) === v ? 'selected' : ''}>${v}x</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-display">
        <div class="section-head"><h2>תצוגה</h2></div>
        <div class="set-row">
          <div class="set-row__text"><b>ערכת נושא</b><span>מצב בהיר הוא ברירת המחדל</span></div>
          <div class="set-row__control">
            <div class="theme-tiles" style="min-width:300px">
              <button class="theme-tile ${st.theme === 'light' ? 'is-active' : ''}" data-theme="light">
                <span class="theme-tile__preview theme-tile__preview--light"></span><b>בהיר · Paper</b>
              </button>
              <button class="theme-tile ${st.theme === 'dark' ? 'is-active' : ''}" data-theme="dark">
                <span class="theme-tile__preview theme-tile__preview--dark"></span><b>כהה · Midnight</b>
              </button>
            </div>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>גודל טקסט</b><span>משפיע על כל המערכת, כולל גוף התמלול</span></div>
          <div class="set-row__control" style="min-width:260px">
            <div style="width:100%">
              <input type="range" id="fontRange" min="0.9" max="1.2" step="0.05" value="${st.fontSize}" style="width:100%;accent-color:var(--violet)">
              <div class="row tiny muted" style="justify-content:space-between;margin-top:2px"><span>קטן</span><span id="fontVal">${Math.round(st.fontSize * 100)}%</span><span>גדול</span></div>
            </div>
          </div>
        </div>
        <div class="field" style="margin-top:10px">
          <span class="field__label">תצוגה מקדימה</span>
          <div class="font-scale-preview">וַיֵּרָא אֵלָיו ה' בְּאֵלֹנֵי מַמְרֵא — וְהוּא יֹשֵׁב פֶּתַח הָאֹהֶל כְּחֹם הַיּוֹם.</div>
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-a11y">
        <div class="section-head"><h2>נגישות</h2><div class="spacer"></div><span class="tiny muted">חל על כל המערכת</span></div>
        <div class="set-row">
          <div class="set-row__text"><b>הפחתת אנימציות</b><span>מבטל מעברים ואנימציות; מתאים לרגישות לתנועה</span></div>
          <div class="set-row__control">
            <label class="switch"><input type="checkbox" id="setReduceMotion" ${s.reduceMotion ? 'checked' : ''}>
              <span class="switch__track"><span class="switch__thumb"></span></span></label>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>סימון פוקוס חזק</b><span>מסגרת ברורה סביב האלמנט שבפוקוס, לניווט מקלדת</span></div>
          <div class="set-row__control">
            <label class="switch"><input type="checkbox" id="setStrongFocus" ${s.strongFocus ? 'checked' : ''}>
              <span class="switch__track"><span class="switch__thumb"></span></span></label>
          </div>
        </div>
        <div class="set-row" style="border-top:0">
          <div class="set-row__text"><b>תנועה ופוקוס</b><span>בדיקה מהירה: Tab בין הכפתורים, Esc לסגירת חלונות</span></div>
          <div class="set-row__control">
            <button class="btn btn--sm" id="focusTest">${icon('keyboard', 13)} בדיקת מקלדת</button>
          </div>
        </div>
        <div class="tiny muted" style="line-height:1.7;margin-top:2px">
          ${icon('info', 11)} כל הכפתורים והשדות נגישים במקלדת, לחלונות יש ניהול פוקוס, ולטפסים יש תוויות. לא הורץ audit מלא (axe/Lighthouse).
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-data">
        <div class="section-head"><h2>נתונים וחשבון</h2><div class="spacer"></div><span class="tiny muted">${esc(st.user.email || '')}</span></div>
        <div class="set-row">
                      <div class="set-row__text"><b>הנתונים שלך</b><span>${store.state.lessons.length} שיעורים · ${store.state.glossary.length} מונחים · ${Object.keys(store.state.transcripts || {}).length} תמלולים — נשמרים בחשבון שלך בענן</span></div>
          <div class="set-row__control">
            <button class="btn btn--sm" id="exportData">${icon('download', 14)} ייצוא JSON</button>
          </div>
        </div>
        <div class="set-row">
          <div class="set-row__text"><b>שמירה בענן</b><span id="syncStateText">${syncText()}</span></div>
          <div class="set-row__control">
            <button class="btn btn--sm" id="syncNow">${icon('database', 14)} סנכרון עכשיו</button>
          </div>
        </div>
        <div class="set-row" style="border-top:0">
          <div class="set-row__text"><b>מחיקת כל השיעורים</b><span>מוחק מהחשבון את השיעורים והתמלולים, ומהמחשב הזה את ההקלטות. המילון נשמר.</span></div>
          <div class="set-row__control">
            <button class="btn btn--sm btn--danger" id="resetDemo">${icon('trash', 14)} מחיקת השיעורים</button>
          </div>
        </div>
        <div class="set-row" style="border-top:0">
          <div class="set-row__text"><b>יציאה מהחשבון</b><span>אפשר לחזור עם אותו דוא״ל והשיעורים ייפתחו שוב</span></div>
          <div class="set-row__control">
            <button class="btn btn--sm" id="signOut2">${icon('logOut', 14)} יציאה</button>
          </div>
        </div>
        <div class="danger-zone" style="margin-top:6px">
          <div>
            <b>איפה נשמרים הדברים</b>
            <span>השיעורים והתמלולים נשמרים בענן בחשבון שלך (Firebase Firestore, תוכנית חינמית) — אפשר להתחבר מכל מחשב ולמצוא אותם. קבצי ההקלטה עצמם נשמרים במחשב הזה (IndexedDB), כי אחסון קבצים אינו כלול בתוכנית החינמית.</span>
          </div>
        </div>
      </section>

      <section class="set-section card card--pad" id="sec-shortcuts">
        <div class="section-head"><h2>קיצורי דרך</h2></div>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:0 24px">
          ${[
            ['חיפוש מהיר בכל המערכת', 'Ctrl K'],
            ['חיפוש בתמלול', 'Ctrl F'],
            ['נגן / השהה', 'רווח'],
            ['שמירה מקומית', 'Ctrl S'],
            ['סגירת חלון / יציאה ממיקוד', 'Esc'],
            ['פסקה חדשה בעורך', 'Enter'],
            ['שורה חדשה בתוך פסקה', 'Shift Enter'],
            ['ניווט בין תוצאות חיפוש', 'Ctrl ← →']
          ].map(([label, keys]) => `<div class="shortcut-row"><span>${label}</span><div class="spacer"></div>
            ${keys.split(' ').map(k => `<span class="kbd">${k}</span>`).join('')}</div>`).join('')}
        </div>
      </section>
    </div>
  </div>`;
}

export function mount(root) {
  $$('.set-rail [data-sec]').forEach(btn => btn.addEventListener('click', () => {
    $$('.set-rail [data-sec]').forEach(b => b.classList.toggle('is-active', b === btn));
    document.getElementById('sec-' + btn.dataset.sec)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));

  $('#saveProfile').addEventListener('click', async () => {
    const name = $('#setName').value.trim();
    if (name.length < 2) { toast('השם קצר מדי', 'err'); return; }
    store.update(s => {
      s.user.name = name;
      s.user.role = $('#setRole').value.trim() || s.user.role;
      s.user.initials = name.replace(/^(הרב|ד"ר)\s+/, '').split(/\s+/).slice(0, 2).map(w => w[0]).join('');
    });
    try { await updateDisplayName(name); } catch { /* local profile still saved */ }
    window.__akol?.refreshShell();
    toast('הפרופיל נשמר', 'ok');
  });

  const leave = async () => {
    const ok = await confirmDialog({ title: 'לצאת מהמערכת?', body: 'השיעורים נשמרים בחשבון הזה; תוכל לחזור עם אותו דוא״ל.', confirmLabel: 'יציאה' });
    if (!ok) return;
    await signOutUser().catch(() => {});
    navigate('/login', { replace: true });
  };
  $('#signOut').addEventListener('click', leave);
  $('#signOut2').addEventListener('click', leave);

  /* API key */
  const keyInput = $('#apiKeyInput');
  $('#saveKey').addEventListener('click', async () => {
    const key = keyInput.value.trim();
    if (key.length < 20) { toast('המפתח קצר מדי — בדקו שהעתקתם אותו שלם', 'err'); return; }
    const btn = $('#saveKey');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> בודק…';
    try {
      await testApiKey(key);
      setApiKey(key);
      toast('המפתח נשמר ואומת מול גוגל', 'ok');
      setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 600);
    } catch (err) {
      toast(err.message || 'המפתח אינו תקין', 'err', { duration: 6000 });
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${icon('save', 14)} שמירה`;
    }
  });
  $('#testKey').addEventListener('click', async () => {
    const key = keyInput.value.trim() || getApiKey();
    try {
      await testApiKey(key);
      toast('המפתח תקין ופעיל', 'ok');
    } catch (err) {
      toast(err.message || 'המפתח אינו תקין', 'err', { duration: 6000 });
    }
  });
  $('#clearKey').addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'להסיר את המפתח?', body: 'בלי מפתח אי אפשר לתמלל או לשאול את השיעור. אפשר להזין אותו שוב בכל רגע.', confirmLabel: 'הסרה', danger: true });
    if (!ok) return;
    setApiKey('');
    keyInput.value = '';
    toast('המפתח הוסר מהדפדפן', 'ok');
    setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 500);
  });

  const saveSetting = (key, value) => store.update(s => { s.settings[key] = value; });
  $('#defModel').addEventListener('change', e => { saveSetting('model', e.target.value); toast('מודל ברירת המחדל עודכן', 'ok'); });
  $('#defGlossary').addEventListener('change', e => { saveSetting('glossaryId', e.target.value); toast('המילון הפעיל עודכן', 'ok'); });
  $('#defSpeed').addEventListener('change', e => { saveSetting('defaultSpeed', Number(e.target.value)); });
  $('#setAutosave').addEventListener('change', e => saveSetting('autosave', e.target.checked));
  $('#setAutoScroll').addEventListener('change', e => saveSetting('autoScroll', e.target.checked));
  $('#setReduceMotion').addEventListener('change', e => {
    saveSetting('reduceMotion', e.target.checked);
    document.documentElement.classList.toggle('reduce-motion', e.target.checked);
    toast(e.target.checked ? 'האנימציות הופחתו' : 'האנימציות הופעלו מחדש', 'ok', { duration: 1800 });
  });
  $('#setStrongFocus').addEventListener('change', e => {
    saveSetting('strongFocus', e.target.checked);
    document.documentElement.classList.toggle('strong-focus', e.target.checked);
  });
  $('#focusTest').addEventListener('click', () => {
    toast('לחץ Tab כדי לעבור בין הכפתורים. Esc סוגר חלונות. ? פותח קיצורים.', 'info', { duration: 4200 });
    $('#saveProfile').focus();
  });

  $$('.theme-tile[data-theme]').forEach(tile => tile.addEventListener('click', () => {
    const theme = tile.dataset.theme;
    document.documentElement.dataset.theme = theme;
    store.update(s => { s.theme = theme; });
    $$('.theme-tile').forEach(t => t.classList.toggle('is-active', t === tile));
    window.__akol?.syncThemeIcon?.();
    toast(theme === 'dark' ? 'ערכת נושא כהה פעילה' : 'ערכת נושא בהירה פעילה', 'ok');
  }));

  $('#fontRange').addEventListener('input', e => {
    const v = Number(e.target.value);
    document.documentElement.style.setProperty('--fs-scale', String(v));
    $('#fontVal').textContent = Math.round(v * 100) + '%';
    store.update(s => { s.fontSize = v; });
  });

  $('#syncNow').addEventListener('click', async () => {
    const btn = $('#syncNow');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> מסנכרן…';
    await store.sync();
    const ok = store.syncState === 'saved';
    toast(ok ? 'הכל מעודכן בחשבון' : 'הסנכרון נכשל — השינויים שמורים במחשב', ok ? 'ok' : 'err', { duration: 4000 });
    setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 700);
  });

  $('#exportData').addEventListener('click', () => {
    download('hakol-ktov-data.json', JSON.stringify(store.state, null, 2), 'application/json');
    toast('הנתונים יוצאו לקובץ', 'ok');
  });

  $('#resetDemo').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'למחוק את כל השיעורים?',
      body: 'השיעורים והתמלולים יימחקו מהחשבון (ומכל מחשב), וההקלטות מהמחשב הזה. המילון וההעדפות יישארו.',
      confirmLabel: 'מחיקה', danger: true
    });
    if (!ok) return;
    for (const lesson of [...store.state.lessons]) {
      await deleteAudio(lesson.id).catch(() => {});
    }
    store.state.lessons = [];
    store.state.transcripts = {};
    store.state.comments = [];
    store.state.editorDrafts = {};
    store.state.reviews = {};
    store.save();
    toast('כל השיעורים נמחקו', 'ok');
    setTimeout(() => navigate('/dashboard', { replace: true }), 400);
  });
}
