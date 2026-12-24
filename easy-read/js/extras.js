/* Book Reader — extras: marker cursors, right-click menu, dictionary / simplifier / translator box */
'use strict';
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };

/* ═══════════════ tool cursors (highlighter pen follows the pointer, tinted with the current colour) ═══════════════ */
const Cursors = {
  svg(tool, color) {
    const c = encodeURIComponent(color || '#ffe066'), W = 'stroke="white" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"';
    const wrap = (inner) => `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='34' height='34' viewBox='0 0 34 34'>${inner}</svg>")`;
    if (tool === 'hl') return { css: wrap(`<g ${W}><path d='M3 31 L7 21 L25 3 L31 9 L13 27 Z' fill='%232b2f3a'/><path d='M3 31 L7 21 L13 27 Z' fill='${c}'/><path d='M25 3 L31 9 L28 12 L22 6 Z' fill='%239aa3b5'/></g><path d='M3 31 L7 21 L13 27 Z' fill='${c}'/><path d='M9 22.5 L22 9.5' stroke='%23ffffff55' stroke-width='1.6'/>`), x: 3, y: 31 };
    if (tool === 'ul') return { css: wrap(`<g ${W}><path d='M4 24 L8 15 L24 3 L30 9 L18 25 Z' fill='%232b2f3a'/><path d='M4 24 L8 15 L11 22 Z' fill='${c}'/></g><path d='M3 30 H20' stroke='${c}' stroke-width='3' stroke-linecap='round'/>`), x: 4, y: 28 };
    if (tool === 'pen') return { css: wrap(`<g ${W}><path d='M3 31 L6 22 L24 4 L30 10 L12 28 Z' fill='%23${'3b6cf6'}'/><path d='M3 31 L6 22 L12 28 Z' fill='%23f1d8a8'/></g><path d='M3 31 L4.6 26.5 L7.5 29.4 Z' fill='${c}'/>`), x: 3, y: 31 };
    if (tool === 'erase') return { css: wrap(`<g ${W}><path d='M8 27 L3 22 L19 5 L27 13 L14 27 Z' fill='%23f78fb3'/><path d='M8 27 L3 22 L9 16 L15 22 Z' fill='%23fff'/></g>`), x: 6, y: 27 };
    if (tool === 'note') return { css: wrap(`<g ${W}><path d='M5 4 H29 V22 L21 30 H5 Z' fill='%23ffe066'/></g><path d='M10 12 H24 M10 17 H20' stroke='%23806a10' stroke-width='2' stroke-linecap='round'/>`), x: 6, y: 6 };
    return null;
  },
  apply(tool, color) {
    const b = document.body, cur = this.svg(tool, color);
    b.style.setProperty('--hlc', color || '#ffe066');
    if (cur) b.style.setProperty('--cur', `${cur.css} ${cur.x} ${cur.y}, crosshair`); else b.style.removeProperty('--cur');
    if (window.App && App.reader && App.reader.setCursor) App.reader.setCursor(cur ? `${cur.css} ${cur.x} ${cur.y}, crosshair` : '');
  }
};

window.Cursors = Cursors;
/* ═══════════════ right-click menu ═══════════════ */
function selectWordAt(x, y) {
  try {
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null; if (!r) return;
    const n = r.startContainer, el = n.nodeType === 3 ? n.parentElement : n; if (!el || !el.closest || !el.closest('.textLayer')) return;
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    sel.modify('move', 'backward', 'word'); sel.modify('extend', 'forward', 'word');
  } catch (e) { }
}
Object.assign(App, {
  ctx: null,
  openCtx(x, y, info, hit) {
    this.hideFloating(); Dict.close();
    const el = $('#ctx'); this.ctx = { info, hit: hit && hit.type === 'hl' ? hit : null, x, y };
    const sel = !!info, hh = this.ctx.hit, colorRow = COLORS.map(c => `<button class="sw${(hh ? hh.item.c : this.color) === c ? ' on' : ''}" data-a="color" data-c="${c}" style="--c:${c}" title="${sel || hh ? 'Highlight with this colour' : 'Use this colour'}"></button>`).join('');
    const b = (a, label, opts) => `<button data-a="${a}"${opts && opts.dis ? ' disabled' : ''}>${label}${opts && opts.k ? `<small>${opts.k}</small>` : ''}</button>`;
    let h = `<div class="ctx-h">${hh ? 'Highlight' : sel ? 'Selected text' : 'Highlighter'}</div><div class="ctx-sw">${colorRow}</div>`;
    if (hh) h += b('del', '🗑 Remove highlight') + b('ulx', hh.item.k === 'ul' ? '🖍 Make it a highlight' : 'U̲ Make it an underline') + b('note', hh.item.n ? '📝 Edit note' : '📝 Add note') + b('define', '📖 Define & simplify') + b('copy', '⎘ Copy text');
    else {
      h += b('hl', '🖍 Highlight', { dis: !sel }) + b('ul', 'U̲ Underline', { dis: !sel }) + b('define', '📖 Define & simplify', { dis: !sel, k: 'D' }) + b('note', '📝 Note', { dis: !sel }) + b('copy', '⎘ Copy', { dis: !sel });
    }
    h += '<hr>' + b('undo', '↶ Undo', { dis: !this.undoStack.length, k: 'Ctrl+Z' }) + b('redo', '↷ Redo', { dis: !(this.redoStack || []).length, k: 'Ctrl+Y' }) + '<hr>' +
      b('toolhl', this.tool === 'hl' ? '🖍 Highlighter: ON — click to turn off' : '🖍 Switch highlighter on', { k: 'H' }) + b('bookmark', '🔖 Bookmark this page', { k: 'Ctrl+D' });
    h += b('layout', '📖 Reading layout…');
    el.innerHTML = h; el.classList.add('on');
    const w = el.offsetWidth, hgt = el.offsetHeight;
    el.style.left = clamp(x, 6, innerWidth - w - 6) + 'px'; el.style.top = clamp(y, 6, innerHeight - hgt - 6) + 'px';
  },
  closeCtx() { const el = $('#ctx'); if (el) el.classList.remove('on'); this.ctx = null; },
  ctxAction(a, el) {
    const c = this.ctx; if (!c) return; const info = c.info, hit = c.hit; this.closeCtx();
    const rect = (info && info.rect) || { left: c.x, right: c.x, top: c.y, bottom: c.y, width: 0, height: 0 };
    if (a === 'color') {
      const col = el.dataset.c; this.setColor(col);
      if (hit) { this.mutate(() => { hit.item.c = col; }); this.refreshAnn([hit.item]); }
      else if (info) { this.createAnn(info, 'hl', col); this.reader.clearSelection && this.reader.clearSelection(); }
      else toast('Colour changed', 900);
    } else if (a === 'hl') { this.createAnn(info, 'hl', this.color); this.reader.clearSelection && this.reader.clearSelection(); }
    else if (a === 'ul') { this.createAnn(info, 'ul', this.color); this.reader.clearSelection && this.reader.clearSelection(); }
    else if (a === 'ulx') { this.mutate(() => { hit.item.k = hit.item.k === 'ul' ? 'hl' : 'ul'; }); this.refreshAnn([hit.item]); }
    else if (a === 'del') { this.mutate(() => { this.ann.hl = this.ann.hl.filter(h => h !== hit.item); }); this.refreshAnn([hit.item]); toast('Removed — Ctrl+Z to undo'); }
    else if (a === 'note') { if (hit) this.openNoteEditor({ kind: 'hl', item: hit.item }, rect); else { const made = this.createAnn(info, 'hl', this.color, true); this.reader.clearSelection && this.reader.clearSelection(); } }
    else if (a === 'define') { Dict.open(info ? info.text : hit.item.t, rect); }
    else if (a === 'copy') { const t = info ? info.text : hit.item.t; navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Copy failed')); }
    else if (a === 'undo') this.undo(); else if (a === 'redo') this.redo();
    else if (a === 'toolhl') this.setTool(this.tool === 'hl' ? 'select' : 'hl');
    else if (a === 'bookmark') this.toggleMark();
    else if (a === 'layout') { const m = this; setTimeout(() => m.toggleLayout(), 0); }
  },
  toggleLayout() {
    if (!this.reader) return; const cur = this.reader.lmode(), r = ($('#tbLayout') || document.body).getBoundingClientRect();
    const it = (l, label) => [(cur === l ? '✓ ' : '\u2003') + label, () => this.chooseLayout(l)];
    this.openMenu(r, [it('book', '📖 Book — two-page spread'), it('single', '📄 Page by page — one page at a time'), it('scroll', '📜 Scrolling — continuous')]);
  },
  chooseLayout(l) {
    if (!this.reader || !this.reader.setLayout) return; this.layout = l; DB.setSetting('layout', l); this.reader.setLayout(l);
    toast({ book: '📖 Book view', single: '📄 Page by page', scroll: '📜 Scrolling view' }[l], 1400);
  },
  onLayout(l) { const b = $('#tbLayout'); if (b) { b.classList.toggle('on', l !== 'scroll'); b.title = 'Reading layout: ' + ({ book: 'Book', single: 'Page by page', scroll: 'Scrolling' }[l] || '') + ' (click to change)'; } },
  onEpubContext(e, contents) {                       // right-click inside an EPUB page
    try {
      const d = contents.document, w = contents.window; if (!w.getSelection().toString().trim() && d.caretRangeFromPoint) {
        const r = d.caretRangeFromPoint(e.clientX, e.clientY); if (r) { const s = w.getSelection(); s.removeAllRanges(); s.addRange(r); s.modify('move', 'backward', 'word'); s.modify('extend', 'forward', 'word'); }
      }
      const info = this.reader._selInfo(contents), o = this.reader._frameOffset(contents);
      this.openCtx(e.clientX + o.x, e.clientY + o.y, info, null);
    } catch (x) { reportError(x, 'epub ctx'); }
  }
});

/* ═══════════════ redo + glide hook on top of the main undo system ═══════════════ */
App.redoStack = [];
const _mutate = App.mutate, _undo = App.undo;
App.mutate = function (fn) { this.redoStack = []; return _mutate.call(this, fn); };
App.undo = function () {
  const s = this.undoStack.pop(); if (!s) { toast('Nothing to undo'); return; }
  this.redoStack.push(JSON.stringify(this.ann)); this.ann = App.normAnn(JSON.parse(s));
  this.reader && this.reader.refreshAll(); this.saveAnnSoon(); this.renderNotes(); this.updateMarkBtn(); toast('Undone');
};
App.redo = function () {
  const s = this.redoStack.pop(); if (!s) { toast('Nothing to redo'); return; }
  this.undoStack.push(JSON.stringify(this.ann)); this.ann = App.normAnn(JSON.parse(s));
  this.reader && this.reader.refreshAll(); this.saveAnnSoon(); this.renderNotes(); this.updateMarkBtn(); toast('Redone');
};

/* ═══════════════ dictionary / simpler words / translate ═══════════════ */
const Dict = {
  el: null, text: '', words: [], mode: 'word', tab: 'mean', lang: 'hi', cache: {}, data: {}, tok: 0,
  LANGS: [['hi', 'Hindi'], ['pa', 'Punjabi'], ['ur', 'Urdu'], ['bn', 'Bengali'], ['ta', 'Tamil'], ['te', 'Telugu'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['ar', 'Arabic'], ['zh-CN', 'Chinese'], ['ja', 'Japanese']],
  COMMON: new Set('about above after again against almost already although always another because before between beyond certain cannot could during either enough every following generally however including including itself maybe might never nothing others otherwise perhaps rather several should something sometimes through together toward under until usually various without within would'.split(' ')),

  init() {
    this.el = $('#dict'); this.lang = lsGet('br_lang') || 'hi';
    this.el.addEventListener('click', safe(e => {
      const t = e.target.closest('[data-t]'); if (t) { this.tab = t.dataset.t; this.render(); return; }
      const a = e.target.closest('[data-d]'); if (!a) return; const d = a.dataset.d;
      if (d === 'close') this.close();
      else if (d === 'say') this.say(this.text);
      else if (d === 'copy') navigator.clipboard.writeText(a.dataset.v || this.text).then(() => toast('Copied'));
      else if (d === 'word') this.open(a.dataset.v, this._rect, true);
      else if (d === 'hl') { if (App.reader) { toast('Select the text in the book, then use Highlight'); } }
    }, 'dict'));
    this.el.addEventListener('change', safe(e => { if (e.target.id === 'dictLang') { this.lang = e.target.value; lsSet('br_lang', this.lang); delete this.data.tr; this.render(); } }, 'dictlang'));
    document.addEventListener('mousedown', e => { if (this.el.classList.contains('on') && !e.target.closest('#dict,#pop,#ctx')) { if (!e.target.closest('.textLayer,.pv-scroll,.ev-area')) this.close(); else if (!getSelection().toString()) this.close(); } }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && this.el.classList.contains('on')) { this.close(); } }, true);
  },
  say(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .95; speechSynthesis.speak(u); } catch (e) { toast('Speech is not available'); } },
  close() { if (this.el) this.el.classList.remove('on'); this.tok++; try { speechSynthesis.cancel(); } catch (e) { } },
  open(text, rect, keepPos) {
    text = String(text || '').replace(/\s+/g, ' ').trim(); if (!text) return;
    if (!this.el) this.init();
    App.hideFloating(); App.closeCtx && App.closeCtx();
    this.text = text; this.words = (text.match(/[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’-]*/g) || []);
    this.mode = this.words.length <= 1 ? 'word' : 'phrase'; this.tab = this.mode === 'word' ? 'mean' : 'simple'; this.data = {}; this.tok++;
    this._rect = rect || this._rect; this.render(true);
    if (!keepPos || !this.el.style.left) this.place(this._rect);
    this.load(this.tab);
  },
  place(r) {
    const el = this.el; r = r || { left: innerWidth / 2, right: innerWidth / 2, top: 120, bottom: 140 }; const w = el.offsetWidth, h = el.offsetHeight;
    let x = (r.left + r.right) / 2 - w / 2, y = r.bottom + 12; if (y + h > innerHeight - 10) y = Math.max(10, r.top - h - 12);
    el.style.left = clamp(x, 10, innerWidth - w - 10) + 'px'; el.style.top = clamp(y, 10, innerHeight - h - 10) + 'px';
  },
  shell() {
    const tabs = this.mode === 'word' ? [['mean', 'Meaning'], ['simple', 'Simpler words'], ['tr', 'Translate']] : [['simple', 'Simpler'], ['mean', 'Hard words'], ['tr', 'Translate']];
    return `<div class="dict-h"><div class="dict-t"><b>${esc(this.text.length > 60 ? this.text.slice(0, 57) + '…' : this.text)}</b><span id="dictPh"></span></div><button class="dict-i" data-d="say" title="Read aloud">🔊</button><button class="dict-i" data-d="close" title="Close (Esc)">✕</button></div>
      <div class="dict-tabs">${tabs.map(t => `<button data-t="${t[0]}" class="${this.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div class="dict-b" id="dictBody"></div>`;
  },
  render(full) {
    const el = this.el; if (full || !$('#dictBody', el)) { el.innerHTML = this.shell(); el.classList.add('on'); } else { $$('.dict-tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === this.tab)); }
    $('#dictBody', el).innerHTML = this.body();
    if (!this.data[this.tab] || !this.data[this.tab].done) this.load(this.tab);
  },
  body() {
    const d = this.data[this.tab];
    if (!d) return '<div class="dict-load"><i></i> Looking it up…</div>';
    return d.html;
  },
  async j(url, ms) {
    if (this.cache[url]) return this.cache[url];
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 9000);
    try { const r = await fetch(url, { signal: ctl.signal }); clearTimeout(t); if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status); const v = r.status === 404 ? null : await r.json(); this.cache[url] = v; return v; }
    catch (e) { clearTimeout(t); throw e; }
  },
  offline(msg) { return `<div class="dict-msg">⚠ ${esc(msg || (navigator.onLine === false ? 'You are offline.' : 'Could not reach the dictionary service.'))}<br><small>Dictionary, simpler words and translation need an internet connection.</small></div>`; },
  async load(tab) {
    const tok = this.tok; const set = (html, done = true) => { if (tok !== this.tok) return; this.data[tab] = { html, done }; if (this.tab === tab) { const b = $('#dictBody', this.el); if (b) b.innerHTML = html; this.place(this._rect); } };
    try {
      if (tab === 'mean') this.mode === 'word' ? set(await this.meaning(this.words[0] || this.text)) : set(await this.hardWords());
      else if (tab === 'simple') this.mode === 'word' ? set(await this.synonymsHtml(this.words[0] || this.text)) : set(await this.simplify());
      else if (tab === 'tr') set(await this.translate());
    } catch (e) { set(this.offline()); }
  },

  /* ── dictionary meaning ── */
  async lookup(w) {
    const base = w.toLowerCase(); const tries = [base]; if (/ies$/.test(base)) tries.push(base.replace(/ies$/, 'y')); if (/(es|s)$/.test(base)) { tries.push(base.replace(/es$/, '')); tries.push(base.replace(/s$/, '')); }
    if (/ing$/.test(base)) { tries.push(base.replace(/ing$/, '')); tries.push(base.replace(/ing$/, 'e')); } if (/ed$/.test(base)) { tries.push(base.replace(/ed$/, '')); tries.push(base.replace(/d$/, '')); }
    for (const t of [...new Set(tries)]) { if (t.length < 2) continue; const r = await this.j('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(t)); if (Array.isArray(r) && r.length) return { entry: r, word: t }; }
    return null;
  },
  async meaning(w) {
    const r = await this.lookup(w);
    if (!r) { // fallback: Datamuse short definitions (covers many technical words)
      const m = await this.j('https://api.datamuse.com/words?sp=' + encodeURIComponent(w.toLowerCase()) + '&md=d&max=1');
      if (m && m[0] && m[0].defs && m[0].defs.length) return `<div class="dict-def">${m[0].defs.slice(0, 4).map(x => { const [p, ...d] = x.split('\t'); return `<div class="dd"><em>${esc({ n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' }[p] || p)}</em> ${esc(d.join(' '))}</div>`; }).join('')}</div>`;
      return `<div class="dict-msg">No dictionary entry found for “${esc(w)}”.<br><small>Try the <b>Simpler words</b> or <b>Translate</b> tab.</small></div>`;
    }
    const e = r.entry[0]; const ph = (e.phonetics || []).find(p => p.text) || { text: e.phonetic || '' }; const phEl = $('#dictPh'); if (phEl && ph.text) phEl.textContent = ph.text;
    const html = (e.meanings || []).slice(0, 4).map(m => `<div class="dict-def"><div class="pos">${esc(m.partOfSpeech)}</div>${(m.definitions || []).slice(0, 3).map((d, i) => `<div class="dd"><span class="n">${i + 1}</span><div>${esc(d.definition)}${d.example ? `<div class="ex">“${esc(d.example)}”</div>` : ''}</div></div>`).join('')}</div>`).join('');
    return (r.word !== w.toLowerCase() ? `<div class="dict-note">Showing the base form: <b>${esc(r.word)}</b></div>` : '') + html;
  },

  /* ── simpler synonyms ── */
  async freqOf(w) { const r = await this.j('https://api.datamuse.com/words?sp=' + encodeURIComponent(w.toLowerCase()) + '&md=fp&max=1'); const x = r && r[0]; const f = x && (x.tags || []).find(t => /^f:/.test(t)); return { f: f ? parseFloat(f.slice(2)) : 0.05, pos: x ? (x.tags || []).filter(t => /^(n|v|adj|adv)$/.test(t)) : [] }; },
  async simpler(w) {
    const lw = w.toLowerCase(); const [self, syn, ml] = await Promise.all([this.freqOf(lw), this.j('https://api.datamuse.com/words?rel_syn=' + encodeURIComponent(lw) + '&md=fp&max=25'), this.j('https://api.datamuse.com/words?ml=' + encodeURIComponent(lw) + '&md=fp&max=30')]);
    const fr = x => { const t = (x.tags || []).find(z => /^f:/.test(z)); return t ? parseFloat(t.slice(2)) : 0; };
    const seen = new Set(); const out = [];
    [...(syn || []), ...(ml || [])].forEach(x => { if (!/^[a-z]+$/.test(x.word) || x.word === lw || seen.has(x.word)) return; seen.add(x.word); const f = fr(x); if (f >= Math.max(5, self.f * 3)) out.push({ w: x.word, f, pos: (x.tags || []).filter(t => /^(n|v|adj|adv)$/.test(t)), syn: (syn || []).includes(x) }); });
    out.sort((a, b) => (b.syn - a.syn) || (b.f - a.f));
    return { self, list: out };
  },
  async synonymsHtml(w) {
    const { self, list } = await this.simpler(w);
    if (!list.length) return `<div class="dict-msg">No simpler word found — “${esc(w)}” is already about as simple as it gets, or it is a technical term.<br><small>Check the <b>Meaning</b> tab.</small></div>`;
    return `<div class="dict-note">Easier words that mean about the same as <b>${esc(w)}</b>:</div><div class="chips2">${list.slice(0, 10).map(x => `<button class="chip2${x.syn ? ' strong' : ''}" data-d="word" data-v="${esc(x.w)}" title="Look up “${esc(x.w)}”">${esc(x.w)}</button>`).join('')}</div><div class="dict-note" style="margin-top:8px">Green = closest meaning · tap a word for its definition.</div>`;
  },

  /* ── phrase → simpler wording ── */
  async hardList() {
    const toks = (this.text.match(/[A-Za-z][A-Za-z'’-]*/g) || []); const seen = new Set(); const hard = [];
    toks.forEach((t, i) => { const lw = t.toLowerCase(); if (seen.has(lw) || lw.length < 7 || this.COMMON.has(lw)) return; seen.add(lw); hard.push(t); });
    return hard.sort((a, b) => b.length - a.length).slice(0, 8);
  },
  async simplify() {
    const hard = await this.hardList(); if (!hard.length) return `<div class="dict-simple">${esc(this.text)}</div><div class="dict-note">This is already in plain words — nothing to simplify. Try <b>Translate</b>.</div>`;
    const res = await Promise.all(hard.map(async w => { try { const r = await this.simpler(w); return { w, self: r.self, c: r.list.find(x => x.f >= Math.max(8, r.self.f * 4) && x.w.length <= w.length + 1 && (!r.self.pos.length || !x.pos.length || x.pos.some(p => r.self.pos.includes(p)))) }; } catch (e) { return { w, err: true }; } }));
    if (res.every(r => r.err)) throw new Error('offline');
    let out = esc(this.text); const swaps = [];
    res.forEach(r => {
      if (!r.c || r.self.f >= 25 || /(ing|ed)$/i.test(r.w)) return;           // common word or inflected form — leave alone
      const re = new RegExp('\\b' + r.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
      out = out.replace(re, m => `<mark>${m[0] === m[0].toUpperCase() && m.length > 1 && m[1] === m[1].toLowerCase() ? r.c.w[0].toUpperCase() + r.c.w.slice(1) : r.c.w}</mark>`); swaps.push([r.w, r.c.w]);
    });
    if (!swaps.length) return `<div class="dict-simple">${esc(this.text)}</div><div class="dict-note">No easier everyday words found for the hard terms here (${hard.map(esc).join(', ')}). Open <b>Hard words</b> for their meanings.</div>`;
    return `<div class="dict-simple">${out}</div><div class="dict-note" style="margin-top:8px"><b>Swapped:</b> ${swaps.map(s => `<span class="sw2">${esc(s[0])} → <b>${esc(s[1])}</b></span>`).join(' ')}</div><div class="dict-row"><button class="pop-btn" data-d="copy" data-v="${esc(out.replace(/<[^>]+>/g, ''))}">⎘ Copy simpler text</button></div>`;
  },
  async hardWords() {
    const hard = await this.hardList(); if (!hard.length) return '<div class="dict-msg">No difficult words in this line.</div>';
    const rows = await Promise.all(hard.slice(0, 6).map(async w => { let d = ''; try { const r = await this.lookup(w); if (r && r.entry[0].meanings[0]) d = r.entry[0].meanings[0].definitions[0].definition; else { const m = await this.j('https://api.datamuse.com/words?sp=' + encodeURIComponent(w.toLowerCase()) + '&md=d&max=1'); if (m && m[0] && m[0].defs) d = m[0].defs[0].split('\t')[1] || ''; } } catch (e) { } return { w, d }; }));
    return rows.map(r => `<div class="dict-def"><div class="pos"><button class="chip2" data-d="word" data-v="${esc(r.w)}">${esc(r.w)}</button></div><div class="dd"><div>${r.d ? esc(r.d) : '<small>No definition found</small>'}</div></div></div>`).join('');
  },

  /* ── translate ── */
  async translate() {
    const sel = `<div class="dict-row"><label for="dictLang">Translate to</label><select id="dictLang">${this.LANGS.map(l => `<option value="${l[0]}"${l[0] === this.lang ? ' selected' : ''}>${l[1]}</option>`).join('')}</select></div>`;
    const chunks = []; let cur = ''; (this.text.match(/[^.!?]+[.!?]*\s*/g) || [this.text]).forEach(s => { if ((cur + s).length > 440) { if (cur) chunks.push(cur); cur = s.slice(0, 440); } else cur += s; }); if (cur) chunks.push(cur);
    const parts = []; for (const c of chunks.slice(0, 4)) { const r = await this.j('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(c.trim()) + '&langpair=en|' + this.lang, 12000); parts.push(r && r.responseData ? r.responseData.translatedText : ''); }
    const t = parts.join(' ').trim(); if (!t) return sel + this.offline('No translation was returned.');
    const lg = this.LANGS.find(l => l[0] === this.lang)[1];
    return sel + `<div class="dict-simple tr" lang="${esc(this.lang)}">${esc(t)}</div><div class="dict-row"><button class="pop-btn" data-d="copy" data-v="${esc(t)}">⎘ Copy ${esc(lg)} text</button></div>` + (chunks.length > 4 ? '<div class="dict-note">Only the first part of a long selection is translated.</div>' : '');
  }
};
window.Dict = Dict;
window.addEventListener('DOMContentLoaded', () => { Dict.init(); Cursors.apply('select', App.color); });

/* ═══════════════ wire the right-click menu + context events ═══════════════ */
document.addEventListener('contextmenu', safe(e => {
  if (window.matchMedia('(pointer:coarse)').matches) return;                                   // touch: long-press selects text, the selection popup handles actions
  if (!App.reader || !e.target.closest('#viewer')) return;
  e.preventDefault();
  let info = App.reader.getSelectionInfo ? App.reader.getSelectionInfo() : null;
  if (!info && App.mode === 'pdf') { selectWordAt(e.clientX, e.clientY); info = App.reader.getSelectionInfo(); }
  const hit = App.reader.hitTest ? App.reader.hitTest(e.clientX, e.clientY) : null;
  App.openCtx(e.clientX, e.clientY, info, hit);
}, 'ctxmenu'));
document.addEventListener('click', safe(e => {
  const b = e.target.closest('#ctx button'); if (b && !b.disabled) { App.ctxAction(b.dataset.a, b); return; }
  if (!e.target.closest('#ctx')) App.closeCtx();
}, 'ctxclick'), true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') App.closeCtx(); }, true);
window.addEventListener('blur', () => App.closeCtx());

/* ═══════════════ Android shell: back button, "open with" files ═══════════════ */
(function () {
  const C = window.Capacitor; if (!C || !(C.isNativePlatform && C.isNativePlatform())) return;
  document.documentElement.classList.add('native');
  const P = C.Plugins || {};
  if (P.App) P.App.addListener('backButton', safe(() => {
    if (Dict.el && Dict.el.classList.contains('on')) return Dict.close();
    if ($('#ctx').classList.contains('on')) return App.closeCtx();
    if ($('#pop').classList.contains('on') || $('#menu').classList.contains('on')) return App.hideFloating();
    if (App.sideOpen) return App.setSide(false);
    if (!$('#sbar').hidden) return App.hideSearch();
    if (App.reader) return App.closeBook();
    P.App.exitApp();
  }, 'back'));
  window.__erCheck = async () => {                         // a PDF/EPUB opened from Files / Drive / WhatsApp via "Open with Easy Read"
    try {
      const j = window.EasyReadNative && EasyReadNative.takePending(); if (!j) return; const o = JSON.parse(j);
      const r = await fetch(C.convertFileSrc('file://' + o.path)); const b = await r.blob();
      if (App.reader) await App.closeBook();
      await App.importFiles([new File([b], o.name, { type: o.type || b.type })]);
    } catch (e) { reportError(e, 'open-with'); }
  };
  window.addEventListener('load', () => setTimeout(window.__erCheck, 700));
})();

/* ═══════════════ Ads (Android app only): banner on the library screen, interstitial now and then; never while reading ═══════════════ */
(function () {
  const C = window.Capacitor; if (!C || !(C.isNativePlatform && C.isNativePlatform()) || !C.registerPlugin) return;
  let Ads; try { Ads = C.registerPlugin('EasyAds'); } catch (e) { return; }
  const setH = h => document.documentElement.style.setProperty('--ad-h', (h || 0) + 'px');
  const lg = k => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } }, ls = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  try { Ads.addListener('bannerHeight', e => setH(e.height)); } catch (e) { }
  window.addEventListener('load', async () => {
    try { const r = await Ads.init(); if (r && r.privacyOptions) window.__adsPrivacy = () => Ads.privacyOptions(); Ads.showBanner().then(r => setH(r.height)).catch(() => { }); } catch (e) { }
  });
  const showScreen = App.showScreen.bind(App);
  App.showScreen = function (id) { showScreen(id); try { if (id === 'lib') Ads.showBanner().then(r => setH(r.height)); else { setH(0); Ads.hideBanner(); } } catch (e) { } };
  const closeBook = App.closeBook.bind(App);
  App.closeBook = async function () {                       // every 3rd closed book and at most once per 4 minutes
    await closeBook();
    try { const n = lg('er_closes') + 1; ls('er_closes', n); if (n % 3 === 0 && Date.now() - lg('er_lastAd') > 240000) { ls('er_lastAd', Date.now()); setTimeout(() => Ads.showInterstitial().catch(() => { }), 700); } } catch (e) { }
  };
})();

/* ═══════════════ Stylus / S Pen / Apple Pencil: double-tap on empty space = shortcut, palm rejection ═══════════════ */
window.Stylus = (function () {
  const ACTIONS = [
    ['bars', 'Hide / show toolbars (focus mode)'], ['tool', 'Switch pen ↔ select'], ['cycle', 'Cycle tools (select → highlight → pen → eraser)'],
    ['undo', 'Undo last annotation'], ['mark', 'Bookmark this page'], ['search', 'Search in book'], ['side', 'Contents / notes panel'], ['off', 'Off']];
  const S = { seen: false, penDown: false, last: null, action: 'off', prevTool: 'select', finger: 'auto' };
  try { S.action = localStorage.getItem('er_penDbl') || 'off'; if (S.action === 'bars' && !localStorage.getItem('er_penDblSet')) S.action = 'off'; S.finger = localStorage.getItem('er_finger') || 'auto'; } catch (e) { }
  S.setAction = a => { S.action = a; try { localStorage.setItem('er_penDblSet', '1'); } catch (e) { } try { localStorage.setItem('er_penDbl', a); } catch (e) { } toast(a === 'off' ? 'Stylus double-tap off' : 'Stylus double-tap: ' + (ACTIONS.find(x => x[0] === a) || [])[1]); };
  S.actions = ACTIONS;
  S.run = function () {
    const A = window.App; if (!A || S.action === 'off') return;
    switch (S.action) {
      case 'bars': { const on = document.body.classList.toggle('focus'); toast(on ? 'Toolbars hidden — double-tap again to show' : 'Toolbars shown'); break; }
      case 'tool': if (A.tool === 'pen') A.setTool(S.prevTool && S.prevTool !== 'pen' ? S.prevTool : 'select'); else { S.prevTool = A.tool; A.setTool('pen'); } break;
      case 'cycle': { const o = ['select', 'hl', 'pen', 'erase'], n = o[(o.indexOf(A.tool) + 1) % o.length]; A.setTool(n); toast('Tool: ' + n); break; }
      case 'undo': A.undo(); break;
      case 'mark': A.toggleMark(); break;
      case 'search': document.getElementById('tbSearch').click(); break;
      case 'side': document.getElementById('tbSide').click(); break;
    }
  };
  // is the tapped spot empty (no text, annotation, button or link)?
  function empty(e, epub) {
    const t = e.target; if (!t || !t.closest) return false;
    if (t.closest('button,a,input,textarea,.hr,.sn,.hn,.bk-arrow,#pop,#menu,#dict,#ctx')) return false;
    if (epub) { if (t.closest('img,svg,a')) return false; if (t === t.ownerDocument.documentElement || t === t.ownerDocument.body) return true; return ![...t.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); }
    return !t.closest('.textLayer span');
  }
  S.attach = function (root, epub) {
    root.addEventListener('pointerdown', e => { if (e.pointerType === 'pen') S.seen = true; }, true);
    root.addEventListener('pointerup', e => {
      if (e.pointerType !== 'pen') return;
      if (S.action === 'off' || (window.App && window.App.tool === 'pen' && !epub && false)) return;
      const now = Date.now(), L = S.last, p = { t: now, x: e.clientX, y: e.clientY };
      if (!empty(e, epub)) { S.last = null; return; }
      if (L && now - L.t < 380 && Math.hypot(L.x - p.x, L.y - p.y) < 36) { S.last = null; S.run(); } else S.last = p;
    }, true);
  };
  document.addEventListener('DOMContentLoaded', () => { const v = document.getElementById('viewer'); if (v) S.attach(v, false); });
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'pen') { S.seen = true; S.penDown = true; } }, true);
  ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, e => { if (e.pointerType === 'pen') setTimeout(() => { S.penDown = false; }, 350); }, true));
  // finger writing: auto = fingers write until a stylus is detected, then they only move the page; on = always write; off = never write
  S.fingerDraws = () => S.finger === 'on' || (S.finger === 'auto' && !S.seen);
  S.setFinger = m => { S.finger = m; try { localStorage.setItem('er_finger', m); } catch (e) { } S.refreshUI(); };
  S.cycleFinger = () => { const n = { auto: 'off', off: 'on', on: 'auto' }[S.finger] || 'auto'; S.setFinger(n); toast({ auto: 'Finger writing: Auto (fingers move the page once a stylus is used)', off: 'Finger writing: Off (fingers only move the page)', on: 'Finger writing: On' }[n], 2200); };
  S.refreshUI = () => { const b = document.getElementById('tbFinger'); if (!b) return; b.dataset.mode = S.finger; b.classList.toggle('on', S.finger === 'on'); b.title = 'Writing with fingers: ' + S.finger.toUpperCase() + ' (tap to change)'; };
  document.addEventListener('DOMContentLoaded', () => { const b = document.getElementById('tbFinger'); if (b) { b.addEventListener('click', () => S.cycleFinger()); S.refreshUI(); } });
  return S;
})();

/* ═══════════════ Writing sound: soft pen / pencil / marker scratch while drawing (synthesised, follows stroke speed) ═══════════════ */
window.PenSound = (function () {
  const P = { on: true }; try { P.on = localStorage.getItem('er_penSound') !== '0'; } catch (e) { }
  let ctx, src, filt, gain, lfo, last = null, active = false, idle;
  P.set = v => { P.on = v; try { localStorage.setItem('er_penSound', v ? '1' : '0'); } catch (e) { } if (!v) stop(); };
  function init() {
    if (ctx) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0, b = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.35 * b + w; d[i] = b * 0.5; }   // slightly dull noise = paper grain
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = 0.9; gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filt); filt.connect(gain); gain.connect(ctx.destination); src.start(); return true;
  }
  function tone() { const t = window.App && App.penType || 'pen'; return t === 'pencil' ? { f: 2600, g: 0.5 } : t === 'marker' ? { f: 1500, g: 0.38 } : { f: 4200, g: 0.28 }; }
  function stop() { active = false; last = null; if (gain) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04); }
  document.addEventListener('pointerdown', e => {
    if (!P.on || !window.App || App.tool !== 'pen' || !e.target.closest || !e.target.closest('.pg,.pv-scroll')) return;
    if (e.pointerType === 'touch' && window.Stylus && Stylus.seen) return;
    if (!init()) return; if (ctx.state === 'suspended') ctx.resume(); active = true; last = { x: e.clientX, y: e.clientY, t: performance.now() };
  }, true);
  document.addEventListener('pointermove', e => {
    if (!active || !last) return; const now = performance.now(), dt = Math.max(1, now - last.t), v = Math.hypot(e.clientX - last.x, e.clientY - last.y) / dt;   // px per ms
    last = { x: e.clientX, y: e.clientY, t: now }; const k = tone(), lvl = Math.min(1, v / 1.4);
    gain.gain.setTargetAtTime(lvl * k.g, ctx.currentTime, 0.03); filt.frequency.setTargetAtTime(k.f * (0.8 + lvl * 0.5), ctx.currentTime, 0.03);
    clearTimeout(idle); idle = setTimeout(() => gain && gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04), 90);
  }, true);
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, stop, true));
  return P;
})();
