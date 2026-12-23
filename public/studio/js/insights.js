/* ============================================================
   INSIGHTS — review queue, sources and full-text search over the
   user's real transcripts.
   ============================================================ */
import { store } from './store.js';
import { esc } from './ui.js';

/* מסומן היום [לא ברור]; [?] נשאר נתמך לתמלולים ישנים. */
const UNCERTAIN = /([\u0590-\u05FF][\u0590-\u05FF"׳״'\-]{1,29})\s*(?:\[\?\]|\[לא ברור\])/g;

export const sefariaUrl = ref => `https://www.sefaria.org/${encodeURIComponent(ref)}?lang=he`;

export const transcriptOf = lessonId => store.transcript(lessonId);

/* Every "[לא ברור]" the model was unsure about becomes a review item. */
export function reviewItemsFor(lessonId) {
  const tr = transcriptOf(lessonId);
  if (!tr) return [];
  const items = [];
  tr.paragraphs.forEach(p => {
    let m;
    UNCERTAIN.lastIndex = 0;
    while ((m = UNCERTAIN.exec(p.text))) {
      items.push({
        id: `${lessonId}:${p.id}:${items.length}`,
        pid: p.id,
        word: m[1],
        marker: m[0],
        suggestion: m[1],
        reason: 'ודאות בינונית בתמלול',
        conf: 0.62,
        context: p.text,
        t: p.t
      });
    }
  });
  return items;
}

export function reviewState() {
  return store.state.reviews || {};
}

export function reviewPending(lessonId) {
  const st = reviewState();
  const items = lessonId ? reviewItemsFor(lessonId)
    : store.transcribed().flatMap(l => reviewItemsFor(l.id));
  return items.filter(it => !st[it.id]);
}

export function sourcesFor(lessonId) {
  const tr = transcriptOf(lessonId);
  return (tr && Array.isArray(tr.sources)) ? tr.sources : [];
}

/* Mark uncertain words inside a paragraph, hiding the "[לא ברור]" marker. */
export function markUncertain(html, pid, lessonId) {
  const st = reviewState();
  const items = reviewItemsFor(lessonId).filter(it => it.pid === pid && !st[it.id]);
  let out = html;
  items.forEach(it => {
    const needle = esc(it.marker);
    const i = out.indexOf(needle);
    if (i === -1) return;
    const word = esc(it.word);
    out = out.slice(0, i)
      + `<mark class="conf-word" data-rv="${it.id}" tabindex="0" role="button" aria-label="מילה שזוהתה כלא ודאית">${word}</mark>`
      + out.slice(i + needle.length);
  });
  return out;
}

export const FULLTEXT_LESSONS = () => store.transcribed().map(l => l.id);

export function searchAll(raw) {
  const q = (raw || '').trim();
  if (!q) return { transcripts: [], lessons: [], terms: [], total: 0 };
  const transcripts = [];
  store.state.lessons.forEach(l => {
    const tr = transcriptOf(l.id);
    if (!tr) return;
    tr.paragraphs.forEach(p => {
      const i = p.text.indexOf(q);
      if (i === -1) return;
      const start = Math.max(0, i - 60);
      const end = Math.min(p.text.length, i + q.length + 70);
      transcripts.push({
        lesson: l, pid: p.id, t: p.t,
        before: (start > 0 ? '…' : '') + p.text.slice(start, i),
        hit: q,
        after: p.text.slice(i + q.length, end) + (end < p.text.length ? '…' : '')
      });
    });
  });
  const lessons = store.state.lessons.filter(l =>
    (l.title + ' ' + (l.tags || []).join(' ') + ' ' + (l.excerpt || '')).includes(q));
  const terms = store.state.glossary.filter(g =>
    (g.term + ' ' + g.definition + ' ' + (g.variants || '')).includes(q));
  return { transcripts, lessons, terms, total: transcripts.length + lessons.length + terms.length };
}

export function replaceInElement(el, from, to) {
  if (!el) return false;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node, done = false;
  while ((node = walker.nextNode())) {
    const i = node.nodeValue.indexOf(from);
    if (i === -1) continue;
    node.nodeValue = node.nodeValue.slice(0, i) + to + node.nodeValue.slice(i + from.length);
    done = true;
    break;
  }
  return done;
}
