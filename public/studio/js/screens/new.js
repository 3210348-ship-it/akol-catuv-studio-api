import { icon } from '../icons.js';
import { store, uid } from '../store.js';
import { navigate } from '../router.js';
import { $, esc, fmtDuration, toast, openModal } from '../ui.js';
import { GEMINI, MODELS, MODEL_LABELS, FILE_API_LIMIT_MB } from '../config.js';
import { getApiKey, hasApiKey, setApiKey, testApiKey } from '../keys.js';
import { startTranscription, jobStatus, ApiError } from '../api.js';
import { parseSrt, paragraphize, transcriptDuration } from '../srt.js';
import { putAudio } from '../audio.js';
import { FOLDERS } from '../data.js';

const COVERS = ['navy', 'gold', 'violet', 'green'];
const coverFor = seed => COVERS[[...String(seed)].reduce((a, c) => a + c.charCodeAt(0), 0) % COVERS.length];

function mimeOf(file) {
  if (file.type) return file.type;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  return ({
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
    ogg: 'audio/ogg', opus: 'audio/opus', flac: 'audio/flac', webm: 'audio/webm',
    mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp'
  })[ext] || 'audio/mpeg';
}

const durationOf = file => new Promise(resolve => {
  const url = URL.createObjectURL(file);
  const a = document.createElement('audio');
  const done = value => { URL.revokeObjectURL(url); resolve(value); };
  a.preload = 'metadata';
  a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0);
  a.onerror = () => done(0);
  a.src = url;
  setTimeout(() => done(0), 15000);
});

/* ---- Gemini Files API (same flow as the live studio) ---- */
async function uploadToGemini(file, apiKey, onProgress) {
  const mimeType = mimeOf(file);

  const openUpload = async () => {
    const init = await fetch(`${GEMINI}/upload/v1beta/files?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(file.size),
        'X-Goog-Upload-Header-Content-Type': mimeType,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ file: { display_name: file.name } })
    });
    if (!init.ok) {
      let msg = '';
      try { msg = (await init.json())?.error?.message || ''; } catch { /* ignore */ }
      if (init.status === 400 || init.status === 401 || init.status === 403) {
        throw new Error(`מפתח ה-API אינו תקין או שאינו פעיל. ${msg}`);
      }
      throw new Error(`גוגל סירבה לפתוח העלאה (${init.status}). ${msg}`);
    }
    const uploadUrl = init.headers.get('x-goog-upload-url');
    if (!uploadUrl) throw new Error('גוגל לא החזירה כתובת העלאה.');
    return uploadUrl;
  };

  const sendFile = uploadUrl => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.setRequestHeader('X-Goog-Upload-Command', 'upload, finalize');
    xhr.setRequestHeader('X-Goog-Upload-Offset', '0');
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText).file); }
        catch { reject(new Error('תשובת ההעלאה מגוגל אינה קריאה.')); }
      } else {
        const err = new Error(`העלאת השמע נכשלה (${xhr.status}).`);
        err.retryable = xhr.status >= 500;
        reject(err);
      }
    };
    xhr.onerror = () => {
      const err = new Error('ההעלאה לגוגל נכשלה — בדקו את החיבור.');
      err.retryable = true;
      reject(err);
    };
    xhr.send(file);
  });

  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const uploadUrl = await openUpload();
      if (attempt > 1 && onProgress) onProgress(0);
      const uploaded = await sendFile(uploadUrl);
      return { ...uploaded, mimeType };
    } catch (err) {
      lastError = err;
      if (!err.retryable || attempt === 3) throw err;
      await sleep(1500 * attempt);
    }
  }
  throw lastError;
}

async function waitUntilActive(file, apiKey, onTick) {
  let info = file;
  let first = true;
  for (let i = 0; i < 240; i++) {
    if (info.state === 'ACTIVE') return info;
    if (info.state === 'FAILED') throw new Error('גוגל נכשלה בעיבוד קובץ השמע.');
    await new Promise(r => setTimeout(r, first ? 2000 : 5000));
    first = false;
    onTick?.();
    const res = await fetch(`${GEMINI}/v1beta/${info.name}?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) throw new Error('בדיקת מצב הקובץ בגוגל נכשלה.');
    info = await res.json();
  }
  throw new Error('הקובץ לא הוכן לעיבוד בזמן סביר.');
}

async function deleteGeminiFile(file, apiKey) {
  try {
    const id = (file.name || '').match(/files\/[a-zA-Z0-9_-]+/);
    if (id) await fetch(`${GEMINI}/v1beta/${id[0]}?key=${encodeURIComponent(apiKey)}`, { method: 'DELETE' });
  } catch { /* best effort */ }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export function render() {
  const settings = store.state.settings;
  const folders = FOLDERS.filter(f => f.id !== 'all');
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">תמלול חדש</div>
      <h1 class="page-title">שיעור חדש לאולפן</h1>
      <p class="page-sub">מעלים קובץ, בוחרים מודל ומילון, ומתמללים. בסיום נפתחת סביבת העבודה — לאימות המילים, למקורות ולייצוא.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn btn--ghost" data-go="/dashboard">${icon('arrowRight', 16)} חזרה ללוח הבקרה</button>
    </div>
  </div>

  <div class="new-grid">
    <div>
      <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="גרור קובץ שמע לכאן או לחץ לבחירת קובץ">
        <div class="dropzone__icon">${icon('upload', 26)}</div>
        <h3>גרור לכאן קובץ שמע</h3>
        <p>MP3, WAV, M4A, OGG או הקלטה מהטלפון — עד ${FILE_API_LIMIT_MB / 1000}GB. הקובץ נשלח ישירות ל-Gemini.</p>
        <div class="dropzone__actions">
          <button class="btn btn--primary" id="pickFile">${icon('folder', 16)} בחירת קובץ</button>
          <button class="btn" id="keyBtn">${icon('key', 16)} ${hasApiKey() ? 'עדכון מפתח API' : 'הזנת מפתח API'}</button>
        </div>
        <div class="dropzone__hint">הקובץ נשמר בדפדפן שלך ועולה לגוגל רק בלחיצה על „התחל תמלול”</div>
        <input type="file" id="fileInput" accept="audio/*,video/mp4,video/quicktime" hidden>
      </div>

      <div id="fileArea"></div>

      <div class="card card--pad" style="margin-top:16px">
        <div class="section-head" style="margin-bottom:14px">
          <h2>הגדרות השיעור</h2>
          <div class="spacer"></div>
          <button class="btn btn--ghost btn--sm" data-go="/glossary">עריכת המילון ${icon('external', 13)}</button>
        </div>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:14px">
          <div class="field">
            <label class="field__label" for="glossarySel">מילון מונחים</label>
            <select class="select" id="glossarySel">
              <option value="torah">מילון תורני (${store.state.glossary.length} מונחים)</option>
              <option value="none">ללא מילון</option>
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="folderSel">תיקייה</label>
            <select class="select" id="folderSel">
              ${folders.map(f => `<option value="${f.id}" ${f.id === 'parasha' ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field" style="margin-top:16px">
          <label class="field__label" for="prompt">הנחיה אישית <span class="tiny muted">(רשות)</span></label>
          <textarea class="textarea" id="prompt" rows="3" placeholder="שמות רבנים, ספרים או מונחים שצריך לכתוב בדיוק. אפשר להשאיר ריק."></textarea>
          <div class="field__hint tiny muted">ריק כברירת מחדל — התמלול יעבוד לפי המודל והמילון בלבד.</div>
        </div>
      </div>
    </div>

    <aside>
      <div class="card card--pad">
        <div class="section-head" style="margin-bottom:12px"><h2>הגדרות תמלול</h2></div>
        <div class="settings-block">
          <div class="field">
            <span class="field__label">מודל</span>
            <label class="option-card"><input type="radio" name="model" value="accurate" ${settings.model === 'accurate' ? 'checked' : ''}>
              <span class="option-card__text"><b>${MODEL_LABELS.accurate}</b><span>הדיוק הגבוה ביותר · איטי יותר</span></span></label>
            <label class="option-card"><input type="radio" name="model" value="fast" ${settings.model === 'fast' ? 'checked' : ''}>
              <span class="option-card__text"><b>${MODEL_LABELS.fast}</b><span>מהיר · מתאים לשיחות</span></span></label>
            <label class="option-card"><input type="radio" name="model" value="multi" ${settings.model === 'multi' ? 'checked' : ''}>
              <span class="option-card__text"><b>${MODEL_LABELS.multi}</b><span>עברית, אנגלית ויידיש מעורבות</span></span></label>
          </div>

          <div class="field">
            <label class="field__label" for="langSel">שפת השיעור</label>
            <select class="select" id="langSel">
              <option>עברית</option><option>עברית + יידיש</option><option>עברית + אנגלית</option><option>אנגלית</option>
            </select>
          </div>

          <div class="tone-row"><span class="tone-row__text">זיהוי דוברים<small>תיוג „הרב” / „שואל” בתוך הפסקה</small></span>
            <label class="switch"><input type="checkbox" id="setSpeakers" checked><span class="switch__track"><span class="switch__thumb"></span></span></label></div>

          <div class="progress-panel" id="progressPanel" hidden>
            <h4 id="progTitle">מתמלל…</h4>
            <p id="progSub">מכין את הקובץ</p>
            <div class="progress progress--gold"><div class="progress__bar" id="progBar" style="width:2%"></div></div>
            <div class="progress-steps" id="progSteps">
              <div data-step="1">${icon('checkCircle', 12)} העלאת השמע לגוגל</div>
              <div data-step="2">${icon('checkCircle', 12)} הכנת הקובץ לעיבוד</div>
              <div data-step="3">${icon('checkCircle', 12)} תמלול וזיהוי דוברים</div>
              <div data-step="4">${icon('checkCircle', 12)} עריכה לשונית וניקוי זמנים</div>
            </div>
          </div>

          <button class="btn btn--primary btn--lg btn--block" id="startBtn">${icon('mic', 18)} התחל תמלול</button>
          <div class="tiny muted center" style="line-height:1.6">התמלול אמיתי: Gemini מתמללת את הקובץ שלך.<br>אפשר לסגור את הלשונית — התמלול ממשיך בשרת.</div>
        </div>
      </div>

    </aside>
  </div>`;
}

export function mount(root) {
  let file = null;
  let running = false;
  let duration = 0;
  const dz = $('#dropzone');
  const input = $('#fileInput');
  const fileArea = $('#fileArea');

  const paintFile = () => {
    if (!file) { fileArea.innerHTML = ''; return; }
    fileArea.innerHTML = `<div class="file-pill">
      <span class="file-pill__icon">${icon('headphones', 18)}</span>
      <span class="file-pill__main">
        <span class="file-pill__name">${esc(file.name)}</span>
        <span class="file-pill__meta">${(file.size / (1024 * 1024)).toFixed(1)}MB · ${duration ? fmtDuration(duration) : 'בודק אורך'} · ${esc(mimeOf(file))}</span>
        <span class="file-pill__bar"><span class="file-pill__fill" style="width:100%"></span></span>
      </span>
      <span class="badge badge--green">${icon('check', 11)} נקרא</span>
      <button class="icon-btn" id="removeFile" aria-label="הסר קובץ">${icon('x', 15)}</button>
    </div>`;
    $('#removeFile').addEventListener('click', () => { file = null; duration = 0; paintFile(); });
  };

  const useFile = async f => {
    if (!f) return;
    if (f.size > FILE_API_LIMIT_MB * 1024 * 1024) {
      toast(`הקובץ גדול מ-${FILE_API_LIMIT_MB / 1000}GB`, 'err');
      return;
    }
    if (!/^(audio|video)\//.test(mimeOf(f)) && !mimeOf(f).startsWith('audio')) {
      toast('הקובץ אינו קובץ שמע או וידאו נתמך', 'err');
      return;
    }
    file = f;
    duration = 0;
    paintFile();
    duration = await durationOf(f);
    paintFile();
    toast('הקובץ נקרא — אפשר להתחיל', 'ok', { duration: 1800 });
  };

  dz.addEventListener('click', e => { if (e.target.closest('button')) return; input.click(); });
  dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  $('#pickFile').addEventListener('click', e => { e.stopPropagation(); input.click(); });
  input.addEventListener('change', () => { if (input.files[0]) useFile(input.files[0]); });
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('is-drag'); }));
  dz.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) useFile(f); });

  /* API key */
  const askKey = onDone => {
    const m = openModal({
      title: 'מפתח Gemini API',
      sub: 'המפתח נשמר בדפדפן שלך ואינו נכתב בשרת. אפשר להשיג מפתח ב-Google AI Studio.',
      body: `<div class="field">
          <label class="field__label" for="keyInput">מפתח API</label>
          <input class="input" id="keyInput" dir="ltr" placeholder="AIza…" value="${esc(getApiKey())}" autocomplete="off" spellcheck="false">
          <div class="field__hint tiny muted">המפתח משמש לתמלול ולצ׳אט. בלי מפתח אין תמלול.</div>
        </div>
        <div class="tiny" style="margin-top:10px;line-height:1.7;color:var(--muted)">
          ${icon('external', 11)} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">יצירת מפתח ב-Google AI Studio</a>
        </div>`,
      footer: `<button class="btn" data-x>ביטול</button><div class="spacer"></div><button class="btn btn--primary" data-save>${icon('check', 14)} שמירה ובדיקה</button>`,
      onMount(modal, close) {
        const inp = modal.querySelector('#keyInput');
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('[data-save]').addEventListener('click', async () => {
          const key = inp.value.trim();
          if (key.length < 20) { toast('המפתח קצר מדי', 'err'); inp.focus(); return; }
          const btn = modal.querySelector('[data-save]');
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner"></span> בודק…';
          try {
            await testApiKey(key);
            setApiKey(key);
            toast('המפתח נשמר ואומת מול גוגל', 'ok');
            close();
            onDone?.();
          } catch (err) {
            btn.disabled = false;
            btn.innerHTML = `${icon('check', 14)} שמירה ובדיקה`;
            toast(err.message || 'המפתח אינו תקין', 'err', { duration: 5000 });
          }
        });
      }
    });
    return m;
  };

  $('#keyBtn').addEventListener('click', () => askKey(() => {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }));

  /* progress helpers */
  const panel = $('#progressPanel');
  const setStep = idx => {
    panel.querySelectorAll('[data-step]').forEach(el => {
      const n = Number(el.dataset.step);
      el.classList.toggle('is-done', n < idx);
      el.classList.toggle('is-now', n === idx);
    });
  };
  const setPct = pct => { $('#progBar').style.width = `${Math.max(2, Math.min(100, pct))}%`; };

  /* One dropped request should not throw away a transcription that is still
     running on the server — retry briefly before giving up. */
  const pollJob = async id => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await jobStatus(id);
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        const fatal = status === 401 || status === 403 || status === 404;
        if (fatal || attempt >= 5) throw err;
        await sleep(2000 + attempt * 2000);
      }
    }
  };

  /* the real job */
  const run = async () => {
    const apiKey = getApiKey();
    if (!apiKey) { askKey(); return; }
    if (!file) {
      toast('צריך לבחור קובץ שמע לפני שמתחילים', 'err');
      dz.style.borderColor = 'var(--red)';
      setTimeout(() => { dz.style.borderColor = ''; }, 1400);
      dz.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    running = true;
    const btn = $('#startBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> מתמלל…';
    panel.hidden = false;
    setStep(1); setPct(3);
    $('#progTitle').textContent = 'מעלה את השמע…';
    $('#progSub').textContent = 'הקובץ נשלח ישירות ל-Gemini Files API';

    let geminiFile = null;
    try {
      geminiFile = await uploadToGemini(file, apiKey, pct => {
        setPct(3 + pct * 0.22);
        $('#progSub').textContent = `מעלה… ${pct}%`;
      });
      setStep(2); setPct(27);
      $('#progTitle').textContent = 'מכין את הקובץ…';
      $('#progSub').textContent = 'גוגל קוראת את השמע ומכינה אותו לתמלול';
      geminiFile = await waitUntilActive(geminiFile, apiKey, () => setPct(27 + Math.random() * 4));

      setStep(3); setPct(34);
      $('#progTitle').textContent = 'מתמלל…';
      $('#progSub').textContent = 'השרת מריץ תמלול מלא. שיעור ארוך יכול לקחת דקות רבות.';

      const model = document.querySelector('input[name="model"]:checked')?.value || 'accurate';
      const useGlossary = $('#glossarySel').value !== 'none';
      const promptText = $('#prompt').value.trim();
      const glossaryCtx = [
        promptText,
        useGlossary
          ? store.state.glossary.map(g => `${g.term}${g.variants ? ` (${g.variants})` : ''}`).join(', ')
          : ''
      ].filter(Boolean).join('\n');

      const { jobId } = await startTranscription({
        fileUri: geminiFile.uri,
        mimeType: geminiFile.mimeType,
        modelName: MODELS[model]?.id,
        glossaryCtx: glossaryCtx.slice(0, 8000),
        durationSec: Math.round(duration) || undefined,
        language: $('#langSel').value,
        speakers: $('#setSpeakers').checked,
        apiKey
      });

      let job = null;
      let ticks = 0;
      while (true) {
        await sleep(ticks === 0 ? 2500 : 4000);
        ticks++;
        job = await pollJob(jobId);
        setPct(Math.min(92, 36 + ticks * 1.1));
        if (job.status === 'processing') {
          $('#progSub').textContent = ticks < 3
            ? 'המודל מאזין ומתמלל…'
            : `עובד… ${Math.floor(ticks * 4 / 60)}:${String((ticks * 4) % 60).padStart(2, '0')} מתמלול`;
          continue;
        }
        if (job.status === 'error') throw new Error(job.error || 'התמלול נכשל בשרת.');
        break;
      }

      setStep(4); setPct(94);
      $('#progTitle').textContent = 'בונה את התמלול…';
      $('#progSub').textContent = 'מפצל לפסקאות ומסנכרן חותמות זמן';

      const srt = job.result?.text || '';
      const cues = parseSrt(srt);
      if (!cues.length) throw new Error('לא התקבל תמלול עם חותמות זמן. נסו שוב או בדקו את איכות השמע.');
      const paragraphs = paragraphize(cues, { gap: 1.8 });
      const total = Math.round(transcriptDuration(cues, duration));
      const words = paragraphs.reduce((a, p) => a + p.text.split(/\s+/).filter(Boolean).length, 0);

      const base = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim();
      const lesson = {
        id: uid('l'),
        title: base ? base.slice(0, 90) : 'שיעור חדש',
        date: new Date().toISOString().slice(0, 10),
        duration: total,
        status: 'ready',
        folder: $('#folderSel').value || 'parasha',
        tags: [FOLDERS.find(f => f.id === $('#folderSel').value)?.name || 'שיעור'],
        words,
        lang: $('#langSel').value,
        model: MODEL_LABELS[model],
        excerpt: paragraphs[0].text.slice(0, 140),
        cover: coverFor(file.name),
        progress: 100,
        transcriptId: null,
        hasAudio: true,
        truncated: !!job.result?.truncated
      };
      lesson.transcriptId = lesson.id;

      store.addLesson(lesson, {
        duration: total,
        paragraphs,
        srt,
        sources: [],
        model: MODELS[model]?.id,
        warning: job.result?.warning || '',
        createdAt: Date.now()
      });
      await putAudio(lesson.id, file).catch(() => {});

      setPct(100);
      $('#progTitle').textContent = 'התמלול מוכן';
      setStep(5);
      toast(job.result?.truncated ? 'התמלול הושלם חלקית — גוגל קטעה את התשובה' : 'התמלול הושלם — פותח את סביבת העבודה', job.result?.truncated ? 'info' : 'ok', { duration: 4200 });
      setTimeout(() => navigate(`/workspace/${lesson.id}`), 700);
    } catch (err) {
      console.error(err);
      running = false;
      btn.disabled = false;
      btn.innerHTML = `${icon('mic', 18)} התחל תמלול`;
      const message = err instanceof ApiError ? err.message : (err.message || 'התמלול נכשל');
      $('#progTitle').textContent = 'התמלול לא הושלם';
      $('#progSub').textContent = message;
      toast(message, 'err', { duration: 7000 });
      if (/מפתח/.test(message)) askKey();
    } finally {
      if (geminiFile) deleteGeminiFile(geminiFile, apiKey);
    }
  };

  $('#startBtn').addEventListener('click', () => { if (!running) run(); });
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));

  if (!hasApiKey()) {
    setTimeout(() => toast('כדי לתמלל צריך מפתח Gemini אישי — לחצו „הזנת מפתח API”', 'info', { duration: 6000 }), 700);
  }
}
