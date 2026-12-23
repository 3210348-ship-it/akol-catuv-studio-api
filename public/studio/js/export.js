/* ============================================================
   EXPORT — TXT / SRT / Word (DOCX-compatible) / PDF (print)
   ============================================================ */
import { esc, fmtClock } from './ui.js';
import { sefariaUrl } from './insights.js';

const srtTime = s => {
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return `${h}:${m}:${sec},000`;
};

export function buildTxt(paras, { timestamps = true } = {}) {
  return paras.map((p, i) =>
    `${i + 1}.${timestamps ? ` [${fmtClock(p.t)}]` : ''} ${p.text}`).join('\n\n');
}

export function buildSrt(paras, total) {
  return paras.map((p, i) => {
    const next = paras[i + 1] ? paras[i + 1].t : total;
    return `${i + 1}\n${srtTime(p.t)} --> ${srtTime(next)}\n${p.text}\n`;
  }).join('\n');
}

function docBody(lesson, paras, { timestamps, sources, publicUrl }) {
  return `
  <div class="doc-head">
    <div class="doc-kicker">הקול כתוב · אולפן תמלול</div>
    <h1>${esc(lesson.title)}</h1>
    <div class="doc-meta">${esc(lesson.date)} · ${fmtClock(lesson.duration)} · ${esc(lesson.model || '')} · ${esc(lesson.lang || 'עברית')}</div>
  </div>
  ${paras.map(p => `<p class="doc-p">${timestamps ? `<span class="doc-ts">${fmtClock(p.t)}</span> ` : ''}${esc(p.text)}</p>`).join('\n')}
  ${sources ? `<h2 class="doc-h2">מקורות</h2>
    <table class="doc-table"><thead><tr><th>מקור</th><th>סוג</th><th>זמן</th></tr></thead><tbody>
    ${sources.map(s => `<tr><td>${esc(s.label)}</td><td>${esc(s.kind)}</td><td>${fmtClock(s.t)}</td></tr>`).join('')}
    </tbody></table>` : ''}
  <div class="doc-foot">${publicUrl ? `<span>${esc(publicUrl)}</span>` : ''}<span>הופק ב״הקול כתוב״</span></div>`;
}

const DOC_CSS = `
  @page { size: A4; margin: 2.2cm 2cm; }
  body { font-family: "Frank Ruhl Libre", "David", "Times New Roman", serif; direction: rtl; color: #1b2230; font-size: 12pt; line-height: 1.75; margin: 0; }
  .doc-head { border-bottom: 1.5pt solid #B99A61; padding-bottom: 10pt; margin-bottom: 16pt; }
  .doc-kicker { font-family: Arial, sans-serif; font-size: 8pt; letter-spacing: 2pt; color: #7C6538; text-transform: uppercase; }
  h1 { font-size: 21pt; font-weight: bold; margin: 8pt 0 4pt; line-height: 1.25; }
  .doc-meta { font-family: Arial, sans-serif; font-size: 8.5pt; color: #6b7280; }
  .doc-p { margin: 0 0 9pt; text-align: justify; }
  .doc-ts { font-family: "Courier New", monospace; font-size: 8pt; color: #B99A61; direction: ltr; }
  .doc-h2 { font-size: 13pt; margin: 18pt 0 6pt; color: #17243A; }
  .doc-table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 9pt; }
  .doc-table th { text-align: right; background: #F4EDDF; color: #7C6538; padding: 5pt 7pt; border: 1pt solid #e3d8c2; }
  .doc-table td { padding: 5pt 7pt; border: 1pt solid #e6e3dc; }
  .doc-foot { margin-top: 22pt; padding-top: 6pt; border-top: 0.5pt solid #ddd; display: flex; justify-content: space-between; font-family: Arial, sans-serif; font-size: 7.5pt; color: #9aa0ac; }
`;

export function buildDocHtml(lesson, paras, opts = {}) {
  const { timestamps = true, sources = [], publicUrl = '' } = opts;
  return `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" dir="rtl" lang="he">
  <head><meta charset="utf-8"><title>${esc(lesson.title)}</title>
  <style>${DOC_CSS}</style></head>
  <body>${docBody(lesson, paras, { timestamps, sources: sources && sources.length ? sources : null, publicUrl })}</body></html>`;
}

export function printPdf(lesson, paras, opts = {}) {
  const html = buildDocHtml(lesson, paras, opts).replace('</body>', `
    <script>window.addEventListener('load',function(){setTimeout(function(){window.print();},120);});<\/script></body>`);
  const frame = document.createElement('iframe');
  frame.title = 'הדפסת השיעור';
  frame.style.cssText = 'position:fixed;inset-inline-start:-9999px;width:820px;height:1160px;border:0;';
  document.body.appendChild(frame);
  frame.srcdoc = html;
  setTimeout(() => frame.remove(), 60000);
  return frame;
}

export function shareUrl(lessonId, t) {
  const base = `${location.origin}${location.pathname}#/p/${lessonId}`;
  return t != null ? `${base}?t=${Math.floor(t)}` : base;
}

export function sourcesLinks(sources) {
  return sources.map(s => ({ label: s.label, url: sefariaUrl(s.ref) }));
}
