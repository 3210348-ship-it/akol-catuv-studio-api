import { icon } from '../icons.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { $, $$, esc, md, toast, confirmDialog, copyText, openMenu } from '../ui.js';
import { AI_SUGGESTIONS } from '../data.js';
import { chat, ApiError } from '../api.js';
import { getApiKey, hasApiKey, testApiKey } from '../keys.js';

const TOOL_MAP = [
  { key: 'summary', label: 'סיכום השיעור', icon: 'fileText', prompt: 'סכם את השיעור בעשרה סעיפים, בשפה שלי, עם זמני התחלה לכל סעיף.' },
  { key: 'sources', label: 'חילוץ מקורות', icon: 'quote', prompt: 'חלץ את כל המקורות שהוזכרו בשיעור (פסוקים, מדרשים, מפרשים, גמרא), לפי סדר הופעתם, עם הזמן בכל מקור.' },
  { key: 'topics', label: 'חלוקה לנושאים', icon: 'layers', prompt: 'חלק את השיעור לנושאים ותתי-נושאים, עם זמני התחלה.' },
  { key: 'language', label: 'תיקון לשוני', icon: 'type', prompt: 'עבור על התמלול ותקן פיסוק ומשפטים קרועים, בלי לשנות את הניסוח של הרב. החזר רשימת תיקונים בלבד.' },
  { key: 'abstract', label: 'תקציר קצר', icon: 'alignRight', prompt: 'כתוב תקציר קצר של השיעור — עד חמישה משפטים.' },
  { key: 'questions', label: 'שאלות על השיעור', icon: 'message', prompt: 'נסח חמש שאלות לבדיקת הבנה של השיעור, עם תשובה קצרה לכל שאלה.' }
];

export function render(route = {}) {
  const lessons = store.state.lessons.filter(l => l.status !== 'processing');
  const current = store.lesson(route.query?.lesson) || lessons[0];
  const tr = current ? store.transcript(current.id) : null;
  const words = tr ? tr.paragraphs.reduce((a, p) => a + p.text.split(/\s+/).filter(Boolean).length, 0) : 0;
  const history = (current && store.state.aiHistory?.[current.id]) || [];
  const keyReady = hasApiKey();

  return `
  <div class="page-head" style="margin-bottom:16px">
    <div>
      <div class="eyebrow">מרכז AI</div>
      <h1 class="page-title">שאל את השיעור</h1>
      <p class="page-sub">סיכום, מקורות, נושאים ותיקון לשוני — מתוך התמלול הפתוח, בעזרת Gemini. כל בקשה נשלחת דרך השרת עם מפתח ה-API שלך.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn" id="lessonBtn">${icon('book', 16)} <span id="lessonLabel">${esc(current?.title || 'בחר שיעור')}</span> ${icon('chevronDown', 14)}</button>
      <button class="btn btn--ghost" id="clearChat" data-tip="ניקוי השיחה">${icon('refresh', 16)}</button>
    </div>
  </div>

  ${!current ? `<div class="card card--pad"><div class="empty">
      <span class="empty__icon">${icon('sparkles', 22)}</span>
      <div class="empty__title">אין עדיין תמלול לשיחה</div>
      <div class="empty__text">מעלים שיעור, מתמללים — ואז אפשר לסכם ולחלץ מקורות מתוכו.</div>
      <button class="btn btn--primary btn--sm" data-go="/new">${icon('plus', 14)} תמלול חדש</button>
    </div></div>` : `
  <div class="ai-grid">
    <section class="chat-panel">
      <header class="chat-head">
        <span class="chat-head__avatar">${icon('sparkles', 17)}</span>
        <div>
          <b>עוזר העריכה</b>
          <span>מחובר לתמלול · ${esc(current?.title?.split('·')[0] || 'שיעור')}</span>
        </div>
        <div class="spacer"></div>
        <span class="badge badge--${keyReady ? 'green' : 'amber'}">${icon(keyReady ? 'checkCircle' : 'alert', 11)} ${keyReady ? 'מחובר למודל' : 'חסר מפתח API'}</span>
      </header>

      <div class="chat-stream" id="chatStream"></div>

      <div class="chat-compose">
        <div class="chat-compose__row">
          <textarea id="chatInput" rows="1" placeholder="שאל על השיעור, בקש סיכום או מקורות…" aria-label="הודעת צ'אט"></textarea>
          <button class="btn btn--primary" id="sendBtn" aria-label="שליחה">${icon('send', 17)}</button>
        </div>
        <div class="chat-compose__hint">${icon('keyboard', 11)} Enter לשליחה · Shift+Enter לשורה חדשה · התשובות מגיעות ממודל Gemini</div>
      </div>
    </section>

    <aside class="ai-tools">
      <div class="ai-tool-group">
        <h3>${icon('wand', 13)} כלים על השיעור</h3>
        ${TOOL_MAP.map(t => `<button class="ai-tool" data-tool="${t.key}">
          <span class="ai-tool__icon">${icon(t.icon, 14)}</span>
          <span><b>${t.label}</b><span>${esc(t.prompt.slice(0, 46))}…</span></span>
          ${icon('chevronLeft', 14)}
        </button>`).join('')}
      </div>
      <div class="ai-tool-group">
        <h3>${icon('info', 13)} איך זה עובד</h3>
        <div class="ai-demo-note">
          ${icon('shield', 13)}
          <div>התמלול נשלח כהקשר למודל דרך השרת שלנו, עם מפתח ה-Gemini שלך. התשובה מוצגת כאן ולא נשמרת בשרת.</div>
        </div>
        <div class="tiny muted" style="margin-top:9px;line-height:1.7">
          זמנים בתשובה (למשל <span class="mono">00:05:49</span>) הם קישורים — לחיצה פותחת את השיעור שם.
        </div>
      </div>
      <div class="ai-tool-group">
        <h3>${icon('layers', 13)} הקשר נוכחי</h3>
        <div class="match-card">
          <div class="match-card__row"><span>שיעור</span><b style="text-align:end">${esc(current?.title || '—')}</b></div>
          <div class="match-card__row"><span>משך</span><b>${Math.floor((current?.duration || 0) / 60)}:${String((current?.duration || 0) % 60).padStart(2, '0')}</b></div>
          <div class="match-card__row"><span>מילים</span><b>${words.toLocaleString('he-IL')}</b></div>
          <div class="match-card__row"><span>הודעות בשיחה</span><b id="msgCount">${history.length}</b></div>
        </div>
      </div>
    </aside>
  </div>`}`;
}

export function mount(root, params = {}) {
  const lesson = store.lesson(params.query?.lesson) || store.state.lessons.find(l => l.status !== 'processing');
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
  if (!lesson) return;

  const stream = $('#chatStream');
  const input = $('#chatInput');
  const lessonId = lesson.id;
  const tr = store.transcript(lessonId);
  const paragraphs = tr ? tr.paragraphs : [];
  let busy = false;

  store.state.aiHistory = store.state.aiHistory || {};
  let messages = (store.state.aiHistory[lessonId] || []).slice();

  const saveHistory = () => {
    store.state.aiHistory[lessonId] = messages;
    store.save();
  };

  const linkTimecodes = src => String(src).replace(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g, (full, a, b, c) => {
    const sec = c != null ? (+a) * 3600 + (+b) * 60 + (+c) : (+a) * 60 + (+b);
    if (sec > 12 * 3600) return full;
    return `<button class="cite" data-t="${sec}" title="פתיחת השיעור בזמן הזה">${icon('playCircle', 10)} ${full}</button>`;
  });

  const bubble = (role, html, { footer = true, onRegen } = {}) => {
    const wrap = document.createElement('div');
    wrap.className = `bubble ${role === 'user' ? 'bubble--user' : ''}`;
    const linked = role === 'assistant' ? linkTimecodes(html) : html;
    wrap.innerHTML = `${role === 'user' ? '' : `<span class="bubble__avatar">${icon('sparkles', 14)}</span>`}
      <div class="bubble__body">${linked}
        ${role === 'assistant' && footer ? `<div class="bubble__foot">
          <span>${icon('sparkles', 10)} Gemini</span>
          <button data-copy>${icon('copy', 10)} העתקה</button>
          <button data-open>${icon('playCircle', 10)} פתח בשיעור</button>
          ${onRegen ? `<button data-regen>${icon('refresh', 10)} נסח מחדש</button>` : ''}
        </div>` : ''}
      </div>`;
    stream.appendChild(wrap);
    if (role === 'assistant') {
      wrap.querySelector('[data-copy]')?.addEventListener('click', async () => {
        const ok = await copyText(wrap.querySelector('.bubble__body').innerText);
        toast(ok ? 'התשובה הועתקה' : 'ההעתקה נחסמה', ok ? 'ok' : 'err');
      });
      wrap.querySelector('[data-open]')?.addEventListener('click', () => navigate(`/workspace/${lessonId}`));
      wrap.querySelector('[data-regen]')?.addEventListener('click', () => onRegen());
      wrap.querySelectorAll('.cite').forEach(b => b.addEventListener('click', () => {
        navigate(`/workspace/${lessonId}?t=${b.dataset.t}`);
      }));
    }
    stream.scrollTop = stream.scrollHeight;
    return wrap;
  };

  const paintEmpty = () => {
    stream.innerHTML = `
      <div class="chat-empty">
        <h3>איך אפשר לעזור?</h3>
        <p>בחר כלי מהצד, או שאל שאלה חופשית על השיעור הפתוח.</p>
        <div class="chat-suggestions">
          ${AI_SUGGESTIONS.map(s => `<button class="chat-suggestion" data-s="${s.title}">
            <b>${icon(s.icon, 12)} ${s.title}</b>
            <span>${s.desc}</span>
          </button>`).join('')}
        </div>
      </div>`;
    stream.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
      const item = AI_SUGGESTIONS.find(s => s.title === b.dataset.s);
      send(item.prompt);
    }));
  };

  const paintHistory = () => {
    if (!messages.length) return paintEmpty();
    stream.innerHTML = '';
    messages.forEach(m => bubble(m.role, m.html || esc(m.text)));
  };

  const askModel = async (text, regen) => {
    const apiKey = getApiKey();
    if (!apiKey) {
      toast('צריך מפתח Gemini — מוסיפים אותו בהגדרות', 'err', { duration: 4200 });
      navigate('/settings');
      return;
    }
    if (busy) return;
    busy = true;
    const q = text.trim();
    if (!q) { busy = false; toast('כתוב שאלה קודם', 'err'); return; }

    if (!regen) {
      messages.push({ role: 'user', text: q, html: esc(q) });
      paintHistory();
      input.value = '';
      input.style.height = 'auto';
    }
    $('#msgCount') && ($('#msgCount').textContent = String(messages.length));

    const typing = document.createElement('div');
    typing.className = 'bubble';
    typing.innerHTML = `<span class="bubble__avatar">${icon('sparkles', 14)}</span><div class="bubble__body"><div class="typing-bubble"><i></i><i></i><i></i></div></div>`;
    stream.appendChild(typing);
    stream.scrollTop = stream.scrollHeight;

    try {
      const history = messages
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .slice(-8)
        .map(m => ({ role: m.role, text: m.text || '' }));
      const { text: answer } = await chat({
        apiKey,
        lessonTitle: lesson.title,
        subs: paragraphs.slice(0, 150).map(p => ({ t: p.t, text: p.text })),
        history: history.slice(0, -1),
        prompt: q
      });
      typing.remove();
      const html = md(String(answer || '').trim() || 'המודל החזיר תשובה ריקה.');
      messages.push({ role: 'assistant', text: String(answer || ''), html });
      bubble('assistant', html, { onRegen: () => askModel(q, true) });
      saveHistory();
    } catch (err) {
      typing.remove();
      const message = err instanceof ApiError
        ? err.message
        : (err?.message || 'הבקשה למודל נכשלה.');
      if (/מפתח/.test(message)) toast(message, 'err', { duration: 6000 });
      messages.push({ role: 'assistant', text: message, html: `<p class="muted">${esc(message)}</p>` });
      bubble('assistant', `<p class="muted">${esc(message)}</p>`, { footer: false });
      saveHistory();
    } finally {
      busy = false;
      stream.scrollTop = stream.scrollHeight;
    }
  };

  const send = (text, forcedKey) => {
    void forcedKey;
    askModel(text, false);
  };

  const submit = () => send(input.value);
  $('#sendBtn').addEventListener('click', submit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(120, input.scrollHeight) + 'px';
  });

  $$('[data-tool]').forEach(btn => btn.addEventListener('click', () => {
    const t = TOOL_MAP.find(x => x.key === btn.dataset.tool);
    if (t) send(t.prompt, t.key);
  }));

  $('#clearChat').addEventListener('click', async () => {
    if (!messages.length) { toast('השיחה כבר ריקה', 'info'); return; }
    const ok = await confirmDialog({ title: 'לנקות את השיחה?', body: 'כל ההודעות בשיחה הזו יימחקו. אפשר להתחיל שיחה חדשה בכל רגע.', confirmLabel: 'ניקוי' });
    if (!ok) return;
    messages = [];
    delete store.state.aiHistory[lessonId];
    store.save();
    paintHistory();
    $('#msgCount').textContent = '0';
    toast('השיחה נוקתה', 'ok');
  });

  $('#lessonBtn').addEventListener('click', e => {
    openMenu(e.currentTarget, store.state.lessons.map(l => ({
      label: l.title,
      icon: l.id === lessonId ? 'check' : 'book',
      onClick: () => { navigate(`/ai?lesson=${l.id}`); }
    })), { align: 'end' });
  });

  paintHistory();

  if (!hasApiKey()) {
    testApiKey().catch(() => {});
    toast('כדי לשאול את השיעור צריך מפתח Gemini — הגדרות → מפתח API', 'info', { duration: 6000 });
  }
}
