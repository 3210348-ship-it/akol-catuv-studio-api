/* ============================================================
   SRT → paragraphs. The backend returns normalized SRT; the editor
   shows readable paragraphs with real start times.
   ============================================================ */

const toSeconds = raw => {
  const s = String(raw).trim().replace(',', '.');
  const m = s.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const h = m[1] ? Number(m[1]) : 0;
  return h * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4] || 0}`);
};

export function parseSrt(srt) {
  const text = String(srt || '').replace(/\r/g, '');
  const cues = [];
  const blocks = text.split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const arrowIdx = lines.findIndex(l => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [from, to] = lines[arrowIdx].split('-->').map(s => s.trim());
    const start = toSeconds(from);
    const end = toSeconds(to);
    if (start === null) continue;
    const body = lines.slice(arrowIdx + 1).join(' ').trim();
    if (!body) continue;
    cues.push({ start, end: end === null ? start + 1 : end, text: body });
  }
  return cues;
}

/* Merge short cues into paragraphs: a new paragraph starts on a real pause,
   on a speaker-ish break, or when the paragraph gets too long to read. */
export function paragraphize(cues, { gap = 1.8, maxChars = 380, maxCues = 12 } = {}) {
  const out = [];
  let buf = null;
  const push = () => {
    if (!buf) return;
    out.push({
      id: `p${out.length + 1}`,
      t: Math.round(buf.start),
      end: Math.round(buf.end),
      text: buf.text.replace(/\s+/g, ' ').trim()
    });
    buf = null;
  };
  for (const cue of cues) {
    const text = cue.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (!buf) {
      buf = { start: cue.start, end: cue.end, text, cues: 1 };
      continue;
    }
    const pause = cue.start - buf.end;
    if (pause > gap || buf.text.length + text.length + 1 > maxChars || buf.cues >= maxCues) {
      push();
      buf = { start: cue.start, end: cue.end, text, cues: 1 };
    } else {
      const needsSpace = !/[\s]$/.test(buf.text);
      buf.text += (needsSpace ? ' ' : '') + text;
      buf.end = cue.end;
      buf.cues++;
    }
  }
  push();
  return out;
}

export function srtFromParagraphs(paras, total = 0) {
  const fmt = s => {
    const t = Math.max(0, Math.round(s));
    const h = String(Math.floor(t / 3600)).padStart(2, '0');
    const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const sec = String(t % 60).padStart(2, '0');
    return `${h}:${m}:${sec},000`;
  };
  return paras.map((p, i) => {
    const next = paras[i + 1] ? paras[i + 1].t : Math.max(total, p.t + 2);
    return `${i + 1}\n${fmt(p.t)} --> ${fmt(next)}\n${p.text}\n`;
  }).join('\n');
}

/* Chapters are just readable anchors over the real transcript. */
export function chaptersFor(paras, every = 12) {
  if (!paras.length) return [];
  const out = [];
  for (let i = 0; i < paras.length; i += every) {
    const words = paras[i].text.split(/\s+/).slice(0, 6).join(' ');
    out.push({ t: paras[i].t, name: `${i === 0 ? 'פתיחה · ' : ''}${words}…` });
  }
  return out;
}

export const transcriptDuration = (cues, fallback = 0) =>
  cues.length ? Math.max(...cues.map(c => c.end), fallback) : fallback;
