/* Book Reader — application: library, reader chrome, tools, annotations, persistence */
'use strict';
const COLORS = ['#ffe066', '#8ce99a', '#74c0fc', '#faa2c1', '#ffa94d', '#d0bfff'];
const HL_COLORS = ['#ffe066', '#c0eb75', '#8ce99a', '#74c0fc', '#faa2c1', '#ffa94d', '#d0bfff', '#ff8787', '#63e6be', '#e9ecef'];
const PEN_COLORS = ['#1b1b1b', '#495057', '#1c3faa', '#3b6cf6', '#0b7285', '#2b8a3e', '#e03131', '#e8590c', '#f08c00', '#c2255c', '#862e9c', '#5f3dc4', '#7f5539', '#ffffff'];
const PENCIL_COLORS = ['#3a3a3c', '#6c6c70', '#8d6e63', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad', '#e84393', '#2d3436'];
const ZSTEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6];
const I = {
  ul: '<svg viewBox="0 0 24 24"><path d="M7 4v7a5 5 0 0 0 10 0V4M5 21h14"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12l-4 4H4zM16 20v-4h4"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  hl: '<svg viewBox="0 0 24 24"><path d="M9 11l-5 5v4h4l5-5M9 11l6-6 4 4-6 6M9 11l4 4"/></svg>'
};

const App = {
  mode: null, reader: null, meta: null, ann: null, tool: 'select', color: COLORS[0], penW: 2.6, penHl: false,
  theme: 'light', undoStack: [], popCtx: null, locateFor: null, opening: false, sideOpen: false, sideTab: 'toc',

  /* ═══════════ boot ═══════════ */
  async init() {
    await DB.open(); DB.persist();
    this.theme = await DB.setting('theme', 'light'); this.color = await DB.setting('color', COLORS[0]);
    this.penW = await DB.setting('penW', 2.6); this.penHl = await DB.setting('penHl', false); this.penType = await DB.setting('penType', this.penHl ? 'marker' : 'pen');
    this.sideOpen = await DB.setting('sideOpen', false); this.layout = await DB.setting('layout', 'book'); if (!['book', 'single', 'scroll'].includes(this.layout)) this.layout = 'book';
    this.applyTheme(this.theme, true); this.updateColorDot();
    this.bindUI(); this.bindGlobal();
    await this.renderLibrary();
  },
  showScreen(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); },
  busy(on, txt) { const b = $('#busy'); b.classList.toggle('on', !!on); if (txt) $('#busyTxt').textContent = txt; },

  /* ═══════════ theme / colour ═══════════ */
  applyTheme(t, silent) {
    this.theme = t; document.documentElement.dataset.theme = t; DB.setSetting('theme', t);
    if (this.reader && this.reader.setTheme) this.reader.setTheme(t);
    if (!silent) toast('Theme: ' + t[0].toUpperCase() + t.slice(1));
  },
  cycleTheme() { const o = ['light', 'dark', 'sepia']; this.applyTheme(o[(o.indexOf(this.theme) + 1) % 3]); },
  updateColorDot() { $('#tbColorDot').style.background = this.color; },
  setColor(c) { this.color = c; DB.setSetting('color', c); this.updateColorDot(); window.Cursors && Cursors.apply(this.tool, c); },

  /* ═══════════ library ═══════════ */
  async renderLibrary() {
    const body = $('#libBody'); let books = [];
    try { books = (await DB.all('books')).sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0)); } catch (e) { reportError(e, 'lib'); }
    const q = ($('#libSearch').value || '').trim().toLowerCase();
    const list = q ? books.filter(b => ((b.title || b.name) + ' ' + (b.author || '')).toLowerCase().includes(q)) : books;
    if (!books.length) {
      body.innerHTML = `<div class="empty"><div class="big"><img src="logo.svg" width="84" height="84" alt="" style="border-radius:22px;box-shadow:0 10px 26px rgba(20,34,74,.35)"></div><h2>Your library is empty</h2><p>Open a PDF or EPUB — or just drag &amp; drop files anywhere in this window.<br>Everything you highlight, write and draw is saved automatically.</p>
      <button class="btn primary" id="emptyOpen">Open a book</button>
      <div class="tips"><span>🖍 Select text → highlight</span><span>🤏 Pinch or Ctrl+scroll to zoom</span><span>💾 Auto-saves your place</span><span>🌙 Dark &amp; sepia themes</span></div></div>`;
      $('#emptyOpen').onclick = () => this.pickFiles(); return;
    }
    let html = '';
    const cont = !q && books.find(b => b.lastOpened && (b.progress || 0) < 0.995);
    if (cont) {
      html += `<div class="lib-h">Continue reading</div><div class="cont" data-id="${cont.id}">${cont.cover ? `<img src="${cont.cover}" alt="">` : '<div class="nocv">📘</div>'}<div><h3>${esc(cont.title || cont.name)}</h3><p>${cont.type === 'pdf' && cont.pages ? 'Page ' + Math.max(1, Math.round((cont.progress || 0) * cont.pages)) + ' of ' + cont.pages + ' · ' : ''}${Math.round((cont.progress || 0) * 100)}% read · ${fmtDate(cont.lastOpened)}</p><div class="bar"><i style="width:${Math.round((cont.progress || 0) * 100)}%"></i></div></div><button class="go">Resume ›</button></div>`;
    }
    html += `<div class="lib-h">${q ? 'Results' : 'All books'} · ${list.length}</div><div class="grid">` + list.map(b => `<div class="card${b.error ? ' err' : ''}" data-id="${b.id}" title="${esc(b.name)}"><span class="badge">${(b.type || '').toUpperCase()}</span><button class="x" title="Remove from library" data-del="${b.id}">✕</button><div class="cv">${b.cover ? `<img loading="lazy" src="${b.cover}" alt="">` : '📘'}</div><div class="bar"><i style="width:${Math.round((b.progress || 0) * 100)}%"></i></div><div class="meta"><div class="t">${esc(b.title || b.name)}</div><div class="s"><span>${b.pages ? b.pages + ' pages' : fmtSize(b.size || 0)}</span><span>${b.lastOpened ? fmtDate(b.lastOpened) : 'New'}</span></div></div></div>`).join('') + '</div>';
    body.innerHTML = html;
  },
  pickFiles() {
    if (window.showOpenFilePicker) {
      window.showOpenFilePicker({ multiple: true, types: [{ description: 'Books', accept: { 'application/pdf': ['.pdf'], 'application/epub+zip': ['.epub'] } }] })
        .then(async hs => { const fs = []; for (const h of hs) { try { fs.push({ file: await h.getFile(), handle: h }); } catch (e) { } } this.importFiles(fs); })
        .catch(e => { if (e && e.name !== 'AbortError') $('#fileIn').click(); });
    } else $('#fileIn').click();
  },
  async importFiles(files) {
    files = Array.from(files || []).map(f => (f && f.file) ? f : { file: f });
    files = files.filter(f => f.file && (/\.(pdf|epub)$/i.test(f.file.name) || /pdf|epub/i.test(f.file.type)));
    if (!files.length) { toast('Please choose PDF or EPUB files'); return; }
    this.busy(true, 'Adding to library…'); const ids = []; let failed = 0;
    for (const f of files) {
      try { this.busy(true, 'Adding “' + f.file.name.slice(0, 40) + '”…'); ids.push(await this._importOne(f.file, f.handle)); }
      catch (e) { failed++; toast('Could not add “' + f.file.name.slice(0, 40) + '”: ' + ((e && e.message) || 'unreadable file').slice(0, 80), 4000); }
    }
    this.busy(false);
    await this.renderLibrary();
    if (ids.length === 1 && !failed) this.openBook(ids[0]); else if (ids.length) toast('Added ' + ids.length + ' book' + (ids.length > 1 ? 's' : ''));
  },
  async _importOne(file, handle) {
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 1024)); const hs = String.fromCharCode.apply(null, head);
    const type = hs.indexOf('%PDF') !== -1 ? 'pdf' : (head[0] === 0x50 && head[1] === 0x4b && /\.epub$/i.test(file.name)) ? 'epub' : null;
    if (!type) throw new Error('not a valid PDF or EPUB');
    const id = (await sha(buf.slice(0, 1048576))) + '-' + file.size.toString(36);
    let meta = await DB.get('books', id); const rec = await DB.get('files', id);
    if (this.locateFor && this.locateFor !== id) { toast('That is a different file from the missing book — added as a new book'); }
    this.locateFor = null;
    if (!meta) {
      const info = await (type === 'pdf' ? PdfReader : EpubReader).cover(buf);
      meta = { id, name: file.name, type, size: file.size, added: Date.now(), lastOpened: 0, progress: 0, pages: info.pages || 0, cover: info.cover || '', title: info.title || file.name.replace(/\.(pdf|epub)$/i, ''), author: info.author || '' };
    }
    if (handle) meta.handle = handle;
    if (!rec || !rec.blob) {
      const ok = await DB.put('files', { id, blob: new Blob([buf], { type: type === 'pdf' ? 'application/pdf' : 'application/epub+zip' }) });
      if (!ok && !handle) toast('Note: could not keep a private copy of this book — keep the original file where it is.', 4500);
    }
    meta.missing = false; await DB.put('books', meta); return id;
  },
  async removeBook(id) {
    const m = await DB.get('books', id); if (!m) return;
    if (!confirm('Remove “' + (m.title || m.name) + '” from your library?\n\nIts highlights, notes and bookmarks will be deleted too (use Backup first to keep them).')) return;
    await DB.del('books', id); await DB.del('files', id); await DB.del('ann', id); this.renderLibrary(); toast('Removed');
  },

  /* ═══════════ open / close a book ═══════════ */
  async openBook(id) {
    if (this.opening) return; this.opening = true; this.busy(true, 'Opening…');
    try {
      const meta = await DB.get('books', id); if (!meta) throw new Error('Book not found');
      let buf = null; const rec = await DB.get('files', id);
      if (rec && rec.blob) buf = await rec.blob.arrayBuffer();
      else if (meta.handle) { try { let p = await meta.handle.queryPermission({ mode: 'read' }); if (p !== 'granted') p = await meta.handle.requestPermission({ mode: 'read' }); if (p === 'granted') buf = await (await meta.handle.getFile()).arrayBuffer(); } catch (e) { } }
      if (!buf) { this.busy(false); this.opening = false; this.locateFor = id; toast('The book file isn’t stored here — please select it again', 3500); $('#fileIn').click(); return; }
      const ar = await DB.get('ann', id); this.ann = App.normAnn(ar && ar.data); this.meta = meta; this.undoStack = [];
      this.showScreen('rd'); this.mode = meta.type;
      const host = $('#viewer'); host.innerHTML = '';
      this.reader = new (meta.type === 'epub' ? EpubReader : PdfReader)(host, this);
      $('#tbTitle').textContent = meta.title || meta.name; document.title = (meta.title || meta.name) + ' — Easy Read';
      $('#tbFlow').hidden = meta.type !== 'epub'; $('#pgInput').readOnly = meta.type === 'epub';
      $('#zPage').hidden = meta.type === 'epub';
      this.setTool('select', true);
      await this.watchdog(this.reader.open(buf, meta.pos), 45000);
      meta.lastOpened = Date.now(); await DB.put('books', meta);
      this.setSide(this.sideOpen, this.sideTab); this.loadOutline(); this.renderNotes(); this.updateMarkBtn();
      if (meta.type === 'pdf' && !meta.pages) { meta.pages = this.reader.total; DB.put('books', meta); }
      if (!DB.ok) toast('⚠ Storage is unavailable — use Backup to export your highlights', 4000);
    } catch (e) {
      reportError(e, 'open'); try { this.reader && this.reader.destroy(); } catch (_) { } this.reader = null; this.meta = null;
      this.showScreen('lib'); toast('Could not open this book — the file may be damaged or protected.', 4000);
      try { const m = await DB.get('books', id); if (m) { m.error = true; DB.put('books', m); } } catch (_) { } this.renderLibrary();
    } finally { this.busy(false); this.opening = false; }
  },
  /** Never leave the user staring at a spinner: give up if opening takes > ms of *visible* time. */
  watchdog(p, ms) {
    return new Promise((res, rej) => {
      let vis = 0; const iv = setInterval(() => { if (!document.hidden) vis += 1000; if (vis >= ms) { clearInterval(iv); rej(new Error('Timed out while opening the book')); } }, 1000);
      p.then(v => { clearInterval(iv); res(v); }, e => { clearInterval(iv); rej(e); });
    });
  },
  async closeBook() {
    if (!this.reader) { this.showScreen('lib'); return; }
    this.hideFloating(); await this.flush();
    try { this.reader.destroy(); } catch (e) { } this.reader = null; this.meta = null; this.ann = null;
    this.hideSearch(); document.title = 'Easy Read'; this.showScreen('lib'); this.renderLibrary();
  },
  normAnn(d) { d = d || {}; return { v: 1, hl: d.hl || [], ink: d.ink || [], notes: d.notes || [], marks: d.marks || [] }; },

  /* ═══════════ persistence ═══════════ */
  saveAnnSoon: debounce(function () { App.saveAnn(); }, 150),
  async saveAnn() { if (this.meta && this.ann) { try { await DB.put('ann', { id: this.meta.id, data: this.ann }); } catch (e) { reportError(e, 'saveAnn'); } } },
  savePosSoon: debounce(function () { App.savePos(); }, 900),
  async savePos() {
    if (!this.meta || !this.reader) return;
    try {
      const m = this.meta; m.pos = this.reader.getPos();
      m.progress = this.mode === 'pdf' ? clamp(((m.pos.page || 1) - 1 + (m.pos.y || 0)) / Math.max(1, this.reader.total), 0, 1) : clamp(m.pos.pct || 0, 0, 1);
      if (this.mode === 'pdf' && (m.pos.page || 1) >= this.reader.total && (m.pos.y || 0) > .5) m.progress = 1;
      m.lastOpened = Date.now(); await DB.put('books', m);
    } catch (e) { reportError(e, 'savePos'); }
  },
  async flush() { await this.saveAnn(); await this.savePos(); },
  mutate(fn) {
    if (!this.ann) return;
    this.undoStack.push(JSON.stringify(this.ann)); if (this.undoStack.length > 40) this.undoStack.shift();
    fn(); this.saveAnnSoon(); this.renderNotes(); this.updateMarkBtn();
  },
  undo() {
    const s = this.undoStack.pop(); if (!s) { toast('Nothing to undo'); return; }
    this.ann = App.normAnn(JSON.parse(s)); this.reader && this.reader.refreshAll(); this.saveAnnSoon(); this.renderNotes(); this.updateMarkBtn(); toast('Undone');
  },

  /* ═══════════ reader callbacks (used by the engines) ═══════════ */
  onPage(n, total, extra) {
    this.pageNo = n;
    if (extra && extra.epub) { $('#pgInput').value = n + '%'; $('#pgTot').textContent = extra.label || ''; }
    else { $('#pgInput').value = n; $('#pgTot').textContent = '/ ' + total; }
    this.updateMarkBtn(); this.savePosSoon(); this.syncSlider(n, total, extra);
    const b = $('#pgBadge'); if (!extra) { b.textContent = 'Page ' + n + ' of ' + total; b.classList.add('on'); clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('on'), 900); }
  },
  syncSlider(n, total, extra) {
    const r = $('#pgRange'); if (!r || this._sliding) return; const ep = extra && extra.epub;
    r.min = ep ? 0 : 1; r.max = ep ? 100 : Math.max(1, total || 1); r.value = n; r.step = 1;
    $('#psL').textContent = ep ? n + '%' : n; $('#psR').textContent = ep ? '100%' : (total || '');
    r.style.setProperty('--p', ((n - r.min) / Math.max(1, r.max - r.min) * 100) + '%');
  },
  initSlider() {
    const r = $('#pgRange'); if (!r) return; let tm;
    const go = (final) => { const v = +r.value; if (!this.reader) return; r.style.setProperty('--p', ((v - r.min) / Math.max(1, r.max - r.min) * 100) + '%'); $('#psL').textContent = this.mode === 'epub' ? v + '%' : v;
      if (this.mode === 'pdf') this.reader.goto(v, 0, true); else if (final && this.reader.gotoPct && !this.reader.gotoPct(v)) toast('Still measuring the book — try again in a moment'); };
    r.addEventListener('pointerdown', () => { this._sliding = true; });
    r.addEventListener('input', safe(() => { if (this.mode === 'pdf') { clearTimeout(tm); tm = setTimeout(() => go(false), 30); } else { const v = +r.value; $('#psL').textContent = v + '%'; } }, 'slider'));
    r.addEventListener('change', safe(() => { go(true); setTimeout(() => { this._sliding = false; }, 200); }, 'sliderchg'));
    ['pointerup', 'pointercancel', 'blur'].forEach(t => r.addEventListener(t, () => setTimeout(() => { this._sliding = false; }, 400)));
    r.addEventListener('keydown', e => e.stopPropagation());
  },
  onZoom(z, fit) {
    $('#zVal').textContent = Math.round(z * 100) + '%';
    $('#zWidth').classList.toggle('on', fit === 'width'); $('#zPage').classList.toggle('on', fit === 'page');
  },
  onPosChanged() { this.savePosSoon(); },
  onKey(e) { this.keydown(e); },

  /* ═══════════ tools ═══════════ */
  setTool(t, silent) {
    if (this.mode === 'epub' && ['pen', 'note', 'erase'].includes(t)) { toast('Pen, sticky notes and eraser work in PDFs. In EPUBs use highlight, underline and notes on highlights.', 3500); return; }
    this.tool = t; $$('#tools .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
    document.body.className = 'tool-' + t; this.hideFloating(); window.Cursors && Cursors.apply(t, this.color);
    if (this.reader && this.reader.clearSelection) this.reader.clearSelection();
    if (!silent) toast({ select: 'Select text', hl: 'Highlighter — select text to highlight it', ul: 'Underline — select text to underline it', pen: 'Pen — draw on the page', note: 'Sticky note — click where you want a note', erase: 'Eraser — click or drag over annotations', hand: 'Hand — drag to move the page' }[t], 1800);
  },

  /* ═══════════ selection → annotations ═══════════ */
  onSelection(info) {
    if (this.tool === 'hl' || this.tool === 'ul') {
      this.createAnn(info, this.tool, this.color); if (this.reader.clearSelection) this.reader.clearSelection(); return;
    }
    if (this.tool !== 'select') return;
    this.popCtx = { mode: 'select', info };
    this.showPop(`<div class="pop-row">${COLORS.map(c => `<button class="sw" data-a="color" data-c="${c}" style="--c:${c}" title="Highlight"></button>`).join('')}<span class="pop-sep"></span>
      <button class="pop-btn" data-a="ul">${I.ul}Underline</button><button class="pop-btn" data-a="note">${I.note}Note</button><button class="pop-btn" data-a="define">📖 Define</button><button class="pop-btn" data-a="copy">${I.copy}Copy</button></div>`, info.rect);
  },
  createAnn(info, k, c, openNote) {
    let created = [];
    this.mutate(() => {
      const ts = Date.now();
      if (info.epub) { const h = { id: uid(), k, c, cfi: info.cfi, t: info.text, n: '', ts }; this.ann.hl.push(h); created.push(h); }
      else info.items.forEach((it, i) => { const h = { id: uid(), k, c, p: it.p, r: it.r, t: i === 0 ? info.text : '(continued)', n: '', ts }; this.ann.hl.push(h); created.push(h); });
    });
    if (this.reader && this.reader.markFresh) this.reader.markFresh(created);
    this.refreshAnn(created);
    if (openNote && created[0]) setTimeout(() => this.openNoteEditor({ kind: 'hl', item: created[0] }, info.rect), 30);
    return created;
  },
  refreshAnn(items) {
    if (!this.reader) return;
    if (this.mode === 'epub') { this.reader.refreshAnnotations(); return; }
    const pages = new Set((items || []).map(h => h.p).filter(Boolean)); if (!pages.size) this.reader.refreshAll(); else pages.forEach(p => this.reader.refresh(p));
  },
  onHit(hit, ev) {
    if (hit.type === 'note') { this.openNoteEditor({ kind: 'note', item: hit.item }, { left: ev.clientX, top: ev.clientY, right: ev.clientX, bottom: ev.clientY, width: 0, height: 0 }); return; }
    if (hit.type !== 'hl') return;
    if (this.tool === 'erase') return;
    const h = hit.item; this.popCtx = { mode: 'edit', item: h };
    this.showPop(`<div class="pop-q">${esc((h.t || '').slice(0, 140))}</div><div class="pop-row">${COLORS.map(c => `<button class="sw${h.c === c ? ' on' : ''}" data-a="color" data-c="${c}" style="--c:${c}"></button>`).join('')}<span class="pop-sep"></span>
      <button class="pop-btn" data-a="ul">${h.k === 'ul' ? I.hl + 'Highlight' : I.ul + 'Underline'}</button><button class="pop-btn" data-a="note">${I.note}${h.n ? 'Edit note' : 'Note'}</button><button class="pop-btn" data-a="define">📖</button><button class="pop-btn" data-a="copy">${I.copy}</button><button class="pop-btn danger" data-a="del">${I.del}</button></div>`, hit.rect || { left: ev.clientX, top: ev.clientY, right: ev.clientX, bottom: ev.clientY, width: 0, height: 0 });
  },
  onNewNote(p, x, y, rect) {
    const n = { id: uid(), p, x: clamp(x, 0, 1), y: clamp(y, 0, 1), t: '', c: this.color, ts: Date.now(), isNew: true };
    this.openNoteEditor({ kind: 'note', item: n, isNew: true }, rect);
  },
  openNoteEditor(ctx, rect) {
    this.popCtx = Object.assign({ mode: 'note' }, ctx);
    const it = ctx.item, val = ctx.kind === 'hl' ? it.n : it.t;
    this.showPop(`<div class="pop-note">${ctx.kind === 'hl' ? `<div class="pop-q">${esc((it.t || '').slice(0, 140))}</div>` : ''}<textarea id="noteTa" placeholder="Write a note…  (Ctrl+Enter to save)">${esc(val || '')}</textarea>
      <div class="pop-row">${(ctx.kind === 'note' && !ctx.isNew) || (ctx.kind === 'hl' && it.n) ? '<button class="pop-btn danger" data-a="delnote">' + I.del + 'Delete</button>' : ''}<button class="pop-btn" data-a="notecancel">Cancel</button><button class="btn primary" style="height:30px" data-a="notesave">Save</button></div></div>`, rect);
    this.popKeep = true; setTimeout(() => { const ta = $('#noteTa'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 30);
  },
  commitNote(save) {
    const c = this.popCtx; if (!c || c.mode !== 'note') return;
    const ta = $('#noteTa'), val = ta ? ta.value.trim() : null;
    this.popCtx = null; this.popKeep = false;
    if (!save || val == null) return;
    if (c.kind === 'hl') { if ((c.item.n || '') !== val) { this.mutate(() => { c.item.n = val; }); this.refreshAnn([c.item]); } }
    else if (c.isNew) { if (val) { delete c.item.isNew; c.item.t = val; this.mutate(() => this.ann.notes.push(c.item)); this.reader.refresh(c.item.p); } }
    else if (c.item.t !== val) { this.mutate(() => { c.item.t = val; }); this.reader.refresh(c.item.p); }
  },

  /* ═══════════ floating popup ═══════════ */
  showPop(html, rect) { const p = $('#pop'); p.innerHTML = html; p.classList.add('on'); this.popKeep = false; this.placePop(rect); },
  placePop(r) {
    const p = $('#pop'), w = p.offsetWidth, h = p.offsetHeight; r = r || { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 };
    // keep clear of the toolbar / search bar at the top
    let minY = 8; ['#tb', '#sbar'].forEach(q => { const el = $(q); if (el && el.offsetParent !== null && !el.hidden) minY = Math.max(minY, el.getBoundingClientRect().bottom + 6); });
    const maxY = innerHeight - h - 8, coarse = matchMedia('(pointer:coarse)').matches;
    const x = (r.left + r.right) / 2 - w / 2, above = r.top - h - 10, below = r.bottom + (coarse ? 34 : 10);   // touch: below the selection, away from the system copy bar and handles
    let y = coarse ? below : above;
    if (coarse ? y > maxY : y < minY) y = coarse ? above : below;
    if (y > maxY || y < minY) y = r.bottom + 10;
    p.style.left = clamp(x, 8, innerWidth - w - 8) + 'px'; p.style.top = clamp(y, minY, Math.max(minY, maxY)) + 'px';
  },
  hideFloating(soft) {
    const p = $('#pop'); if (!p.classList.contains('on')) { $('#menu').classList.remove('on'); return; }
    if (soft && this.popKeep) return;
    if (this.popCtx && this.popCtx.mode === 'note') this.commitNote(true);
    p.classList.remove('on'); this.popCtx = null; this.popKeep = false; $('#menu').classList.remove('on');
  },
  popAction(a, el) {
    const c = this.popCtx; if (!c) return;
    if (a === 'color') {
      const col = el.dataset.c; this.setColor(col);
      if (c.mode === 'select') { this.createAnn(c.info, 'hl', col); this.afterSel(c.info); }
      else if (c.mode === 'edit') { this.mutate(() => { c.item.c = col; }); this.refreshAnn([c.item]); this.hideFloating(); }
    } else if (a === 'ul') {
      if (c.mode === 'select') { this.createAnn(c.info, 'ul', this.color); this.afterSel(c.info); }
      else if (c.mode === 'edit') { this.mutate(() => { c.item.k = c.item.k === 'ul' ? 'hl' : 'ul'; }); this.refreshAnn([c.item]); this.hideFloating(); }
    } else if (a === 'note') {
      if (c.mode === 'select') { const rect = c.info.rect; this.createAnn(c.info, 'hl', this.color, true); this.afterSel(c.info, true); }
      else if (c.mode === 'edit') { const it = c.item, r = $('#pop').getBoundingClientRect(); this.popCtx = null; this.openNoteEditor({ kind: 'hl', item: it }, r); }
    } else if (a === 'define') {
      const t = c.mode === 'select' ? c.info.text : c.item.t, r = $('#pop').getBoundingClientRect(); this.hideFloating(); Dict.open(t, r);
    } else if (a === 'copy') {
      const t = c.mode === 'select' ? c.info.text : c.item.t; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied'), () => toast('Copy failed'));
      this.hideFloating();
    } else if (a === 'del') {
      this.mutate(() => { this.ann.hl = this.ann.hl.filter(h => h !== c.item); }); this.refreshAnn([c.item]); this.hideFloating(); toast('Deleted — Ctrl+Z to undo');
    } else if (a === 'notesave') { this.commitNote(true); $('#pop').classList.remove('on'); }
    else if (a === 'notecancel') { this.popCtx.mode === 'note' && (this.popCtx = null); this.popKeep = false; $('#pop').classList.remove('on'); }
    else if (a === 'delnote') {
      if (c.kind === 'hl') { this.mutate(() => { c.item.n = ''; }); this.refreshAnn([c.item]); }
      else { this.mutate(() => { this.ann.notes = this.ann.notes.filter(n => n !== c.item); }); this.reader.refresh(c.item.p); }
      this.popCtx = null; this.popKeep = false; $('#pop').classList.remove('on');
    }
  },
  afterSel(info, keep) { if (this.reader.clearSelection) this.reader.clearSelection(); if (!keep) this.hideFloating(); },
  paletteMenu(rect) {
    this.popCtx = { mode: 'palette' };
    const sw = list => '<div class="pop-row pal">' + list.map(c => `<button class="sw${this.color === c ? ' on' : ''}" data-a="setcolor" data-c="${c}" style="--c:${c}"></button>`).join('') + '<label class="sw custom" title="Custom colour">+<input type="color" id="customCol" value="' + (/^#[0-9a-f]{6}$/i.test(this.color) ? this.color : '#3b6cf6') + '"></label></div>';
    const t = this.penType || 'pen', ty = (k, n) => `<button class="pop-btn${t === k ? ' on' : ''}" data-a="pentype" data-k="${k}">${n}</button>`;
    const w = (n, v) => `<button class="pop-btn${Math.abs(this.penW - v) < 0.01 ? ' on' : ''}" data-a="penw" data-w="${v}">${n}</button>`;
    let h;
    if (this.tool === 'pen') h = '<div class="pop-row"><span class="pop-q" style="margin:0">Tip</span>' + ty('pen', '🖊 Ink pen') + ty('pencil', '✏ Pencil') + ty('marker', '🖍 Marker') + '</div>' + sw(t === 'pencil' ? PENCIL_COLORS : PEN_COLORS) + '<div class="pop-row" style="margin-top:8px"><span class="pop-q" style="margin:0">Size</span>' + w('Fine', 1.2) + w('Thin', 1.6) + w('Medium', 2.6) + w('Thick', 5) + w('Bold', 8) + '</div><div class="pop-row" style="margin-top:8px"><button class="pop-btn" data-a="fingermode">☝ Finger writing: ' + Stylus.finger.toUpperCase() + '</button></div><div class="pop-row" style="margin-top:8px"><button class="pop-btn' + (PenSound.on ? ' on' : '') + '" data-a="pensound">' + (PenSound.on ? '🔊 Writing sound: on' : '🔇 Writing sound: off') + '</button></div>';
    else h = sw(this.tool === 'hl' || this.tool === 'ul' ? HL_COLORS : [...HL_COLORS.slice(0, 6), ...PEN_COLORS.slice(2, 8)]) + '<div class="pop-row" style="margin-top:8px"><span class="pop-q" style="margin:0">Pen tip</span>' + ty('pen', 'Ink') + ty('pencil', 'Pencil') + ty('marker', 'Marker') + '</div>';
    this.showPop(h, rect);
    const ci = $('#customCol'); if (ci) { ci.addEventListener('input', () => { this.setColor(ci.value); }); ci.addEventListener('change', () => { this.setColor(ci.value); this.hideFloating(); }); }
  },
  penStyle(type) { type = type || this.penType || 'pen'; return type === 'pencil' ? { w: Math.max(0.9, this.penW * 0.72), o: 0.82, ty: 'pencil' } : type === 'marker' ? { w: this.penW * 1.6, o: 0.45, ty: 'marker' } : { w: this.penW, o: 1, ty: 'pen' }; },

  /* ═══════════ sidebar: contents / notes / bookmarks ═══════════ */
  setSide(open, tab) {
    this.sideOpen = open; if (tab) this.sideTab = tab; DB.setSetting('sideOpen', open);
    $('#side').classList.toggle('open', open); $$('.side-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.sideTab));
    if (open) this.renderSide();
    if (this.reader && this.mode === 'pdf' && this.reader.fitMode) setTimeout(() => this.reader.fit(this.reader.fitMode), 230); else if (this.reader && this.mode === 'epub') setTimeout(() => { try { this.reader.rendition.resize(); } catch (e) { } }, 230);
  },
  renderSide() { if (this.sideTab === 'toc') this.renderToc(); else if (this.sideTab === 'notes') this.renderNotes(true); else this.renderMarks(); },
  async loadOutline() { this.outline = this.reader ? await this.reader.getOutline() : []; if (this.sideOpen && this.sideTab === 'toc') this.renderToc(); },
  renderToc() {
    const b = $('#sideBody'), o = this.outline || [];
    if (!o.length) { b.innerHTML = '<div class="side-empty">This book has no table of contents.<br>Use the page box or scroll to navigate.</div>'; return; }
    const draw = (items, d) => items.map((i, k) => `<a data-path="${d}.${k}">${esc(i.title || 'Untitled')}</a>` + (i.items && i.items.length ? `<div class="sub">${draw(i.items, d + '.' + k)}</div>` : '')).join('');
    b.innerHTML = '<div class="toc">' + draw(o, 'r') + '</div>';
    this._tocMap = {}; const walk = (items, d) => items.forEach((i, k) => { this._tocMap[d + '.' + k] = i; walk(i.items || [], d + '.' + k); }); walk(o, 'r');
  },
  noteItems() {
    const A = this.ann; if (!A) return []; const out = [];
    A.hl.forEach(h => out.push({ type: 'hl', h, p: h.p || 0, y: h.r && h.r[0] ? h.r[0][1] : 0, ts: h.ts }));
    A.notes.forEach(n => out.push({ type: 'note', n, p: n.p, y: n.y, ts: n.ts }));
    const byPage = {}; A.ink.forEach(s => { (byPage[s.p] = byPage[s.p] || []).push(s); });
    Object.keys(byPage).forEach(p => out.push({ type: 'ink', p: +p, y: 0, list: byPage[p], ts: byPage[p][0].ts || 0 }));
    return out.sort((a, b) => this.mode === 'pdf' ? ((a.p - b.p) || (a.y - b.y)) : (a.ts - b.ts));
  },
  renderNotes(force) {
    const items = this.noteItems(); const cnt = $('#noteCnt'); if (cnt) cnt.textContent = items.length || '';
    if (!this.sideOpen || this.sideTab !== 'notes') return; if (!force && !$('#sideBody')) return;
    const b = $('#sideBody');
    if (!items.length) { b.innerHTML = '<div class="side-empty">No highlights or notes yet.<br><br>Select text and pick a colour, or switch on the <b>Highlighter</b> tool and just select.</div>'; return; }
    b.innerHTML = `<div class="side-actions"><button class="btn" data-x="md">⬇ Export notes (.md)</button><button class="btn" data-x="copy">📋 Copy all</button></div>` +
      items.map((it, i) => {
        if (it.type === 'hl') return `<div class="nrow" data-i="${i}"><span class="dot" style="--c:${it.h.c}"></span><div class="tx"><div class="pn">${this.mode === 'pdf' ? 'PAGE ' + it.p : (it.h.k === 'ul' ? 'UNDERLINE' : 'HIGHLIGHT')}${it.h.k === 'ul' && this.mode === 'pdf' ? ' · UNDERLINE' : ''}</div><div class="q">${esc((it.h.t || '').slice(0, 200))}</div>${it.h.n ? `<div class="nr">${esc(it.h.n)}</div>` : ''}</div><button class="del" data-del="${i}" title="Delete">✕</button></div>`;
        if (it.type === 'note') return `<div class="nrow" data-i="${i}"><span class="dot" style="--c:${it.n.c || '#ffd43b'}"></span><div class="tx"><div class="pn">PAGE ${it.p} · NOTE</div><div class="q">${esc(it.n.t)}</div></div><button class="del" data-del="${i}" title="Delete">✕</button></div>`;
        return `<div class="nrow" data-i="${i}"><span class="dot" style="--c:${it.list[0].c}"></span><div class="tx"><div class="pn">PAGE ${it.p} · DRAWING</div><div class="q">${it.list.length} stroke${it.list.length > 1 ? 's' : ''}</div></div><button class="del" data-del="${i}" title="Delete">✕</button></div>`;
      }).join('');
    this._noteItems = items;
  },
  renderMarks() {
    const b = $('#sideBody'), m = this.ann ? this.ann.marks : [];
    if (!m.length) { b.innerHTML = '<div class="side-empty">No bookmarks yet.<br>Press <b>Ctrl+D</b> or the bookmark button to save your place.</div>'; return; }
    b.innerHTML = m.slice().sort((a, b) => (a.p || 0) - (b.p || 0) || a.ts - b.ts).map(x => `<div class="nrow" data-mark="${x.id}"><span class="dot" style="--c:var(--acc)"></span><div class="tx"><div class="pn">${x.p ? 'PAGE ' + x.p : 'BOOKMARK'}</div><div class="q">${esc(x.label || '')}</div></div><button class="del" data-delmark="${x.id}" title="Delete">✕</button></div>`).join('');
  },
  toggleMark() {
    if (!this.ann || !this.reader) return;
    if (this.mode === 'pdf') {
      const p = this.reader.cur, ex = this.ann.marks.find(m => m.p === p);
      this.mutate(() => { if (ex) this.ann.marks = this.ann.marks.filter(m => m !== ex); else this.ann.marks.push({ id: uid(), p, label: 'Page ' + p, ts: Date.now() }); });
      toast(ex ? 'Bookmark removed' : '🔖 Bookmarked page ' + p);
    } else {
      const cfi = this.reader.cfi; if (!cfi) return; const ex = this.ann.marks.find(m => m.cfi === cfi);
      this.mutate(() => { if (ex) this.ann.marks = this.ann.marks.filter(m => m !== ex); else this.ann.marks.push({ id: uid(), cfi, label: 'Saved position (' + Math.round((this.reader.pct || 0) * 100) + '%)', ts: Date.now() }); });
      toast(ex ? 'Bookmark removed' : '🔖 Bookmarked');
    }
    if (this.sideOpen && this.sideTab === 'marks') this.renderMarks();
  },
  updateMarkBtn() { const on = this.ann && this.reader && (this.mode === 'pdf' ? this.ann.marks.some(m => m.p === this.reader.cur) : this.ann.marks.some(m => m.cfi === this.reader.cfi)); $('#tbMark').classList.toggle('on', !!on); },
  notesMarkdown() {
    const items = this.noteItems().filter(i => i.type !== 'ink'); const t = this.meta ? (this.meta.title || this.meta.name) : 'Book';
    let md = `# ${t}\n_Exported from Easy Read on ${new Date().toLocaleDateString()}_\n\n`; let last = null;
    items.forEach(it => {
      if (this.mode === 'pdf' && it.p !== last) { md += `## Page ${it.p}\n\n`; last = it.p; }
      if (it.type === 'hl') { md += `> ${it.h.t}\n\n` + (it.h.n ? `**Note:** ${it.h.n}\n\n` : ''); } else md += `**Note:** ${it.n.t}\n\n`;
    });
    return md;
  },

  /* ═══════════ navigation / zoom ═══════════ */
  stepZoom(dir) {
    if (!this.reader) return; const z = this.reader.zoom || this.reader.font / 100;
    const next = dir > 0 ? ZSTEPS.find(s => s > z + 0.001) || ZSTEPS[ZSTEPS.length - 1] : [...ZSTEPS].reverse().find(s => s < z - 0.001) || ZSTEPS[0];
    this.reader.setZoom(next);
  },
  goPage(n) { if (this.mode === 'pdf') this.reader.goto(n); },

  /* ═══════════ search ═══════════ */
  showSearch() { $('#sbar').hidden = false; const i = $('#sInput'); i.focus(); i.select(); },
  hideSearch() { $('#sbar').hidden = true; if (this.reader && this.reader.search) { this.reader.hits = []; this.reader.refreshSearchLayers && this.reader.refreshSearchLayers(true); } $('#sCount').textContent = ''; },
  async runSearch(q) {
    if (!this.reader) return; $('#sCount').textContent = q ? 'Searching…' : '';
    await this.reader.search(q, (n, frac, done) => { $('#sCount').textContent = n ? n + ' match' + (n > 1 ? 'es' : '') + (done ? '' : '…') : (done ? 'No matches' : 'Searching ' + Math.round(frac * 100) + '%'); });
    if (this.reader.hits.length) { const i = this.reader.goHit(1); $('#sCount').textContent = i + ' / ' + this.reader.hits.length; }
  },
  nextHit(dir) { if (!this.reader || !this.reader.hits || !this.reader.hits.length) return; const i = this.reader.goHit(dir); $('#sCount').textContent = i + ' / ' + this.reader.hits.length; },

  /* ═══════════ backup / restore ═══════════ */
  async backup() {
    const books = await DB.all('books'), out = { app: 'bookreader', v: 1, exported: Date.now(), books: [] };
    for (const b of books) { const a = await DB.get('ann', b.id); const m = Object.assign({}, b); delete m.handle; out.books.push({ meta: m, ann: a ? a.data : App.normAnn() }); }
    download('book-reader-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(out), 'application/json'); toast('Backup saved to your Downloads folder');
  },
  async restore(file) {
    try {
      const d = JSON.parse(await file.text()); if (d.app !== 'bookreader' || !Array.isArray(d.books)) throw new Error('not an Easy Read backup');
      let n = 0;
      for (const e of d.books) {
        const ex = await DB.get('books', e.meta.id); const cur = await DB.get('ann', e.meta.id); const A = App.normAnn(cur && cur.data); const B = App.normAnn(e.ann);
        ['hl', 'ink', 'notes', 'marks'].forEach(k => { const ids = new Set(A[k].map(x => x.id)); B[k].forEach(x => { if (!ids.has(x.id)) A[k].push(x); }); });
        await DB.put('ann', { id: e.meta.id, data: A });
        if (!ex) { e.meta.missing = true; await DB.put('books', e.meta); }
        n++;
      }
      await this.renderLibrary(); toast('Restored ' + n + ' book' + (n > 1 ? 's' : '') + '. Books whose files are missing will ask you to re-select the file when opened.', 4500);
    } catch (e) { reportError(e, 'restore'); toast('That file is not a valid Easy Read backup', 3500); }
  },

  /* ═══════════ UI wiring ═══════════ */
  bindUI() {
    const on = (id, fn) => { const el = typeof id === 'string' ? $(id) : id; if (el) el.addEventListener('click', safe(fn, id)); };
    on('#btnOpen', () => this.pickFiles()); on('#btnLibTheme', () => this.cycleTheme());
    on('#btnLibMenu', () => { const r = $('#btnLibMenu').getBoundingClientRect(); this.openMenu(r, [...(window.__adsPrivacy ? [['🔒 Ad privacy settings', () => window.__adsPrivacy()]] : []), ['💾 Backup highlights & library…', () => this.backup()], ['📥 Restore from backup…', () => $('#restoreIn').click()], ['☝ Finger writing: ' + Stylus.finger.toUpperCase() + ' (tap to change)', () => Stylus.cycleFinger()], ['✒ Stylus double-tap action (off by default)…', () => this.stylusMenu($('#btnLibMenu').getBoundingClientRect())], 'hr', ['⌨ Keyboard shortcuts', () => this.shortcuts()]]); });
    $('#libSearch').addEventListener('input', debounce(safe(() => this.renderLibrary(), 'libsearch'), 120));
    $('#libBody').addEventListener('click', safe(e => {
      const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); this.removeBook(del.dataset.del); return; }
      const c = e.target.closest('[data-id]'); if (c) this.openBook(c.dataset.id);
    }, 'libclick'));
    $('#fileIn').addEventListener('change', safe(e => { const f = e.target.files; if (f && f.length) this.importFiles(f); e.target.value = ''; }, 'filein'));
    $('#restoreIn').addEventListener('change', safe(e => { const f = e.target.files && e.target.files[0]; if (f) this.restore(f); e.target.value = ''; }, 'restorein'));

    this.initSlider(); on('#tbBack', () => this.closeBook()); on('#tbSide', () => this.setSide(!this.sideOpen));
    on('#pgPrev', () => this.reader && (this.mode === 'pdf' ? (this.reader.layout === 'book' ? this.reader.bookTurn(-1) : this.reader.goto(this.reader.cur - 1)) : this.reader.prev()));
    on('#pgNext', () => this.reader && (this.mode === 'pdf' ? (this.reader.layout === 'book' ? this.reader.bookTurn(1) : this.reader.goto(this.reader.cur + 1)) : this.reader.next()));
    const pi = $('#pgInput'); pi.addEventListener('keydown', safe(e => { if (e.key === 'Enter') { const n = parseInt(pi.value, 10); if (n) this.goPage(n); pi.blur(); } e.stopPropagation(); }, 'pginput')); pi.addEventListener('focus', () => pi.select());
    on('#zOut', () => this.stepZoom(-1)); on('#zIn', () => this.stepZoom(1)); on('#zVal', () => this.reader && this.reader.setZoom(1));
    on('#zWidth', () => this.reader && this.reader.fit('width')); on('#zPage', () => this.reader && this.reader.fit('page'));
    $$('#tools .tool').forEach(b => b.addEventListener('click', safe(() => this.setTool(b.dataset.tool), 'tool')));
    on('#tbColor', () => this.paletteMenu($('#tbColor').getBoundingClientRect()));
    on('#tbSearch', () => $('#sbar').hidden ? this.showSearch() : this.hideSearch()); on('#tbMark', () => this.toggleMark()); on('#tbUndo', () => this.undo()); on('#tbRedo', () => this.redo()); on('#tbLayout', () => this.toggleLayout());
    on('#tbTheme', () => this.cycleTheme()); on('#tbFull', () => this.fullscreen());
    on('#tbFlow', () => { if (this.mode === 'epub') { const f = this.reader.flow === 'scroll' ? 'paged' : 'scroll'; this.reader.setFlow(f); toast(f === 'scroll' ? 'Scrolling mode' : 'Paged mode'); } });
    $('#sInput').addEventListener('input', debounce(safe(() => this.runSearch($('#sInput').value), 'search'), 280));
    $('#sInput').addEventListener('keydown', safe(e => { if (e.key === 'Enter') { e.preventDefault(); this.nextHit(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') this.hideSearch(); e.stopPropagation(); }, 'sinput'));
    on('#sNext', () => this.nextHit(1)); on('#sPrev', () => this.nextHit(-1)); on('#sClose', () => this.hideSearch());

    $$('.side-tabs button').forEach(b => b.addEventListener('click', safe(() => this.setSide(true, b.dataset.tab), 'sidetab')));
    $('#sideBody').addEventListener('click', safe(e => {
      const a = e.target.closest('.toc a'); if (a && this._tocMap) { const it = this._tocMap[a.dataset.path]; if (it) this.reader.gotoDest(it.dest); return; }
      const x = e.target.closest('[data-x]'); if (x) { if (x.dataset.x === 'md') { download(((this.meta.title || 'notes').replace(/[^\w\- ]+/g, '').slice(0, 60) || 'notes') + '-notes.md', this.notesMarkdown(), 'text/markdown'); toast('Notes exported'); } else navigator.clipboard.writeText(this.notesMarkdown()).then(() => toast('Copied to clipboard')); return; }
      const dm = e.target.closest('[data-delmark]'); if (dm) { this.mutate(() => { this.ann.marks = this.ann.marks.filter(m => m.id !== dm.dataset.delmark); }); this.renderMarks(); return; }
      const mk = e.target.closest('[data-mark]'); if (mk) { const m = this.ann.marks.find(z => z.id === mk.dataset.mark); if (m) this.mode === 'pdf' ? this.reader.goto(m.p) : this.reader.goto(m.cfi); return; }
      const del = e.target.closest('[data-del]'); if (del) { this.deleteNoteItem(this._noteItems[+del.dataset.del]); return; }
      const row = e.target.closest('.nrow[data-i]'); if (row) { const it = this._noteItems[+row.dataset.i]; if (!it) return; if (this.mode === 'pdf') this.reader.goto(it.p, it.y); else if (it.h && it.h.cfi) this.reader.goto(it.h.cfi); }
    }, 'sidebody'));

    // popup / menu delegation
    $('#pop').addEventListener('mousedown', e => { if (!e.target.closest('textarea')) e.preventDefault(); });   // keep text selection while clicking
    $('#pop').addEventListener('click', safe(e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'setcolor') { this.setColor(b.dataset.c); this.hideFloating(); }
      else if (a === 'penw') { this.penW = +b.dataset.w; DB.setSetting('penW', this.penW); toast('Pen size set'); this.hideFloating(); }
      else if (a === 'fingermode') { Stylus.cycleFinger(); this.paletteMenu($('#tbColor').getBoundingClientRect()); }
      else if (a === 'pensound') { PenSound.set(!PenSound.on); toast(PenSound.on ? 'Writing sound on' : 'Writing sound off'); this.paletteMenu($('#tbColor').getBoundingClientRect()); }
      else if (a === 'pentype') { this.penType = b.dataset.k; this.penHl = this.penType === 'marker'; DB.setSetting('penType', this.penType); DB.setSetting('penHl', this.penHl); toast({ pen: 'Ink pen', pencil: 'Pencil', marker: 'Marker pen' }[this.penType]); this.paletteMenu($('#tbColor').getBoundingClientRect()); }
      else if (a === 'penhl') { this.penHl = !this.penHl; DB.setSetting('penHl', this.penHl); toast(this.penHl ? 'Marker pen (translucent)' : 'Normal pen'); this.hideFloating(); }
      else this.popAction(a, b);
    }, 'pop'));
    $('#pop').addEventListener('keydown', safe(e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.popAction('notesave'); } else if (e.key === 'Escape') { e.preventDefault(); this.popAction('notecancel'); } e.stopPropagation(); }, 'popkey'));
    $('#menu').addEventListener('click', safe(e => { const b = e.target.closest('button'); if (b && this._menuFns && this._menuFns[b.dataset.k]) { $('#menu').classList.remove('on'); this._menuFns[b.dataset.k](); } }, 'menu'));
    document.addEventListener('mousedown', e => { if (!e.target.closest('#pop,#menu,#tbColor,.textLayer,.pv-scroll,.ev-area')) this.hideFloating(); }, true);
  },
  deleteNoteItem(it) {
    if (!it) return;
    this.mutate(() => { if (it.type === 'hl') this.ann.hl = this.ann.hl.filter(h => h !== it.h); else if (it.type === 'note') this.ann.notes = this.ann.notes.filter(n => n !== it.n); else this.ann.ink = this.ann.ink.filter(s => !it.list.includes(s)); });
    this.reader.refreshAll(); toast('Deleted — Ctrl+Z to undo');
  },
  openMenu(r, items) {
    const m = $('#menu'); this._menuFns = {};
    m.innerHTML = items.map((it, i) => { if (it === 'hr') return '<hr>'; this._menuFns[i] = it[1]; return `<button data-k="${i}">${it[0]}</button>`; }).join('');
    m.classList.add('on'); m.style.left = clamp(r.right - m.offsetWidth, 8, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  },
  stylusMenu(r) { setTimeout(() => this.openMenu(r, Stylus.actions.map(a => [(Stylus.action === a[0] ? '✓ ' : '    ') + a[1], () => Stylus.setAction(a[0])])), 30); },
  shortcuts() {
    alert('KEYBOARD SHORTCUTS\n\nCtrl + O ........ Open a book\nCtrl + F ........ Search in book\nCtrl + + / − ... Zoom in / out   (also Ctrl + mouse wheel or trackpad pinch)\nCtrl + 0 ........ Fit width        Ctrl + 1 ... 100 %\nPage Up / Down .. Previous / next screen\nHome / End ...... First / last page\nCtrl + D ........ Bookmark this page\nCtrl + Z / Y .... Undo / redo annotation change\nRight-click ..... Highlight colours, define, undo / redo\nD ............... Define / simplify / translate selected text\nArrow keys ...... Turn the page (book view)\nV H U P N E ..... Select · Highlight · Underline · Pen · Note · Eraser\n1 – 6 ........... Pick highlight colour\nT ............... Change theme\nF11 ............. Full screen\nEsc ............. Close popups / search');
  },
  fullscreen() { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) { } },

  /* ═══════════ global events ═══════════ */
  bindGlobal() {
    document.addEventListener('keydown', safe(e => this.keydown(e), 'key'));
    document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });          // never zoom the app UI itself
    window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault(); }, true);
    document.addEventListener('contextmenu', e => { if (e.target.closest('.card,.cont')) e.preventDefault(); });
    // drag & drop files
    let dc = 0;
    window.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dc++; $('#drop').classList.add('on'); } e.preventDefault(); });
    window.addEventListener('dragover', e => e.preventDefault());
    window.addEventListener('dragleave', () => { dc = Math.max(0, dc - 1); if (!dc) $('#drop').classList.remove('on'); });
    window.addEventListener('drop', safe(async e => {
      e.preventDefault(); dc = 0; $('#drop').classList.remove('on');
      const fs = []; const items = e.dataTransfer && e.dataTransfer.items ? [...e.dataTransfer.items] : [];
      for (const it of items) {
        if (it.kind !== 'file') continue;
        let h = null; try { if (it.getAsFileSystemHandle) h = await it.getAsFileSystemHandle(); } catch (_) { }
        const f = h && h.kind === 'file' ? await h.getFile() : it.getAsFile(); if (f) fs.push({ file: f, handle: h && h.kind === 'file' ? h : undefined });
      }
      if (!fs.length && e.dataTransfer) [...e.dataTransfer.files].forEach(f => fs.push({ file: f }));
      if (this.reader) { await this.closeBook(); }
      this.importFiles(fs);
    }, 'drop'));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); });
    window.addEventListener('pagehide', () => { this.saveAnn(); this.savePos(); });
    window.addEventListener('beforeunload', () => { this.saveAnn(); this.savePos(); });
  },
  keydown(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA/.test(tag) && !(e.ctrlKey || e.metaKey)) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key;
    if (ctrl && k.toLowerCase() === 'o') { e.preventDefault(); this.pickFiles(); return; }
    if (!this.reader) return;
    if (ctrl && k.toLowerCase() === 'f') { e.preventDefault(); this.showSearch(); return; }
    if (ctrl && (k === '+' || k === '=')) { e.preventDefault(); this.stepZoom(1); return; }
    if (ctrl && (k === '-' || k === '_')) { e.preventDefault(); this.stepZoom(-1); return; }
    if (ctrl && k === '0') { e.preventDefault(); this.reader.fit('width'); return; }
    if (ctrl && k === '1') { e.preventDefault(); this.reader.setZoom(1); return; }
    if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
    if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); this.toggleMark(); return; }
    if (/INPUT|TEXTAREA/.test(tag)) return;
    if (ctrl) return;
    if (k === 'Escape') { if (window.Dict && Dict.el && Dict.el.classList.contains('on')) Dict.close(); else if ($('#pop').classList.contains('on') || $('#menu').classList.contains('on')) this.hideFloating(); else if (!$('#sbar').hidden) this.hideSearch(); else if (this.tool !== 'select') this.setTool('select', true); return; }
    const pdf = this.mode === 'pdf';
    if (k === 'PageDown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); this.reader.scrollByPage ? this.reader.scrollByPage(1) : this.reader.scrollByPage(1); }
    else if (k === 'PageUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); this.reader.scrollByPage(-1); }
    else if (k.toLowerCase() === 'd') { const i = this.reader.getSelectionInfo && this.reader.getSelectionInfo(); if (i) Dict.open(i.text, i.rect); else toast('Select a word or line first, then press D'); }
    else if (k === 'ArrowRight' && pdf && this.reader.layout === 'book') { e.preventDefault(); this.reader.bookTurn(1); }
    else if (k === 'ArrowLeft' && pdf && this.reader.layout === 'book') { e.preventDefault(); this.reader.bookTurn(-1); }
    else if (k === 'ArrowRight' && !pdf) { e.preventDefault(); this.reader.next(); }
    else if (k === 'ArrowLeft' && !pdf) { e.preventDefault(); this.reader.prev(); }
    else if (k === 'Home' && pdf) { e.preventDefault(); this.reader.goto(1); }
    else if (k === 'End' && pdf) { e.preventDefault(); this.reader.goto(this.reader.total); }
    else if (k === 'F11') { e.preventDefault(); this.fullscreen(); }
    else if (/^[1-6]$/.test(k)) { this.setColor(COLORS[+k - 1]); toast('Colour ' + k, 900); }
    else {
      const t = { g: 'hand', v: 'select', h: 'hl', u: 'ul', p: 'pen', n: 'note', e: 'erase' }[k.toLowerCase()];
      if (t) { this.setTool(t); } else if (k.toLowerCase() === 't') this.cycleTheme();
    }
  }
};
window.App = App;
window.addEventListener('DOMContentLoaded', safe(() => App.init(), 'init'));
