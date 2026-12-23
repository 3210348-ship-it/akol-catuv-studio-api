/* UI helpers: toasts, modals, menus, demo markdown, formatting. */
import { icon } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const fmtClock = (sec = 0) => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
export const fmtDuration = sec => {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};
const MONTHS = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
export function fmtDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function relTime(iso) {
  const then = new Date(iso + 'T12:00:00').getTime();
  const days = Math.round((Date.now() - then) / 86400000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days < 7) return `לפני ${days} ימים`;
  if (days < 30) return `לפני ${Math.round(days / 7)} שבועות`;
  return fmtDate(iso);
}
export const initials = name => (name || '')
  .replace(/^(הרב|הרבה|ד"ר)\s+/, '')
  .split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');

export function countWords(text = '') {
  return text.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
}

/* ---------------- toasts ---------------- */
export function toast(message, type = 'ok', opts = {}) {
  const stack = $('#toastStack');
  if (!stack) return;
  const node = document.createElement('div');
  node.className = `toast toast--${type}`;
  const ic = type === 'ok' ? 'checkCircle' : type === 'err' ? 'alert' : 'info';
  node.innerHTML = `${icon(ic, 17)}<span>${esc(message)}</span>
    ${opts.action ? `<button class="btn btn--sm" style="margin-inline-start:auto;background:rgba(255,255,255,.14);border-color:transparent;color:#fff">${esc(opts.action)}</button>` : ''}
    <button class="toast__x" aria-label="סגור">${icon('x', 14)}</button>`;
  const close = () => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 220);
  };
  node.querySelector('.toast__x').addEventListener('click', close);
  if (opts.action && opts.onAction) {
    node.querySelector('.btn').addEventListener('click', () => { opts.onAction(); close(); });
  }
  stack.appendChild(node);
  setTimeout(close, opts.duration || 4200);
}

/* ---------------- modal ---------------- */
export function openModal({ title, sub = '', body = '', footer = '', wide = false, onMount }) {
  const root = $('#modalRoot');
  const opener = document.activeElement;
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal ${wide ? 'modal--wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal__head">
        <div><div class="modal__title">${esc(title)}</div>${sub ? `<div class="modal__sub">${esc(sub)}</div>` : ''}</div>
        <button class="icon-btn modal__x" data-close aria-label="סגור">${icon('x', 18)}</button>
      </div>
      <div class="modal__body">${body}</div>
      ${footer ? `<div class="modal__foot">${footer}</div>` : ''}
    </div>`;
  root.appendChild(back);
  const modal = back.querySelector('.modal');
  const close = () => {
    document.removeEventListener('keydown', onKey);
    back.remove();
    if (opener && typeof opener.focus === 'function') opener.focus();
  };
  const onKey = e => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const items = modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', e => { if (e.target === back) close(); });
  back.querySelector('[data-close]').addEventListener('click', close);
  if (onMount) onMount(modal, close);
  const first = modal.querySelector('input,textarea,select,button.btn:not([data-close])');
  if (first) setTimeout(() => first.focus(), 60);
  return { close, modal, body: modal.querySelector('.modal__body') };
}

export function confirmDialog({ title, body, confirmLabel = 'אישור', cancelLabel = 'ביטול', danger = false }) {
  return new Promise(resolve => {
    const m = openModal({
      title,
      body: `<p style="font-size:13px;color:var(--muted);line-height:1.65">${body}</p>`,
      footer: `<button class="btn" data-no>${esc(cancelLabel)}</button>
               <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-yes>${esc(confirmLabel)}</button>`,
      onMount(modal, close) {
        modal.querySelector('[data-no]').addEventListener('click', () => { close(); resolve(false); });
        modal.querySelector('[data-yes]').addEventListener('click', () => { close(); resolve(true); });
      }
    });
    m.modal.addEventListener('click', e => { if (e.target.classList.contains('modal-backdrop')) resolve(false); });
  });
}

/* ---------------- dropdown menu ---------------- */
export function openMenu(anchor, items, { align = 'start' } = {}) {
  document.querySelectorAll('.menu, .export-menu, .rate-menu').forEach(n => n.remove());
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.innerHTML = items.map(it => it === '-' ? '<div class="menu__sep"></div>'
    : it.label && it.header ? `<div class="menu__label">${esc(it.label)}</div>`
    : `<button class="menu__item ${it.danger ? 'menu__item--danger' : ''}" data-k="${esc(it.key || it.label)}">${it.icon ? icon(it.icon, 15) : ''}<span>${esc(it.label)}</span>${it.hint ? `<span class="tiny muted" style="margin-inline-start:auto">${esc(it.hint)}</span>` : ''}</button>`).join('');
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  let left = align === 'end' ? r.right - mw : r.left;
  left = Math.min(Math.max(8, left), window.innerWidth - mw - 8);
  let top = r.bottom + 6;
  if (top + menu.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - menu.offsetHeight - 6);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  menu.style.position = 'fixed';
  const cleanup = () => {
    menu.remove();
    document.removeEventListener('mousedown', outside);
    document.removeEventListener('keydown', escKey);
  };
  const outside = e => { if (!menu.contains(e.target) && e.target !== anchor) cleanup(); };
  const escKey = e => { if (e.key === 'Escape') cleanup(); };
  setTimeout(() => {
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escKey);
  }, 0);
  menu.querySelectorAll('[data-k]').forEach(btn => btn.addEventListener('click', () => {
    const item = items.find(i => (i.key || i.label) === btn.dataset.k);
    cleanup();
    if (item && item.onClick) item.onClick();
  }));
  return cleanup;
}

/* ---------------- demo markdown ---------------- */
export function md(src = '') {
  const lines = src.split('\n');
  let html = '', inTable = false, listOpen = false, quoteOpen = false;
  const inline = s => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const closeList = () => { if (listOpen) { html += '</ul>'; listOpen = false; } };
  const closeQuote = () => { if (quoteOpen) { html += '</blockquote>'; quoteOpen = false; } };
  const closeTable = () => { if (inTable) { html += '</tbody></table></div>'; inTable = false; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeList(); closeQuote(); closeTable(); continue; }
    if (line.startsWith('### ')) { closeList(); closeQuote(); closeTable(); html += `<h4>${inline(line.slice(4))}</h4>`; continue; }
    if (line.startsWith('> ')) { closeList(); closeTable(); if (!quoteOpen) { html += '<blockquote>'; quoteOpen = true; } html += inline(line.slice(2)); continue; }
    if (line.startsWith('|')) {
      closeList(); closeQuote();
      const cells = line.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (cells.every(c => /^-+$/.test(c))) continue;
      if (!inTable) { html += '<div style="overflow:auto;margin:8px 0"><table class="table"><thead><tr>' + cells.map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'; inTable = true; }
      else html += '<tr>' + cells.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>';
      continue;
    }
    closeTable();
    if (/^[-*] /.test(line)) { if (!listOpen) { html += '<ul>'; listOpen = true; } html += `<li>${inline(line.slice(2))}</li>`; continue; }
    if (/^\d+\.\s/.test(line)) { if (!listOpen) { html += '<ul>'; listOpen = true; } html += `<li>${inline(line.replace(/^\d+\.\s/, ''))}</li>`; continue; }
    closeList(); closeQuote();
    html += `<p>${inline(line)}</p>`;
  }
  closeList(); closeQuote(); closeTable();
  return html;
}

/* ---------------- misc ---------------- */
export function download(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob(['\ufeff' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return false; }
}

export function debounce(fn, ms = 260) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const toneOf = status => ({
  ready: ['green', 'מוכן'], review: ['amber', 'לבדיקה'], processing: ['blue', 'בתמלול'], draft: ['neutral', 'טיוטה']
}[status] || ['neutral', status]);
