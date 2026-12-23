import { icon } from '../icons.js';
import { store, canEdit, canComment, role } from '../store.js';
import { navigate } from '../router.js';
import {
  $, $$, esc, fmtClock, fmtDuration, fmtDate, toast, openMenu, download,
  copyText, debounce, countWords, confirmDialog, openModal
} from '../ui.js';
import { reviewItemsFor, reviewPending, markUncertain, replaceInElement, sourcesFor, sefariaUrl } from '../insights.js';
import { buildTxt, buildSrt, buildDocHtml, printPdf, shareUrl } from '../export.js';
import { getAudio } from '../audio.js';
import { chaptersFor } from '../srt.js';
import { openHelp } from '../help.js';

const transcriptOf = lesson => store.transcript(lesson.id) || { paragraphs: [], duration: lesson.duration || 0, sources: [] };

function paragraphHtml(p, lessonId, lessonTitle) {
  const draft = store.state.editorDrafts?.[lessonId]?.[p.id];
  const html = draft != null ? draft : markUncertain(esc(p.text), p.id, lessonId);
  return `<div class="paragraph" data-p="${p.id}" data-t="${p.t}">
    <span class="paragraph__time">${fmtClock(p.t)}</span>
    <div class="paragraph__body" contenteditable="${canEdit()}" spellcheck="true" data-pid="${p.id}">${html}</div>
  </div>`;
}

const commentsFor = lessonId => (store.state.comments || []).filter(c => c.lessonId === lessonId);
const openComments = lessonId => commentsFor(lessonId).filter(c => !c.resolved).length;

export function render(route = {}) {
  const lesson = store.lesson((route.params || [])[0]) || store.state.lessons[0];
  if (!lesson) {
    return `<div class="empty"><span class="empty__icon">${icon('mic', 22)}</span>
      <div class="empty__title">עוד אין שיעור בסביבת העבודה</div>
      <div class="empty__text">מעלים קובץ שמע ומתמללים — ואז כל הכלים כאן עובדים על התמלול האמיתי.</div>
      <button class="btn btn--primary btn--sm" style="margin-top:8px" data-go="/new">${icon('plus', 14)} תמלול חדש</button></div>`;
  }
  const TR = transcriptOf(lesson);
  const PARAS = TR.paragraphs || [];
  const REVIEW_ITEMS = reviewItemsFor(lesson.id);
  const SOURCES = sourcesFor(lesson.id);
  const CHAPTERS = chaptersFor(PARAS);
  const words = PARAS.reduce((a, p) => a + countWords(p.text), 0);
  const pending = reviewPending(lesson.id).length;
  const editable = canEdit();
  const cCount = openComments(lesson.id);
  const cmts = commentsFor(lesson.id);

  return `
  <div class="workspace ${editable ? '' : 'is-viewer'}" id="workspace" data-lesson="${lesson.id}">
    <div class="ws-toolbar">
      <button class="icon-btn" data-back aria-label="חזרה לספרייה">${icon('arrowRight', 18)}</button>
      <div class="ws-toolbar__title">
        <b>${esc(lesson.title)}</b>
        <span>${fmtDate(lesson.date)} · ${fmtDuration(lesson.duration)} · ${esc(lesson.model)}</span>
      </div>
      <div class="spacer"></div>
      ${editable ? `<button class="btn btn--sm btn--violet" id="reviewBtn" data-tip="עבור על המילים שלא אומתו">
        ${icon('target', 15)} תור אימות <span class="pill" id="reviewCount">${pending}</span>
      </button>` : `<span class="badge badge--neutral">${icon('eye', 11)} צפייה בלבד</span>`}
      <button class="icon-btn icon-btn--bd" id="shareBtn" data-tip="שיתוף ועמוד ציבורי" aria-label="שיתוף">${icon('link', 16)}</button>
      <button class="icon-btn icon-btn--bd" id="helpBtnWs" data-tip="עזרה במסך הזה" aria-label="עזרה">${icon('info', 16)}</button>
      <button class="btn btn--sm" id="exportBtn">${icon('download', 15)} ייצוא</button>
      <button class="btn btn--primary btn--sm" data-go="/ai?lesson=${lesson.id}">${icon('sparkles', 15)} מרכז AI</button>
    </div>

    <div class="flow-bar" aria-label="שלבי העבודה">
      <button class="flow-step is-done" data-flow="top"><i>1</i><span>תמלול</span><b>מוכן</b></button>
      <span class="flow-sep"></span>
      <button class="flow-step ${pending ? 'is-next' : 'is-done'}" data-flow="review"><i>2</i><span>אימות</span><b id="flowReview">${pending ? pending + ' מילים' : 'הושלם'}</b></button>
      <span class="flow-sep"></span>
      <button class="flow-step is-done" data-flow="sources"><i>3</i><span>מקורות</span><b>${SOURCES.length} זוהו</b></button>
      <span class="flow-sep"></span>
      <button class="flow-step" data-flow="export"><i>4</i><span>ייצוא</span><b>לשליחה</b></button>
      <div class="spacer"></div>
      <span class="flow-hint">${icon('info', 12)} ${pending ? 'השלב הבא: עבור על המילים שלא אומתו' : 'התמלול מאומת — אפשר לייצא'}</span>
    </div>

    <div class="find-bar" id="findBar">
      ${icon('search', 15)}
      <input class="input" id="findInput" placeholder="חיפוש בתמלול…" aria-label="חיפוש בתמלול">
      <input class="input" id="replaceInput" placeholder="החלפה ב…" aria-label="טקסט להחלפה" style="width:150px">
      <span class="find-bar__count" id="findCount">0 תוצאות</span>
      <button class="btn btn--sm" id="findPrev" aria-label="הקודם">${icon('chevronRight', 14)}</button>
      <button class="btn btn--sm" id="findNext" aria-label="הבא">${icon('chevronLeft', 14)}</button>
      <button class="btn btn--sm" id="replaceOne">החלף</button>
      <button class="btn btn--sm btn--gold" id="replaceAll">החלף הכל</button>
      <div class="spacer"></div>
      <button class="icon-btn" id="findClose" aria-label="סגור חיפוש">${icon('x', 15)}</button>
    </div>

    <div class="ws-body">
      <aside class="ws-audio">
        <div class="player-card">
          <div class="player-card__head">
            ${icon('headphones', 15)}
            <b>נגן השיעור</b>
            <span class="badge badge--gold" id="audioBadge">${TR.hasAudio || lesson.hasAudio ? 'הקלטה מקורית' : 'ללא שמע'}</span>
          </div>
          <div class="waveform" id="waveform" role="slider" tabindex="0" aria-label="ציר זמן השמעה" aria-valuemin="0" aria-valuemax="${lesson.duration}" aria-valuenow="0">
            <canvas id="waveCanvas" height="76"></canvas>
            <span class="waveform__hover" id="waveHover"></span>
          </div>
          <div class="player-times">
            <span><b id="curTime">0:00</b></span>
            <span id="totalTime">${fmtClock(lesson.duration)}</span>
          </div>
          <div class="player-controls">
            <button class="icon-btn" id="back15" aria-label="חזרה 15 שניות" data-tip="15 שניות אחורה">${icon('rewind', 18)}</button>
            <button class="play-btn" id="playBtn" aria-label="נגן">${icon('play', 20)}</button>
            <button class="icon-btn" id="fwd15" aria-label="קדימה 15 שניות" data-tip="15 שניות קדימה">${icon('forward', 18)}</button>
          </div>
          <div class="player-extra">
            <button class="rate-btn" id="rateBtn">${icon('clock', 12)} <span id="rateLabel">1x</span> ${icon('chevronDown', 12)}</button>
            <label class="switch" style="gap:7px">
              <input type="checkbox" id="autoScroll" checked>
              <span class="switch__track"><span class="switch__thumb"></span></span>
              <span class="switch__text tiny">גלילה אוטומטית</span>
            </label>
            <button class="icon-btn" id="volBtn" aria-label="עוצמת שמע" data-tip="עוצמת שמע">${icon('volume', 16)}</button>
          </div>
        </div>

        <div class="card card--pad" style="padding:13px">
          <div class="row" style="margin-bottom:8px">
            <b style="font-size:12px">פרקים</b>
            <div class="spacer"></div>
            <span class="tiny muted">${CHAPTERS.length} פרקים</span>
          </div>
          <div class="chapter-list" id="chapters">
            ${CHAPTERS.map((c, i) => `<button class="chapter" data-seek="${c.t}">
              <span class="chapter__num">${i + 1}</span>
              <span>${esc(c.name)}</span>
              <time>${fmtClock(c.t)}</time>
            </button>`).join('')}
          </div>
        </div>

        <div class="card ws-tabs" id="sourcesCard">
          <div class="ws-tabs__head" role="tablist" aria-label="מידע על השיעור">
            <button class="ws-tab is-active" data-tab="sources" role="tab">${icon('quote', 13)} מקורות <span class="tab-n">${SOURCES.length}</span></button>
            <button class="ws-tab" data-tab="comments" role="tab">${icon('message', 13)} הערות <span class="tab-n" id="tabCommentsN">${cCount}</span></button>
            <button class="ws-tab" data-tab="terms" role="tab">${icon('book', 13)} מונחים</button>
          </div>
          <div class="ws-tab-pane is-active" data-pane="sources">
            <div class="source-list">
              ${SOURCES.length ? SOURCES.map(s => `<div class="source-row">
                <a class="source-row__main" href="${sefariaUrl(s.ref)}" target="_blank" rel="noopener noreferrer" title="פתיחה בספריא">
                  <span class="source-row__kind">${esc(s.kind)}</span>
                  <span class="source-row__label">${esc(s.label)}</span>
                  <span class="source-row__time">${fmtClock(s.t)}</span>
                  ${icon('external', 11)}
                </a>
                <button class="icon-btn" data-seek="${s.t}" aria-label="השמעת המקור">${icon('playCircle', 14)}</button>
              </div>`).join('') : `<div class="tiny muted" style="padding:14px 6px;text-align:center;line-height:1.7">
                בשיעור הזה לא זוהו מקורות עם מראה מקום. אפשר לחפש ידנית במרכז ה-AI: „חלץ את כל המקורות שהוזכרו”.
              </div>`}
            </div>
            <div class="ws-tab-foot">
              <span class="tiny muted">${icon('info', 11)} קישורים אמיתיים לספריא</span>
              <div class="spacer"></div>
              <button class="btn btn--sm btn--ghost" id="sheetBtn">${icon('fileText', 13)} גיליון מקורות</button>
            </div>
          </div>
          <div class="ws-tab-pane" data-pane="comments">
            <div class="comment-list" id="commentList">
              ${cmts.length ? cmts.map(c => `<div class="comment ${c.resolved ? 'is-resolved' : ''}" data-c="${c.id}">
                <div class="comment__head">
                  <span class="avatar avatar--sm">${esc(c.initials)}</span>
                  <b>${esc(c.author)}</b>
                  <span class="tiny muted">${esc(c.role)} · ${esc(c.time)}</span>
                </div>
                <p>${esc(c.text)}</p>
                <div class="comment__foot">
                  <button class="tiny" data-cseek="${c.pid}">${icon('playCircle', 11)} לפסקה</button>
                  <div class="spacer"></div>
                  ${canComment() ? `<button class="tiny ${c.resolved ? '' : 'is-ok'}" data-resolve="${c.id}">
                    ${c.resolved ? 'בטל סימון' : icon('check', 11) + ' סמן כטופל'}</button>` : `<span class="tiny muted">${c.resolved ? 'טופל' : 'פתוח'}</span>`}
                </div>
              </div>`).join('') : `<div class="tiny muted" style="padding:14px 6px;text-align:center">אין הערות בשיעור הזה</div>`}
            </div>
            ${canComment() ? `<button class="btn btn--sm btn--block" id="addCommentBtn" style="margin-top:8px">${icon('plus', 13)} הערה חדשה</button>` : ''}
          </div>
          <div class="ws-tab-pane" data-pane="terms">
            <div class="row row--wrap" style="gap:5px;padding:4px 2px">
              ${store.state.glossary.slice(0, 8).map(g => `<span class="chip" style="height:24px;font-size:11px">${esc(g.term)}</span>`).join('')}
            </div>
            <div class="ws-tab-foot"><span class="tiny muted">מונחים שהתמלול מזהה</span><div class="spacer"></div>
              <button class="tiny" data-go="/glossary">למילון ${icon('chevronLeft', 11)}</button></div>
          </div>
        </div>

        <div class="card card--pad" style="padding:13px">
          <div class="row" style="margin-bottom:9px"><b style="font-size:12px">נתוני התמלול</b></div>
          <div class="match-card">
            <div class="match-card__row"><span>מילים</span><b>${words.toLocaleString('he-IL')}</b></div>
            <div class="match-card__row"><span>פסקאות</span><b>${PARAS.length}</b></div>
            <div class="match-card__row"><span>זמן קריאה</span><b>${Math.ceil(words / 200)} דק׳</b></div>
            <div class="match-card__row"><span>מודל</span><b>${esc(lesson.model || '—')}</b></div>
            <div class="match-card__row"><span>סטטוס</span><b>${lesson.status === 'review' ? 'לבדיקה' : 'מוכן'}</b></div>
          </div>
          <div class="tiny muted" style="margin-top:9px;line-height:1.6">${icon('info', 11)} ${lesson.hasAudio ? 'השמע הוא הקובץ שהעליתם, נשמר בדפדפן הזה.' : 'לא נשמר קובץ שמע לשיעור הזה — הנגן מציג ציר זמן בלבד.'}</div>
        </div>
      </aside>

      <div class="ws-editor-wrap">
        <div class="editor-head">
          <span class="badge badge--violet">${icon('check', 11)} תמלול</span>
          <span class="save-state" id="saveState">${icon('checkCircle', 13)} <span>נשמר אוטומטית</span></span>
          <span class="tiny muted" id="editState">עריכה ישירה — כל שינוי נשמר מקומית</span>
          <div class="spacer"></div>
          ${editable ? `
            <button class="icon-btn" id="findBtn" data-tip="חיפוש והחלפה (Ctrl+F)" aria-label="חיפוש">${icon('search', 16)}</button>
            <button class="icon-btn" id="markBtn" data-tip="סימון מילים נבחרות" aria-label="סימון">${icon('star', 16)}</button>
            <button class="icon-btn" id="splitBtn" data-tip="פסקה חדשה" aria-label="פסקה חדשה">${icon('scissors', 16)}</button>
          ` : ''}
          <button class="icon-btn" id="focusBtn" data-tip="מצב מיקוד" aria-label="מצב מיקוד">${icon('maximize', 16)}</button>
        </div>

        <div class="review-pane" id="reviewPane" hidden>
          <div class="review-head">
            <div>
              <div class="eyebrow">תור אימות</div>
              <h2 id="reviewTitle">בדיקת ודאות</h2>
            </div>
            <div class="spacer"></div>
            <button class="btn btn--sm" id="reviewExit">${icon('edit', 14)} חזרה לעורך</button>
          </div>
          <div class="progress review-progress"><div class="progress__bar" id="reviewBar" style="width:0%"></div></div>
          <div class="review-body" id="reviewBody"></div>
        </div>

        <div class="editor-scroll" id="editorScroll">
          <div class="editor-page" id="editorPage">
            <div class="editor-page__head">
              <h1>${esc(lesson.title)}</h1>
              <div class="editor-page__meta">
                <span>${icon('calendar', 12)} ${fmtDate(lesson.date)}</span><i>·</i>
                <span>${icon('clock', 12)} ${fmtDuration(lesson.duration)}</span><i>·</i>
                <span>${icon('users', 12)} 2 דוברים</span><i>·</i>
                <span>${icon('target', 12)} ${esc(lesson.model)}</span>
              </div>
            </div>
            <div id="paragraphs">
              ${PARAS.map(p => paragraphHtml(p, lesson.id)).join('')}
            </div>
            <div class="tiny muted" style="text-align:center;padding:26px 0 0">
              סוף התמלול · ${words.toLocaleString('he-IL')} מילים
            </div>
          </div>
        </div>

        <div class="editor-foot">
          <span><b id="wordCount">${words.toLocaleString('he-IL')}</b> מילים</span>
          <span>·</span>
          <span id="activeLabel">פסקה 1 מתוך ${PARAS.length}</span>
          <div class="spacer"></div>
          <span class="tiny">${icon('keyboard', 12)} רווח לניגון · Ctrl+F לחיפוש · ? לעזרה</span>
        </div>
      </div>
    </div>
  </div>`;
}

export function mount(root, route = {}) {
  const workspace = root.querySelector('#workspace');
  if (!workspace) return;
  const lessonId = workspace.dataset.lesson;
  const lesson = store.lesson(lessonId) || store.state.lessons[0];
  const duration = lesson.duration;
  const REVIEW_ITEMS = reviewItemsFor(lesson.id);
  const SOURCES = sourcesFor(lesson.id);
  const TR = transcriptOf(lesson);
  const editable = canEdit();

  let time = 0, playing = false, rate = 1, lastTs = 0, timerId = null;
  let activeIndex = 0, searchHits = [], hitIndex = -1;
  let reviewStep = 0;

  const paraEls = () => Array.from(root.querySelectorAll('.paragraph'));
  let paraData = paraEls().map(el => ({ el, t: +el.dataset.t, body: el.querySelector('.paragraph__body') }));
  let total = duration;
  let audio = null;
  let audioUrl = null;

  /* סמן מילים לא ודאיות גם בפסקאות שכבר נערכו (טיוטה) */
  const markEditedParagraphs = () => {
    const decided = store.state.reviews || {};
    paraData.forEach(p => {
      if (p.body.querySelector('.conf-word')) return;
      const items = REVIEW_ITEMS.filter(it => it.pid === p.body.dataset.pid && !decided[it.id]);
      items.forEach(it => {
        const walker = document.createTreeWalker(p.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const i = node.nodeValue.indexOf(it.word);
          if (i === -1) continue;
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + it.word.length);
          const mark = document.createElement('mark');
          mark.className = 'conf-word';
          mark.dataset.rv = it.id;
          mark.tabIndex = 0;
          mark.setAttribute('role', 'button');
          mark.setAttribute('aria-label', 'מילה שזוהתה כלא ודאית');
          try { range.surroundContents(mark); } catch { break; }
          break;
        }
      });
    });
  };
  markEditedParagraphs();

  /* ---------- waveform ---------- */
  const canvas = root.querySelector('#waveCanvas');
  const wave = root.querySelector('#waveform');
  const hover = root.querySelector('#waveHover');
  const ctx = canvas.getContext('2d');
  let bars = [];

  const buildBars = () => {
    const w = wave.clientWidth || 360;
    const n = Math.max(60, Math.floor(w / 3.2));
    bars = Array.from({ length: n }, (_, i) => {
      const base = Math.sin(i * 0.31) * 0.22 + Math.sin(i * 0.07 + 1.2) * 0.34 + Math.sin(i * 1.7) * 0.10;
      return Math.min(1, Math.max(0.12, 0.45 + base + (i % 7 === 0 ? 0.22 : 0)));
    });
  };
  const drawWave = (progress = 0) => {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = wave.clientWidth, h = 76;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const gap = 2, bw = Math.max(1.4, (w / bars.length) - gap);
    const playedColor = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#B99A61';
    const restColor = 'rgba(123,129,144,.32)';
    const mid = h / 2;
    bars.forEach((v, i) => {
      const x = i * (bw + gap) + gap / 2;
      const bh = Math.max(3, v * (h - 16));
      const fromStart = 1 - (i / Math.max(1, bars.length - 1));
      ctx.fillStyle = fromStart <= progress ? playedColor : restColor;
      const r = Math.min(bw / 2, 1.6);
      ctx.beginPath();
      ctx.roundRect(x, mid - bh / 2, bw, bh, r);
      ctx.fill();
    });
    if (progress > 0) {
      const x = w - progress * w;
      ctx.strokeStyle = playedColor;
      ctx.globalAlpha = .55;
      ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x, h - 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };
  buildBars();
  requestAnimationFrame(() => drawWave(0));
  const onResize = () => { buildBars(); drawWave(time / total); };
  window.addEventListener('resize', onResize);

  /* ---------- playback ---------- */
  const curEl = root.querySelector('#curTime');
  const activeLabel = root.querySelector('#activeLabel');
  const playBtn = root.querySelector('#playBtn');

  const setActive = (idx, { scroll = true } = {}) => {
    paraData.forEach((p, i) => p.el.classList.toggle('is-active', i === idx));
    activeIndex = idx;
    if (activeLabel) activeLabel.textContent = `פסקה ${idx + 1} מתוך ${paraData.length}`;
    if (scroll && root.querySelector('#autoScroll')?.checked) {
      const el = paraData[idx]?.el;
      const scroller = root.querySelector('#editorScroll');
      if (el && scroller) {
        const top = el.offsetTop - scroller.clientHeight / 2 + el.offsetHeight / 2;
        scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  };

  const tick = () => {
    if (!playing) return;
    if (audio && !audio.paused) {
      time = Math.min(total, audio.currentTime);
    } else {
      const now = performance.now();
      time = Math.min(total, time + ((now - lastTs) / 1000) * rate);
      lastTs = now;
    }
    paintTime();
    if (time >= total - 0.05) pause();
  };
  const paintTime = () => {
    curEl.textContent = fmtClock(time);
    drawWave(time / total);
    const idx = paraData.findIndex((p, i) => {
      const next = paraData[i + 1];
      return time >= p.t && (!next || time < next.t);
    });
    if (idx >= 0 && idx !== activeIndex) setActive(idx);
  };
  const play = () => {
    if (time >= total - 0.4) time = 0;
    playing = true;
    lastTs = performance.now();
    if (audio) {
      try { audio.currentTime = time; audio.playbackRate = rate; audio.play().catch(() => {}); } catch { /* ignore */ }
    }
    if (timerId) clearInterval(timerId);
    timerId = setInterval(tick, 120);
    playBtn.innerHTML = icon('pause', 20);
    playBtn.setAttribute('aria-label', 'השהה');
  };
  const pause = () => {
    playing = false;
    if (audio && !audio.paused) { try { audio.pause(); } catch { /* ignore */ } }
    if (timerId) clearInterval(timerId);
    timerId = null;
    playBtn.innerHTML = icon('play', 20);
    playBtn.setAttribute('aria-label', 'נגן');
  };
  const seek = (t, { resume = false } = {}) => {
    time = Math.max(0, Math.min(total, t));
    if (audio) { try { audio.currentTime = time; } catch { /* ignore */ } }
    paintTime();
    if (resume) play();
  };

  /* ---------- the real recording ---------- */
  const totalTimeEl = root.querySelector('#totalTime');
  (async () => {
    if (!lesson.hasAudio) return;
    const blob = await getAudio(lesson.id).catch(() => null);
    if (!blob) return;
    audioUrl = URL.createObjectURL(blob);
    audio = new Audio(audioUrl);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        total = audio.duration;
        if (totalTimeEl) totalTimeEl.textContent = fmtClock(total);
        drawWave(time / total);
      }
    });
    audio.addEventListener('ended', () => { pause(); time = 0; paintTime(); });
    try { audio.currentTime = time; audio.playbackRate = rate; } catch { /* ignore */ }
  })();

  playBtn.addEventListener('click', () => playing ? pause() : play());
  root.querySelector('#back15').addEventListener('click', () => seek(time - 15));
  root.querySelector('#fwd15').addEventListener('click', () => seek(time + 15));

  wave.addEventListener('click', e => {
    const r = wave.getBoundingClientRect();
    seek((1 - (e.clientX - r.left) / r.width) * total);
  });
  wave.addEventListener('mousemove', e => {
    const r = wave.getBoundingClientRect();
    hover.style.insetInlineStart = `${r.width - (e.clientX - r.left)}px`;
  });
  wave.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') seek(time - 5);
    if (e.key === 'ArrowRight') seek(time + 5);
  });

  const rateLabel = root.querySelector('#rateLabel');
  root.querySelector('#rateBtn').addEventListener('click', e => {
    const items = [0.5, 0.75, 1, 1.25, 1.5, 2].map(r => ({
      label: `${r}x${r === 1 ? ' (רגיל)' : ''}`, key: String(r), onClick: () => {
        rate = r; rateLabel.textContent = r + 'x';
        if (audio) { try { audio.playbackRate = r; } catch { /* ignore */ } }
        toast(`מהירות השמעה: ${r}x`, 'info', { duration: 1600 });
      }
    }));
    openMenu(e.currentTarget, items);
  });

  root.querySelector('#volBtn').addEventListener('click', () => {
    if (!audio) { toast('לא נשמר קובץ שמע לשיעור הזה', 'info'); return; }
    audio.muted = !audio.muted;
    toast(audio.muted ? 'השמע הושתק' : 'השמע הופעל', 'info', { duration: 1400 });
    root.querySelector('#volBtn').innerHTML = icon(audio.muted ? 'volumeX' : 'volume', 16);
  });

  root.querySelectorAll('[data-seek]').forEach(btn => btn.addEventListener('click', () => {
    const t = +btn.dataset.seek;
    seek(t);
    root.querySelectorAll('.chapter').forEach(c => c.classList.toggle('is-active', c === btn));
  }));

  root.querySelectorAll('.chapter').forEach(c => c.addEventListener('click', () => {
    root.querySelectorAll('.chapter').forEach(x => x.classList.toggle('is-active', x === c));
  }));

  /* ---------- tabs ---------- */
  const switchTab = name => {
    root.querySelectorAll('.ws-tab').forEach(b => {
      b.classList.toggle('is-active', b.dataset.tab === name);
      b.setAttribute('aria-selected', String(b.dataset.tab === name));
    });
    root.querySelectorAll('.ws-tab-pane').forEach(p => p.classList.toggle('is-active', p.dataset.pane === name));
  };
  root.querySelectorAll('.ws-tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  const paintComments = () => {
    const list = root.querySelector('#commentList');
    if (!list) return;
    const cmts = commentsFor(lessonId);
    list.innerHTML = cmts.length ? cmts.map(c => `<div class="comment ${c.resolved ? 'is-resolved' : ''}" data-c="${c.id}">
        <div class="comment__head">
          <span class="avatar avatar--sm">${esc(c.initials)}</span>
          <b>${esc(c.author)}</b>
          <span class="tiny muted">${esc(c.role)} · ${esc(c.time)}</span>
        </div>
        <p>${esc(c.text)}</p>
        <div class="comment__foot">
          <button class="tiny" data-cseek="${c.pid}">${icon('playCircle', 11)} לפסקה</button>
          <div class="spacer"></div>
          ${canComment() ? `<button class="tiny ${c.resolved ? '' : 'is-ok'}" data-resolve="${c.id}">
            ${c.resolved ? 'בטל סימון' : icon('check', 11) + ' סמן כטופל'}</button>` : `<span class="tiny muted">${c.resolved ? 'טופל' : 'פתוח'}</span>`}
        </div>
      </div>`).join('') : `<div class="tiny muted" style="padding:14px 6px;text-align:center">אין הערות בשיעור הזה</div>`;
    const n = root.querySelector('#tabCommentsN');
    if (n) n.textContent = String(openComments(lessonId));
    bindComments();
  };

  const bindComments = () => {
    $$('[data-resolve]', root).forEach(b => b.addEventListener('click', () => {
      const c = store.state.comments.find(x => x.id === b.dataset.resolve);
      if (!c || !canComment()) return;
      c.resolved = !c.resolved;
      store.save();
      paintComments();
      toast(c.resolved ? 'ההערה סומנה כטופלה' : 'ההערה נפתחה מחדש', 'ok', { duration: 1600 });
    }));
    $$('[data-cseek]', root).forEach(b => b.addEventListener('click', () => {
      const idx = paraData.findIndex(p => p.body.dataset.pid === b.dataset.cseek);
      if (idx >= 0) { seek(paraData[idx].t); setActive(idx); }
      else toast('הפסקה לא נמצאה בתמלול', 'info');
    }));
  };
  bindComments();

  const addComment = () => {
    if (!canComment()) return;
    const activePid = paraData[activeIndex]?.body?.dataset.pid || 'p1';
    openModal({
      title: 'הערה חדשה',
      sub: 'ההערה תוצג למגיה לצד הפסקה',
      body: `<div class="field"><label class="field__label" for="cmP">פסקה</label>
        <select class="select" id="cmP">${paraData.map((p, i) => `<option value="${p.body.dataset.pid}" ${p.body.dataset.pid === activePid ? 'selected' : ''}>
          פסקה ${i + 1} · ${fmtClock(p.t)}</option>`).join('')}</select></div>
        <div class="field" style="margin-top:12px"><label class="field__label" for="cmT">ההערה</label>
        <textarea class="textarea" id="cmT" placeholder="מה צריך לבדוק או לשנות?"></textarea></div>`,
      footer: `<button class="btn" data-x>ביטול</button><button class="btn btn--primary" data-ok>הוספת הערה</button>`,
      onMount(modal, close) {
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('[data-ok]').addEventListener('click', () => {
          const text = modal.querySelector('#cmT').value.trim();
          if (text.length < 2) { toast('כתוב את ההערה', 'err'); return; }
          store.state.comments.unshift({
            id: 'c' + Date.now(), lessonId, pid: modal.querySelector('#cmP').value,
            author: store.state.user.name, initials: store.state.user.initials || 'דכ',
            role: role().label, text, time: 'עכשיו', resolved: false
          });
          store.save();
          close(); paintComments(); switchTab('comments');
          toast('ההערה נוספה', 'ok');
        });
      }
    });
  };
  root.querySelector('#addCommentBtn')?.addEventListener('click', addComment);

  /* ---------- review queue ---------- */
  const reviewPane = root.querySelector('#reviewPane');
  const reviewBody = root.querySelector('#reviewBody');
  const reviewTitle = root.querySelector('#reviewTitle');
  const reviewBar = root.querySelector('#reviewBar');
  const reviewBtn = root.querySelector('#reviewBtn');
  const decidedCount = () => REVIEW_ITEMS.length - reviewPending(lesson.id).length;

  const paintBadge = () => {
    const n = reviewPending(lesson.id).length;
    const pill = root.querySelector('#reviewCount');
    if (pill) pill.textContent = String(n);
    const flow = root.querySelector('#flowReview');
    if (flow) flow.textContent = n ? `${n} מילים` : 'הושלם';
    const step = root.querySelector('[data-flow="review"]');
    if (step) {
      step.classList.toggle('is-done', !n);
      step.classList.toggle('is-next', !!n);
    }
    if (reviewBtn) reviewBtn.classList.toggle('is-clear', !n);
  };

  const openReview = (index) => {
    if (!editable) return;
    reviewStep = Math.max(0, Math.min(index || 0, REVIEW_ITEMS.length - 1));
    workspace.classList.add('is-review');
    reviewPane.hidden = false;
    paintReview();
    setTimeout(() => reviewPane.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };
  const closeReview = () => {
    workspace.classList.remove('is-review');
    reviewPane.hidden = true;
    persistDraft();
    setSaveState('saved');
    paintBadge();
  };

  const paintReview = () => {
    const st = store.state.reviews || {};
    const pending = REVIEW_ITEMS.filter(it => !st[it.id]);
    reviewBar.style.width = `${(decidedCount() / REVIEW_ITEMS.length) * 100}%`;
    if (!pending.length || reviewStep >= REVIEW_ITEMS.length) {
      reviewTitle.textContent = 'הכול אומת';
      reviewBody.innerHTML = `<div class="review-done">
        <span class="review-done__mark">${icon('checkCircle', 40)}</span>
        <h3>סיימת את תור האימות</h3>
        <p>${REVIEW_ITEMS.length} מילים נבדקו. התמלול מוכן לשלב הבא — מקורות וייצוא.</p>
        <div class="row" style="justify-content:center;margin-top:14px">
          <button class="btn" data-done-exit>${icon('edit', 15)} חזרה לעורך</button>
          <button class="btn btn--primary" data-done-sources>${icon('quote', 15)} למקורות</button>
          <button class="btn" data-done-export>${icon('download', 15)} ייצוא</button>
        </div>
      </div>`;
      reviewBody.querySelector('[data-done-exit]').onclick = closeReview;
      reviewBody.querySelector('[data-done-sources]').onclick = () => { closeReview(); switchTab('sources'); root.querySelector('#sourcesCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      reviewBody.querySelector('[data-done-export]').onclick = () => { closeReview(); openExport(); };
      return;
    }
    // advance to next pending item
    while (reviewStep < REVIEW_ITEMS.length && st[REVIEW_ITEMS[reviewStep].id]) reviewStep++;
    const item = REVIEW_ITEMS[reviewStep];
    if (!item) return paintReview();
    const i = REVIEW_ITEMS.indexOf(item);
    reviewTitle.textContent = `מילה ${i + 1} מתוך ${REVIEW_ITEMS.length}`;
    const conf = Math.round(item.conf * 100);
    const ctxHtml = esc(item.context).replace(esc(item.word), `<mark>${esc(item.word)}</mark>`);

    reviewBody.innerHTML = `<div class="review-card">
      <div class="review-card__tags">
        <span class="badge badge--${conf < 65 ? 'red' : 'amber'}">ודאות ${conf}%</span>
        <span class="badge badge--neutral">${esc(item.reason)}</span>
        <span class="badge badge--gold">${fmtClock(item.t)}</span>
      </div>
      <p class="review-context">${ctxHtml}</p>
      <div class="review-compare">
        <div class="review-compare__col"><span>בתמלול</span><b class="is-wrong">${esc(item.word)}</b></div>
        <div class="review-compare__arrow">${icon('arrowLeft', 18)}</div>
        <div class="review-compare__col"><span>הצעה</span><b class="is-fix">${esc(item.suggestion)}</b></div>
      </div>
      <div class="review-actions">
        <button class="btn" data-rv-ok>${icon('check', 14)} נכון כפי שזה</button>
        <button class="btn btn--primary" data-rv-fix>${icon('sparkles', 14)} אשר את ההצעה</button>
        <button class="btn" data-rv-manual>${icon('edit', 14)} תיקון ידני</button>
        <div class="spacer"></div>
        <button class="btn btn--ghost" data-rv-skip>דלג</button>
      </div>
      <div class="review-manual" id="reviewManual" hidden>
        <input class="input" id="reviewInput" value="${esc(item.suggestion)}" aria-label="תיקון ידני">
        <button class="btn btn--primary" data-rv-save>שמירה</button>
      </div>
      <div class="review-hear">${icon('headphones', 13)}
        <button data-rv-hear>השמע את הקטע · ${fmtClock(item.t)}</button>
      </div>
    </div>`;

    const decide = (value, applyText) => {
      if (applyText) {
        const body = root.querySelector(`.paragraph__body[data-pid="${item.pid}"]`);
        if (body && replaceInElement(body, item.word, applyText)) {
          body.querySelectorAll(`.conf-word[data-rv="${item.id}"]`).forEach(m => m.replaceWith(...m.childNodes));
          applyText && null;
        }
        persistDraft();
        setSaveState('saved');
        updateWords();
      } else {
        const mark = root.querySelector(`.conf-word[data-rv="${item.id}"]`);
        if (mark) mark.replaceWith(...mark.childNodes);
      }
      store.state.reviews[item.id] = value;
      store.save();
      paintBadge();
      reviewStep = i + 1;
      paintReview();
    };

    reviewBody.querySelector('[data-rv-ok]').onclick = () => decide('ok');
    reviewBody.querySelector('[data-rv-fix]').onclick = () => {
      decide('fixed', item.suggestion);
      toast(`עודכן: ${item.word} → ${item.suggestion}`, 'ok', { duration: 2200 });
    };
    reviewBody.querySelector('[data-rv-skip]').onclick = () => { store.state.reviews[item.id] = 'skipped'; store.save(); reviewStep = i + 1; paintBadge(); paintReview(); };
    reviewBody.querySelector('[data-rv-manual]').onclick = () => {
      const box = reviewBody.querySelector('#reviewManual');
      box.hidden = false;
      reviewBody.querySelector('#reviewInput').focus();
    };
    reviewBody.querySelector('[data-rv-save]').onclick = () => {
      const v = reviewBody.querySelector('#reviewInput').value.trim();
      if (v) decide('fixed', v);
    };
    reviewBody.querySelector('[data-rv-hear]').onclick = () => { seek(item.t, { resume: true }); };
  };

  reviewBtn?.addEventListener('click', () => openReview(0));
  root.querySelector('#reviewExit').addEventListener('click', closeReview);

  /* ---------- editor ---------- */
  const saveState = root.querySelector('#saveState');
  const persistDraft = () => {
    const drafts = store.state.editorDrafts || (store.state.editorDrafts = {});
    drafts[lessonId] = {};
    root.querySelectorAll('.paragraph__body').forEach(body => {
      drafts[lessonId][body.dataset.pid] = body.innerHTML;
    });
    store.save();
  };
  const setSaveState = () => {
    if (!saveState) return;
    saveState.classList.remove('is-saving');
    saveState.innerHTML = `${icon('checkCircle', 13)} <span>נשמר · ${new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</span>`;
  };
  const updateWords = () => {
    const words = paraData.reduce((a, p) => a + countWords(p.body.innerText), 0);
    const el = root.querySelector('#wordCount');
    if (el) el.textContent = words.toLocaleString('he-IL');
  };
  const onInput = debounce(() => { persistDraft(); setSaveState(); }, 900);

  paraData.forEach((p, i) => {
    p.body.addEventListener('focus', () => {
      p.el.classList.add('is-typing');
      setActive(i, { scroll: false });
    });
    p.body.addEventListener('blur', () => p.el.classList.remove('is-typing'));
    p.body.addEventListener('input', () => {
      if (saveState) {
        saveState.classList.add('is-saving');
        saveState.innerHTML = `${icon('refresh', 13)} <span>שומר…</span>`;
      }
      onInput(); updateWords();
    });
    p.body.addEventListener('keydown', e => {
      if (e.key === 'Escape') p.body.blur();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        insertParagraphAfter(i);
      }
    });
    p.el.addEventListener('click', e => {
      if (e.target.closest('.conf-word')) return;
      if (document.activeElement === p.body) return;
      seek(p.t);
      setActive(i);
    });
  });

  root.querySelector('#paragraphs').addEventListener('click', e => {
    const conf = e.target.closest('.conf-word');
    if (!conf || !editable) return;
    e.stopPropagation();
    const idx = REVIEW_ITEMS.findIndex(it => it.id === conf.dataset.rv);
    if (idx >= 0) openReview(idx);
  });
  root.querySelector('#paragraphs').addEventListener('keydown', e => {
    const conf = e.target.closest('.conf-word');
    if (!conf || !editable) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const idx = REVIEW_ITEMS.findIndex(it => it.id === conf.dataset.rv);
      if (idx >= 0) openReview(idx);
    }
  });

  const insertParagraphAfter = index => {
    if (!editable) return;
    const current = paraData[index];
    const sel = window.getSelection();
    let after = '';
    if (sel && sel.rangeCount && current.body.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const tail = document.createRange();
      tail.selectNodeContents(current.body);
      tail.setStart(range.endContainer, range.endOffset);
      after = tail.toString();
      tail.deleteContents();
    }
    const stamp = Date.now();
    const at = Math.min(total, current.t + 24);
    const html = `<div class="paragraph" data-p="new${stamp}" data-t="${at}">
        <span class="paragraph__time">${fmtClock(at)}</span>
        <div class="paragraph__body" contenteditable="true" data-pid="new${stamp}">${after ? esc(after.trim()) : ''}</div>
      </div>`;
    current.el.insertAdjacentHTML('afterend', html);
    persistDraft();
    setSaveState();
    toast('נוספה פסקה חדשה', 'ok');
    const newBody = current.el.nextElementSibling.querySelector('.paragraph__body');
    newBody.focus();
    paraData = paraEls().map(el => ({ el, t: +el.dataset.t, body: el.querySelector('.paragraph__body') }));
  };

  root.querySelector('#splitBtn')?.addEventListener('click', () => {
    const active = paraData[activeIndex];
    if (active) insertParagraphAfter(activeIndex);
  });

  root.querySelector('#markBtn')?.addEventListener('click', () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      toast('סמן קודם טקסט בתמלול, ואז לחץ על הסימון', 'info');
      return;
    }
    const range = sel.getRangeAt(0);
    const host = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    if (!host.closest('.paragraph__body')) { toast('אפשר לסמן רק טקסט בתמלול', 'err'); return; }
    const mark = document.createElement('mark');
    try {
      range.surroundContents(mark);
      persistDraft(); setSaveState();
      toast('המילים סומנו', 'ok', { duration: 1800 });
    } catch {
      toast('הסימון לא נתמך בבחירה חוצת פסקאות', 'err');
    }
  });

  root.querySelector('#focusBtn').addEventListener('click', e => {
    const on = workspace.classList.toggle('is-focus');
    e.currentTarget.innerHTML = icon(on ? 'minimize' : 'maximize', 17);
    e.currentTarget.classList.toggle('is-on', on);
    setTimeout(onResize, 260);
  });

  /* ---------- find & replace ---------- */
  const findBar = root.querySelector('#findBar');
  const findInput = root.querySelector('#findInput');
  const replaceInput = root.querySelector('#replaceInput');
  const findCount = root.querySelector('#findCount');
  const openFind = () => {
    if (!findBar) return;
    findBar.classList.add('is-open');
    findInput.focus();
    findInput.select();
  };
  const closeFind = () => {
    findBar.classList.remove('is-open');
    searchHits = []; hitIndex = -1;
    findCount.textContent = '0 תוצאות';
    try { CSS.highlights?.delete('find'); } catch {}
  };
  root.querySelector('#findBtn')?.addEventListener('click', () => findBar.classList.contains('is-open') ? closeFind() : openFind());
  root.querySelector('#findClose')?.addEventListener('click', closeFind);

  const textNodesOf = el => {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) out.push(n);
    return out;
  };
  const highlightHits = (q, active) => {
    if (!q) return;
    try {
      if (!CSS.highlights) return;
      const ranges = searchHits.map(h => {
        const r = document.createRange();
        r.setStart(h.node, h.start);
        r.setEnd(h.node, h.start + h.len);
        return r;
      });
      CSS.highlights.set('find', new Highlight(...ranges));
      if (ranges[active]) CSS.highlights.set('find-current', new Highlight(ranges[active]));
    } catch {}
  };
  const runSearch = () => {
    const q = findInput.value.trim();
    searchHits = [];
    paraData.forEach(p => {
      const tn = textNodesOf(p.body);
      const full = tn.map(n => n.nodeValue).join('');
      if (!q) return;
      let i = full.indexOf(q);
      while (i !== -1) {
        let acc = 0;
        for (const node of tn) {
          if (i >= acc && i < acc + node.nodeValue.length) {
            searchHits.push({ node, start: i - acc, len: q.length, pid: p.body.dataset.pid });
            break;
          }
          acc += node.nodeValue.length;
        }
        i = full.indexOf(q, i + q.length);
      }
    });
    hitIndex = searchHits.length ? 0 : -1;
    findCount.textContent = `${searchHits.length} תוצאות`;
    highlightHits(q, hitIndex);
    if (searchHits[0]) {
      const host = searchHits[0].node.parentElement.closest('.paragraph');
      const idx = parasIndex(host);
      if (idx >= 0) { setActive(idx); seek(paraData[idx].t); }
    }
  };
  const parasIndex = host => host ? paraData.findIndex(p => p.el === host) : -1;
  findInput?.addEventListener('input', debounce(runSearch, 200));
  const step = dir => {
    if (!searchHits.length) return;
    hitIndex = (hitIndex + dir + searchHits.length) % searchHits.length;
    findCount.textContent = `${hitIndex + 1} / ${searchHits.length}`;
    highlightHits(findInput.value.trim(), hitIndex);
    const hit = searchHits[hitIndex];
    const host = hit.node.parentElement.closest('.paragraph');
    const idx = parasIndex(host);
    if (idx >= 0) { setActive(idx); seek(paraData[idx].t); }
  };
  root.querySelector('#findNext')?.addEventListener('click', () => step(1));
  root.querySelector('#findPrev')?.addEventListener('click', () => step(-1));
  root.querySelector('#replaceOne')?.addEventListener('click', () => {
    const hit = searchHits[hitIndex];
    if (!hit) { toast('אין תוצאה להחלפה', 'info'); return; }
    const node = hit.node;
    node.nodeValue = node.nodeValue.slice(0, hit.start) + replaceInput.value + node.nodeValue.slice(hit.start + hit.len);
    persistDraft(); setSaveState(); runSearch();
    toast('בוצעה החלפה אחת', 'ok', { duration: 1800 });
  });
  root.querySelector('#replaceAll')?.addEventListener('click', () => {
    const q = findInput.value.trim();
    if (!q) { toast('הזן טקסט לחיפוש', 'err'); return; }
    let count = 0;
    paraData.forEach(p => {
      const tn = textNodesOf(p.body);
      tn.forEach(n => {
        if (n.nodeValue.includes(q)) {
          count += n.nodeValue.split(q).length - 1;
          n.nodeValue = n.nodeValue.split(q).join(replaceInput.value);
        }
      });
    });
    persistDraft(); setSaveState(); runSearch(); updateWords();
    toast(count ? `הוחלפו ${count} מופעים` : 'לא נמצאו מופעים להחלפה', count ? 'ok' : 'info');
  });

  /* ---------- export ---------- */
  const plain = () => paraData.map((p, i) => `${i + 1}. [${fmtClock(p.t)}] ${p.body.innerText.trim()}`).join('\n\n');
  const paraTexts = () => paraData.map(p => ({ t: p.t, text: p.body.innerText.trim() }));

  const openExport = () => {
    openModal({
      title: 'ייצוא השיעור',
      sub: 'הקובץ יכלול את התמלול כפי שהוא עכשיו, כולל העריכות והאימות',
      wide: true,
      body: `<div class="export-grid">
        ${[
          ['docx', 'מסמך Word', 'עריכה והמשך עבודה', 'fileText'],
          ['pdf', 'PDF להדפסה', 'עמוד A4, RTL, מוכן לשליחה', 'download'],
          ['srt', 'כתוביות SRT', 'עם חותמות זמן מעודכנות', 'type'],
          ['txt', 'טקסט נקי', 'להעתקה לכל מקום', 'quote']
        ].map(([k, t, d, ic]) => `<button class="export-card ${k === 'docx' ? 'is-active' : ''}" data-fmt="${k}">
          <span class="export-card__icon">${icon(ic, 18)}</span>
          <b>${t}</b><span>${d}</span>
        </button>`).join('')}
      </div>
      <div class="export-opts">
        <label class="switch"><input type="checkbox" id="expTs" checked><span class="switch__track"><span class="switch__thumb"></span></span>
          <span class="switch__text">כולל חותמות זמן<small>מופיעות לצד כל פסקה</small></span></label>
        <label class="switch"><input type="checkbox" id="expSrc" checked><span class="switch__track"><span class="switch__thumb"></span></span>
          <span class="switch__text">כולל גיליון מקורות<small>${SOURCES.length} מקורות שזוהו</small></span></label>
      </div>
      <div class="export-note">${icon('info', 12)} הקובץ נוצר בדפדפן. אין שליחה לשרת ואין שמירה בענן.</div>`,
      footer: `<button class="btn" data-x>ביטול</button><div class="spacer"></div><button class="btn btn--primary" data-go>${icon('download', 15)} ייצוא הקובץ</button>`,
      onMount(modal, close) {
        let fmt = 'docx';
        modal.querySelectorAll('[data-fmt]').forEach(b => b.addEventListener('click', () => {
          fmt = b.dataset.fmt;
          modal.querySelectorAll('[data-fmt]').forEach(x => x.classList.toggle('is-active', x === b));
        }));
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('[data-go]').addEventListener('click', () => {
          const timestamps = modal.querySelector('#expTs').checked;
          const sources = modal.querySelector('#expSrc').checked;
          const paras = paraTexts();
          const pub = shareUrl(lesson.id);
          if (fmt === 'txt') {
            download(lesson.title + '.txt', buildTxt(paras, { timestamps }));
            toast('קובץ הטקסט הורד', 'ok');
          } else if (fmt === 'srt') {
            download(lesson.title + '.srt', buildSrt(paras, total), 'text/plain;charset=utf-8');
            toast('קובץ הכתוביות הורד', 'ok');
          } else if (fmt === 'docx') {
            const html = buildDocHtml(lesson, paras, { timestamps, sources: sources ? SOURCES : [], publicUrl: pub });
            download(lesson.title + '.doc', html, 'application/msword');
            toast('מסמך Word הורד — נפתח בוורד וניתן לערוך', 'ok');
          } else {
            printPdf(lesson, paras, { timestamps, sources: sources ? SOURCES : [], publicUrl: pub });
            toast('נפתח חלון הדפסה — בחר „שמור כ-PDF”', 'ok', { duration: 4200 });
          }
          close();
        });
      }
    });
  };
  root.querySelector('#exportBtn').addEventListener('click', openExport);

  root.querySelector('#copyBtn')?.addEventListener('click', async () => {
    const ok = await copyText(plain());
    toast(ok ? 'התמלול הועתק ללוח' : 'ההעתקה נחסמה בדפדפן', ok ? 'ok' : 'err');
  });

  /* ---------- sources sheet ---------- */
  root.querySelector('#sheetBtn')?.addEventListener('click', () => {
    openModal({
      title: 'גיליון מקורות',
      sub: `${lesson.title} · ${SOURCES.length} מקורות שזוהו בתמלול`,
      wide: true,
      body: `<div class="sheet-list">${SOURCES.map((s, i) => `<div class="sheet-row">
        <span class="sheet-row__n">${i + 1}</span>
        <div><b>${esc(s.label)}</b><span class="tiny muted">${esc(s.kind)} · ${fmtClock(s.t)}</span>
          <p class="tiny">${esc(s.mention)}</p></div>
        <a class="btn btn--sm" href="${sefariaUrl(s.ref)}" target="_blank" rel="noopener noreferrer">${icon('external', 13)} ספריא</a>
      </div>`).join('')}</div>
        <div class="tiny muted" style="margin-top:10px">${icon('info', 11)} הקישורים נפתחים באתר ספריא. הטקסט המוצג הוא ציטוט מהשיעור.</div>`,
      footer: `<button class="btn" data-x>סגור</button><div class="spacer"></div>
        <button class="btn btn--gold" data-copy>${icon('copy', 14)} העתקת הגיליון</button>`,
      onMount(modal, close) {
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('[data-copy]').addEventListener('click', async () => {
          const text = SOURCES.map((s, i) => `${i + 1}. ${s.label} (${fmtClock(s.t)}) — ${sefariaUrl(s.ref)}`).join('\n');
          const ok = await copyText(text);
          toast(ok ? 'גיליון המקורות הועתק' : 'ההעתקה נחסמה', ok ? 'ok' : 'err');
        });
      }
    });
  });

  /* ---------- share ---------- */
  root.querySelector('#shareBtn').addEventListener('click', () => {
    const url = shareUrl(lesson.id);
    openModal({
      title: 'שיתוף השיעור',
      sub: 'עמוד ציבורי ללא התחברות — נגן, תמלול ומקורות',
      body: `<div class="share-preview">
        <span class="share-preview__icon">${icon('link', 18)}</span>
        <div><b>${esc(lesson.title)}</b><span class="tiny muted">${fmtDate(lesson.date)} · ${fmtDuration(lesson.duration)}</span></div>
      </div>
      <label class="field__label" style="margin-top:14px">קישור לעמוד</label>
      <div class="share-field"><input class="input" id="shareUrl" value="${esc(url)}" readonly dir="ltr"><button class="btn" id="shareCopy">${icon('copy', 14)} העתקה</button></div>
      <div class="share-clip">
        <div><b>שיתוף מקטע מהשנייה ${fmtClock(time)}</b><span class="tiny muted">הקישור יפתח את השיעור בדיוק שם</span></div>
        <button class="btn btn--sm btn--gold" id="shareClip">${icon('link', 13)} העתקת מקטע</button>
      </div>
      <div class="tiny muted" style="margin-top:10px">${icon('info', 11)} בעמוד הציבורי אפשר לשתף מקטע גם מתוך הנגן.</div>`,
      footer: `<button class="btn" data-x>סגור</button><div class="spacer"></div>
        <button class="btn btn--primary" data-open>${icon('external', 14)} פתיחת העמוד הציבורי</button>`,
      onMount(modal, close) {
        modal.querySelector('[data-x]').addEventListener('click', close);
        modal.querySelector('#shareCopy').addEventListener('click', async () => {
          const ok = await copyText(url);
          toast(ok ? 'הקישור הועתק' : 'ההעתקה נחסמה', ok ? 'ok' : 'err');
        });
        modal.querySelector('#shareClip').addEventListener('click', async () => {
          const ok = await copyText(shareUrl(lesson.id, time));
          toast(ok ? `קישור למקטע מ־${fmtClock(time)} הועתק` : 'ההעתקה נחסמה', ok ? 'ok' : 'err');
        });
        modal.querySelector('[data-open]').addEventListener('click', () => { close(); navigate(`/p/${lesson.id}`); });
      }
    });
  });

  /* ---------- navigation / flow ---------- */
  root.querySelector('[data-back]').addEventListener('click', async () => {
    await confirmDialog({
      title: 'לצאת מהעורך?',
      body: 'השינויים נשמרים אוטומטית מקומית, אפשר לחזור לספרייה.',
      confirmLabel: 'חזרה לספרייה', cancelLabel: 'להישאר'
    }).then(ok => { if (ok) navigate('/library'); });
  });
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
  root.querySelectorAll('[data-flow]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.flow;
    if (k === 'review') return editable ? openReview(0) : toast('במצב צפייה אי אפשר לערוך', 'info');
    if (k === 'sources') { switchTab('sources'); root.querySelector('#sourcesCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    if (k === 'export') openExport();
    if (k === 'top') { closeReview(); root.querySelector('#editorScroll').scrollTo({ top: 0, behavior: 'smooth' }); }
  }));
  root.querySelector('#helpBtnWs').addEventListener('click', () => openHelp('/workspace'));

  /* ---------- keyboard ---------- */
  const onKey = e => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === 'Escape') {
      if (workspace.classList.contains('is-focus')) root.querySelector('#focusBtn').click();
      if (workspace.classList.contains('is-review')) closeReview();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault(); persistDraft(); setSaveState(); toast('נשמר מקומית', 'ok', { duration: 1500 });
    }
    if (e.code === 'Space' && !typing) {
      e.preventDefault();
      playing ? pause() : play();
    }
  };
  document.addEventListener('keydown', onKey);

  paintTime();
  setActive(0, { scroll: false });
  paintBadge();

  const q = route.query || {};
  if (q.t != null) seek(Number(q.t) || 0);
  if (q.review === '1' && editable) setTimeout(() => openReview(0), 180);
  if (q.export === '1') setTimeout(openExport, 180);

  return () => {
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    if (timerId) clearInterval(timerId);
    if (audio) { try { audio.pause(); } catch { /* ignore */ } }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    try { CSS.highlights?.delete('find'); CSS.highlights?.delete('find-current'); } catch {}
  };
}
