import { icon } from '../icons.js';
import { store, uid } from '../store.js';
import { $, $$, esc, toast, openModal, confirmDialog, openMenu, debounce } from '../ui.js';

const view = { q: '', cat: 'all' };
const CATS = ['all', 'מחשבה', 'גמרא', 'הלכה', 'מקורות'];

const filtered = () => store.state.glossary.filter(g =>
  (view.cat === 'all' || g.category === view.cat) &&
  (!view.q || (g.term + ' ' + g.variants + ' ' + g.definition).includes(view.q)));

const card = g => `<article class="term-card" data-id="${g.id}">
  <div class="term-card__top">
    <span class="term-card__name">${esc(g.term)}</span>
    <span class="badge badge--neutral">${esc(g.category)}</span>
    <div class="spacer" style="flex:1"></div>
    <button class="icon-btn" data-edit="${g.id}" aria-label="עריכת מונח">${icon('edit', 14)}</button>
    <button class="icon-btn" data-del="${g.id}" aria-label="מחיקת מונח">${icon('trash', 14)}</button>
  </div>
  ${g.variants ? `<div class="term-card__variants">גם: ${esc(g.variants)}</div>` : ''}
  <p class="term-card__def">${esc(g.definition)}</p>
  <div class="term-card__example">${esc(g.example)}</div>
  <div class="term-card__foot">
    <span class="tiny muted">עודכן ${esc(g.updated || '—')}</span>
    <div class="spacer"></div>
    <span class="tiny muted">${icon('mic', 10)} מופיע ב־2 שיעורים</span>
  </div>
</article>`;

export function render() {
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">מילון מונחים</div>
      <h1 class="page-title">המילון התורני</h1>
      <p class="page-sub">מונחים שהתמלול מזהה ומעדיף. אפשר להוסיף מונח, לעדכן הגדרה ולקבוע דוגמה מהשיעור.</p>
    </div>
    <div class="page-head__actions">
      <button class="btn" id="importBtn">${icon('upload', 15)} ייבוא</button>
      <button class="btn btn--primary" id="addTerm">${icon('plus', 16)} מונח חדש</button>
    </div>
  </div>

  <div class="glossary-toolbar">
    <label class="search-field">
      ${icon('search', 16)}
      <input id="termSearch" type="search" placeholder="חיפוש מונח, הגדרה או דוגמה…" value="${esc(view.q)}">
    </label>
    <div class="folder-rail" style="margin:0" id="cats">
      ${CATS.map(c => {
        const n = c === 'all' ? store.state.glossary.length : store.state.glossary.filter(g => g.category === c).length;
        return `<button class="chip ${view.cat === c ? 'is-active' : ''}" data-cat="${c}">${c === 'all' ? 'כל הקטגוריות' : c} <span class="tiny" style="opacity:.7">(${n})</span></button>`;
      }).join('')}
    </div>
    <div class="spacer"></div>
    <span class="tiny muted" id="termCount">${filtered().length} מונחים</span>
  </div>

  <div class="term-grid" id="termGrid"></div>

  <div class="card card--pad" style="margin-top:18px;background:var(--surface-2)">
    <div class="row" style="align-items:flex-start">
      ${icon('info', 17)}
      <div class="tiny" style="color:var(--muted);line-height:1.75">
        <b style="color:var(--ink);font-size:12px">איך המילון משפיע על התמלול?</b><br>
        כל מונח נשלח למודל כהנחיה בכל תמלול, כך ששמות פרשנים ומושגים נכתבים נכון גם כשהם נאמרים מהר. המילון נשמר בחשבון הזה בדפדפן.
      </div>
    </div>
  </div>`;
}

export function mount(root) {
  const paint = () => {
    const list = filtered();
    const grid = $('#termGrid');
    if (!list.length) {
      grid.innerHTML = `<div class="card card--pad" style="grid-column:1/-1"><div class="empty">
        <span class="empty__icon">${icon('book', 22)}</span>
        <div class="empty__title">לא נמצאו מונחים</div>
        <div class="empty__text">אפשר להוסיף מונח חדש, או לנקות את החיפוש.</div>
      </div></div>`;
    } else {
      grid.innerHTML = list.map(card).join('');
    }
    $('#termCount').textContent = `${list.length} מונחים`;
    $$('[data-edit]').forEach(b => b.addEventListener('click', () => editTerm(b.dataset.edit)));
    $$('[data-del]').forEach(b => b.addEventListener('click', async () => {
      const g = store.state.glossary.find(x => x.id === b.dataset.del);
      const ok = await confirmDialog({
        title: 'למחוק את המונח?', body: `"<b>${esc(g.term)}</b>" יימחק מהמילון המקומי.`, confirmLabel: 'מחיקה', danger: true
      });
      if (ok) { store.removeTerm(g.id); paint(); toast('המונח נמחק', 'ok'); }
    }));
  };

  const form = (term = {}) => `
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label class="field__label" for="fTerm">המונח *</label>
        <input class="input" id="fTerm" value="${esc(term.term || '')}" placeholder="לדוגמה: מידת הדין"></div>
      <div class="field"><label class="field__label" for="fCat">קטגוריה</label>
        <select class="select" id="fCat">${['מחשבה', 'גמרא', 'הלכה', 'מקורות'].map(c => `<option ${term.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    </div>
    <div class="field" style="margin-top:12px"><label class="field__label" for="fVar">צורות נוספות <span class="tiny muted">(מופרדות בפסיק)</span></label>
      <input class="input" id="fVar" value="${esc(term.variants || '')}" placeholder="דין, מדת הדין"></div>
    <div class="field" style="margin-top:12px"><label class="field__label" for="fDef">הגדרה *</label>
      <textarea class="textarea" id="fDef" placeholder="הסבר קצר, בשפה של המלמד">${esc(term.definition || '')}</textarea></div>
    <div class="field" style="margin-top:12px"><label class="field__label" for="fEx">דוגמה מהשיעור</label>
      <input class="input" id="fEx" value="${esc(term.example || '')}" placeholder="משפט שבו המונח מופיע"></div>
    <div class="field__error" id="formErr" hidden style="margin-top:8px">יש למלא מונח והגדרה</div>`;

  const openForm = (existing) => {
    const m = openModal({
      title: existing ? 'עריכת מונח' : 'מונח חדש',
      sub: 'המונח ייכנס למילון המקומי ויופיע בהגדרות התמלול',
      body: form(existing || {}),
      footer: `<button class="btn" data-x>ביטול</button><button class="btn btn--primary" data-save>${existing ? 'שמירת שינויים' : 'הוספה למילון'}</button>`,
      onMount(modal, close) {
        modal.querySelector('[data-x]').addEventListener('click', close);
        const save = () => {
          const term = modal.querySelector('#fTerm').value.trim();
          const def = modal.querySelector('#fDef').value.trim();
          if (!term || !def) { $('#formErr').hidden = false; return; }
          const payload = {
            term, definition: def,
            category: modal.querySelector('#fCat').value,
            variants: modal.querySelector('#fVar').value.trim(),
            example: modal.querySelector('#fEx').value.trim(),
            updated: new Date().toISOString().slice(0, 10)
          };
          if (existing) Object.assign(existing, payload);
          else store.addTerm({ id: uid('g'), ...payload });
          store.save();
          close(); paint();
          toast(existing ? 'המונח עודכן' : 'המונח נוסף למילון', 'ok');
        };
        modal.querySelector('[data-save]').addEventListener('click', save);
        modal.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') save(); }));
      }
    });
  };

  const editTerm = id => openForm(store.state.glossary.find(g => g.id === id));

  $('#addTerm').addEventListener('click', () => openForm(null));
  $('#termSearch').addEventListener('input', debounce(e => { view.q = e.target.value.trim(); paint(); }, 200));
  $$('#cats [data-cat]').forEach(chip => chip.addEventListener('click', () => {
    view.cat = chip.dataset.cat;
    $$('#cats .chip').forEach(c => c.classList.toggle('is-active', c === chip));
    paint();
  }));
  $('#importBtn').addEventListener('click', e => {
    openMenu(e.currentTarget, [
      { header: true, label: 'הוספה מהירה' },
      { label: 'מונח חדש', icon: 'plus', onClick: () => toast('מלאו את הטופס בצד — הוא נשמר מיד', 'info') }
    ], { align: 'end' });
  });

  paint();
}
