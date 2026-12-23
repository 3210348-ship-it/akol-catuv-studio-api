import { icon, logoSvg } from '../icons.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { esc, fmtClock, fmtDate, fmtDuration, toast, copyText, $, $$ } from '../ui.js';
import { sourcesFor, sefariaUrl } from '../insights.js';
import { chaptersFor } from '../srt.js';
import { shareUrl } from '../export.js';

export function render(route = {}) {
  const id = (route.params || [])[0];
  const lesson = store.lesson(id) || store.state.lessons[0];
  if (!lesson) {
    return `<div class="public-wrap"><div class="empty">
      <span class="empty__icon">${icon('mic', 22)}</span>
      <div class="empty__title">השיעור לא נמצא</div>
      <div class="empty__text">הקישור הזה מצביע לשיעור שנשמר בדפדפן אחר, או שנמחק.</div>
      <button class="btn btn--primary btn--sm" style="margin-top:8px" data-go="/dashboard">כניסה לאולפן</button>
    </div></div>`;
  }
  const tr = store.transcript(lesson.id) || { paragraphs: [], duration: lesson.duration || 0 };
  const PARAS = tr.paragraphs || [];
  const SOURCES = sourcesFor(lesson.id);
  const CHAPTERS = chaptersFor(PARAS, 14);
  const total = lesson.duration || tr.duration || 0;
  const author = store.state.user;

  return `
  <div class="public" data-lesson="${lesson.id}" data-start="${Number(route.query?.t) || 0}">
    <header class="public-bar">
      <a class="public-brand" href="#/login">${logoSvg(30)}<span><b>הקול כתוב</b></span></a>
      <span class="badge badge--gold">עמוד שיעור</span>
      <div class="spacer"></div>
      <button class="btn btn--sm" id="pubCopy">${icon('link', 14)} העתקת קישור</button>
      <button class="btn btn--sm btn--primary" data-go="/dashboard">${icon('arrowRight', 14)} כניסה למערכת</button>
    </header>

    <main class="public-main">
      <section class="public-hero">
        <div class="public-hero__cover public-hero__cover--${lesson.cover || 'navy'}">
          <span class="public-hero__kicker">${esc(lesson.tags?.[0] || 'שיעור')}</span>
          <h1>${esc(lesson.title)}</h1>
          <div class="public-hero__meta">
            <span>${icon('user', 13)} ${esc(author.name || '')}</span>
            <span>${icon('calendar', 13)} ${fmtDate(lesson.date)}</span>
            <span>${icon('clock', 13)} ${fmtDuration(total)}</span>
            <span>${icon('book', 13)} ${esc(lesson.model || '')}</span>
          </div>
          <div class="public-hero__actions">
            <button class="btn btn--gold btn--lg" id="pubPlay">${icon('play', 17)} האזנה לשיעור</button>
            <button class="btn btn--lg" id="pubShareClip" style="background:rgba(255,255,255,.10);color:#fff;border-color:rgba(255,255,255,.18)">${icon('link', 16)} שיתוף מקטע</button>
          </div>
        </div>
      </section>

      <section class="public-player card" id="pubPlayer">
        <div class="public-player__top">
          <button class="play-btn" id="pubPlayBtn" aria-label="נגן">${icon('play', 19)}</button>
          <div class="public-player__now">
            <b id="pubCurrent">0:00</b>
            <span class="tiny muted">מתוך ${fmtClock(total)}</span>
          </div>
          <div class="public-wave" id="pubWave" role="slider" tabindex="0" aria-label="ציר זמן" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0">
            <canvas id="pubCanvas" height="54"></canvas>
            <div class="public-wave__fill" id="pubFill"></div>
          </div>
          <button class="btn btn--sm" id="pubSpeed">1x</button>
        </div>
        ${CHAPTERS.length ? `<div class="public-chapters" id="pubChapters">
          ${CHAPTERS.map((c, i) => `<button class="public-chapter" data-seek="${c.t}">
            <span>${i + 1}</span><b>${esc(c.name)}</b><time>${fmtClock(c.t)}</time>
          </button>`).join('')}
        </div>` : ''}
      </section>

      <div class="public-cols">
        <article class="public-transcript">
          <div class="public-section-head">
            <h2>התמלול</h2>
            <span class="tiny muted">${icon('mic', 11)} ${PARAS.length} פסקאות · לחיצה על פסקה מנגנת אותה</span>
          </div>
          <div id="pubParas">
            ${PARAS.length ? PARAS.map(p => `<div class="public-para" data-p="${p.id}" data-t="${p.t}">
              <time>${fmtClock(p.t)}</time>
              <p>${esc(p.text)}</p>
            </div>`).join('') : `<div class="tiny muted" style="padding:20px">לשיעור הזה עוד אין תמלול.</div>`}
          </div>
        </article>

        <aside class="public-side">
          <div class="card card--pad public-sources">
            <div class="public-section-head"><h2>מקורות</h2><span class="badge badge--gold">${SOURCES.length}</span></div>
            <p class="tiny muted" style="margin-bottom:10px;line-height:1.7">המקורות שזוהו בשיעור. הלחיצה פותחת את המקור המלא בספריא.</p>
            ${SOURCES.length ? SOURCES.map(s => `<div class="source-row">
              <a class="source-row__main" href="${sefariaUrl(s.ref)}" target="_blank" rel="noopener noreferrer">
                <span class="source-row__kind">${esc(s.kind)}</span>
                <span class="source-row__label">${esc(s.label)}</span>
                <span class="source-row__time">${fmtClock(s.t)}</span>
                ${icon('external', 12)}
              </a>
              <button class="icon-btn" data-seek="${s.t}" aria-label="השמעת המקור">${icon('playCircle', 15)}</button>
            </div>`).join('') : `<div class="tiny muted" style="line-height:1.7">בשיעור הזה לא זוהו מקורות עם מראה מקום.</div>`}
          </div>

          <div class="card card--pad public-cta">
            <div class="eyebrow">מהאולפן</div>
            <h3>הקול נשמע פעם אחת.<br>הטקסט נשאר לדורות.</h3>
            <p class="tiny muted">השיעור תומלל ב״הקול כתוב״. הקישור מציג את התמלול והנגן בלי התחברות.</p>
            <button class="btn btn--primary btn--block" data-go="/dashboard">${icon('sparkles', 15)} לפתוח את האולפן</button>
          </div>
        </aside>
      </div>
    </main>

    <footer class="public-foot">
      <span>${icon('shield', 12)} התמלול נשמר בחשבון של ${esc(author.name || 'המעלה')} · מוצג לקריאה בלבד</span>
      <div class="spacer"></div>
      <span>נבנה ב״הקול כתוב״</span>
    </footer>
  </div>`;
}

export function mount(root, route = {}) {
  const host = root.querySelector('.public');
  if (!host) {
    root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
    return;
  }
  const lesson = store.lesson(host.dataset.lesson);
  const total = lesson.duration || 0;
  let time = Math.min(total, Number(host.dataset.start) || 0);
  let playing = false, timer = null, last = 0, rate = 1;

  const cur = root.querySelector('#pubCurrent');
  const fill = root.querySelector('#pubFill');
  const playBtn = root.querySelector('#pubPlayBtn');
  const canvas = root.querySelector('#pubCanvas');
  const wave = root.querySelector('#pubWave');
  const paras = $$('.public-para', root);
  const ctx = canvas?.getContext('2d');
  let bars = [];

  const build = () => {
    if (!canvas || !ctx) return;
    const w = wave.clientWidth || 420;
    const n = Math.max(48, Math.floor(w / 4));
    bars = Array.from({ length: n }, (_, i) =>
      Math.min(1, Math.max(.16, .5 + Math.sin(i * .29) * .24 + Math.sin(i * .08 + 1) * .3)));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr; canvas.height = 54 * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = '54px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, 54);
    const gap = 2.4, bw = Math.max(1.5, w / bars.length - gap);
    bars.forEach((v, i) => {
      const h = Math.max(3, v * 38);
      ctx.fillStyle = 'rgba(255,255,255,.30)';
      ctx.beginPath();
      ctx.roundRect(i * (bw + gap) + gap / 2, 27 - h / 2, bw, h, 1.6);
      ctx.fill();
    });
  };

  const paint = (seekPara = true) => {
    cur.textContent = fmtClock(time);
    fill.style.width = `${total ? (time / total) * 100 : 0}%`;
    wave.setAttribute('aria-valuenow', String(Math.floor(time)));
    if (!seekPara) return;
    const idx = paras.findIndex((p, i) => {
      const next = paras[i + 1];
      return time >= +p.dataset.t && (!next || time < +next.dataset.t);
    });
    paras.forEach((p, i) => p.classList.toggle('is-active', i === idx));
  };

  const setPlaying = on => {
    playing = on;
    playBtn.innerHTML = icon(on ? 'pause' : 'play', 19);
    playBtn.setAttribute('aria-label', on ? 'השהה' : 'נגן');
    if (on) { last = performance.now(); timer = setInterval(tick, 200); }
    else { clearInterval(timer); timer = null; }
  };
  const tick = () => {
    const now = performance.now();
    time = Math.min(total, time + ((now - last) / 1000) * rate);
    last = now;
    paint();
    if (time >= total) setPlaying(false);
  };
  const seek = (t, playToo = false) => {
    time = Math.max(0, Math.min(total, t));
    paint();
    if (playToo && !playing) setPlaying(true);
  };

  playBtn.addEventListener('click', () => setPlaying(!playing));
  root.querySelector('#pubPlay')?.addEventListener('click', () => {
    seek(time, true);
    root.querySelector('#pubPlayer').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  wave.addEventListener('click', e => {
    const r = wave.getBoundingClientRect();
    seek((1 - (e.clientX - r.left) / r.width) * total);
  });
  wave.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') seek(time - 10);
    if (e.key === 'ArrowRight') seek(time + 10);
  });
  $$('[data-seek]', root).forEach(b => b.addEventListener('click', () => seek(+b.dataset.seek, true)));
  paras.forEach(p => p.addEventListener('click', () => seek(+p.dataset.t, true)));
  root.querySelector('#pubSpeed')?.addEventListener('click', e => {
    rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : rate === 1.5 ? .75 : 1;
    e.currentTarget.textContent = rate + 'x';
    toast(`מהירות ${rate}x`, 'info', { duration: 1300 });
  });

  root.querySelector('#pubCopy')?.addEventListener('click', async () => {
    const ok = await copyText(location.href);
    toast(ok ? 'הקישור לעמוד הועתק' : 'ההעתקה נחסמה בדפדפן', ok ? 'ok' : 'err');
  });
  root.querySelector('#pubShareClip')?.addEventListener('click', async () => {
    const link = shareUrl(lesson.id, time);
    const ok = await copyText(link);
    toast(ok ? `קישור למקטע מ־${fmtClock(time)} הועתק` : 'ההעתקה נחסמה', ok ? 'ok' : 'err', { duration: 3200 });
  });
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));

  build();
  paint(false);
  window.addEventListener('resize', build);
  setPlaying(false);

  return () => {
    clearInterval(timer);
    window.removeEventListener('resize', build);
  };
}
