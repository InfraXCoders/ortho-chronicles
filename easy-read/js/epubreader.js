/* Book Reader — EPUB engine (epub.js): paged / scrolling, font-size zoom, highlights, bookmarks */
'use strict';
class EpubReader {
  constructor(host, app) {
    this.host = host; this.app = app; this.book = null; this.rendition = null; this.destroyed = false;
    this.font = 110; this.flow = 'paginated'; this.single = false; this.pct = 0; this.cfi = null; this.drawn = new Map();
    host.innerHTML = '<div class="ev-wrap"><button class="ev-nav prev" title="Previous (←)">‹</button><div class="ev-area"></div><button class="ev-nav next" title="Next (→)">›</button></div>';
    this.area = $('.ev-area', host);
    $('.ev-nav.prev', host).onclick = safe(() => this.prev(), 'prev'); $('.ev-nav.next', host).onclick = safe(() => this.next(), 'next');
    this._redraw = debounce(() => { try { for (const [id, h] of this.drawn) this.rendition.annotations.remove(h.cfi, h.k === 'ul' ? 'underline' : 'highlight'); this.drawn.clear(); this.refreshAnnotations(); } catch (e) { } }, 320);
    this._onResize = debounce(() => { try { this.rendition && this.rendition.resize(); this._redraw(); } catch (e) { } }, 150);
    window.addEventListener('resize', this._onResize);
  }

  async open(buffer, pos) {
    if (!window.ePub) throw new Error('EPUB engine failed to load');
    pos = pos || {}; this.font = pos.font || 110; this.flow = pos.flow || 'paginated'; this.single = !!pos.single;
    this.book = ePub(buffer.slice ? buffer.slice(0) : buffer);
    await this.book.ready;
    this._mkRendition();
    await this.rendition.display(pos.cfi || undefined).catch(() => this.rendition.display());
    this.app.onZoom(this.font / 100, null);
    if (buffer.byteLength < 25e6) {            // reading-progress percentages (skipped for huge books)
      this.book.locations.generate(1200).then(() => { this._relocate(this.rendition.currentLocation()); }).catch(() => { });
    }
    return { pages: 0 };
  }
  _mkRendition() {
    if (this.rendition) { try { this.rendition.destroy(); } catch (e) { } }
    this.area.innerHTML = '';
    this.rendition = this.book.renderTo(this.area, { width: '100%', height: '100%', flow: this.flow === 'scroll' ? 'scrolled-doc' : 'paginated', spread: this.flow === 'scroll' || this.single ? 'none' : 'auto', minSpreadWidth: 900, allowScriptedContent: false });
    const r = this.rendition;
    ['light', 'dark', 'sepia'].forEach(t => r.themes.register(t, EpubReader.THEMES[t]));
    r.themes.select(this.app.theme); r.themes.fontSize(this.font + '%');
    r.hooks.content.register(contents => {
      const d = contents.document;
      d.addEventListener('wheel', safe(e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.045 : 0.0022))); } }, 'ewheel'), { passive: false });
      d.addEventListener('keydown', safe(e => this.app.onKey(e), 'ekey'));
      d.addEventListener('mouseup', safe(() => setTimeout(() => this._sel(contents), 15), 'emouseup'));
      d.addEventListener('click', safe(() => this.app.hideFloating(), 'eclick'));
      if (window.matchMedia('(pointer:coarse)').matches) d.addEventListener('selectionchange', debounce(() => this._sel(contents), 550));
      d.addEventListener('contextmenu', safe(e => { if (window.matchMedia('(pointer:coarse)').matches) return; e.preventDefault(); this.app.onEpubContext(e, contents); }, 'ectx'));
      this._cursorInto(d); window.Stylus && Stylus.attach(d, true);
    });
    r.on('relocated', safe(loc => this._relocate(loc), 'relocated'));
    this.drawn.clear(); this.refreshAnnotations();
  }
  _relocate(loc) {
    if (!loc || !loc.start) return;
    this.area.classList.remove('turn'); void this.area.offsetWidth; this.area.classList.add('turn');
    this.cfi = loc.start.cfi;
    let pct = 0; try { pct = this.book.locations.length() ? this.book.locations.percentageFromCfi(loc.start.cfi) : 0; } catch (e) { }
    this.pct = pct || 0;
    const d = loc.start.displayed;
    this.app.onPage(Math.round(this.pct * 100), 100, { epub: true, label: d && d.total ? 'Section page ' + d.page + '/' + d.total : '' });
    this.app.onPosChanged();
  }
  getPos() { return { cfi: this.cfi, pct: this.pct, font: this.font, flow: this.flow, single: this.single }; }
  lmode() { return this.flow === 'scroll' ? 'scroll' : this.single ? 'single' : 'book'; }
  setLayout(l) { if (l === this.lmode()) return; this.flow = l === 'scroll' ? 'scroll' : 'paginated'; this.single = l === 'single'; const cfi = this.cfi; this._mkRendition(); this.rendition.display(cfi || undefined); this.app.onPosChanged(); this.app.onLayout && this.app.onLayout(l); }

  next() { try { this.rendition.next(); } catch (e) { } }
  prev() { try { this.rendition.prev(); } catch (e) { } }
  gotoPct(p) { try { const L = this.book.locations; if (!L || !L.length()) return false; this.rendition.display(L.cfiFromPercentage(Math.min(1, Math.max(0, p / 100)))); return true; } catch (e) { return false; } }
  goto(target) { try { this.rendition.display(target); } catch (e) { } }
  scrollByPage(dir) { dir > 0 ? this.next() : this.prev(); }
  setZoom(z) { this.font = clamp(Math.round(z * 100), 60, 320); try { this.rendition.themes.fontSize(this.font + '%'); } catch (e) { } this.app.onZoom(this.font / 100, null); this.app.onPosChanged(); this._redraw(); }
  zoomBy(f) { this.setZoom((this.font / 100) * f); }
  fit() { this.setZoom(1.1); }
  setTheme(t) { try { this.rendition.themes.select(t); } catch (e) { } }
  setFlow(f) { this.flow = f; const cfi = this.cfi; this._mkRendition(); this.rendition.display(cfi || undefined); this.app.onPosChanged(); }
  async getOutline() {
    try { await this.book.loaded.navigation; const conv = it => it.map(i => ({ title: (i.label || '').trim(), dest: i.href, items: conv(i.subitems || []) })); return conv(this.book.navigation.toc); } catch (e) { return []; }
  }
  gotoDest(href) { this.goto(href); }
  retryFailed() { }

  /* ───────── selection / annotations ───────── */
  _frameOffset(contents) { try { const f = contents.document.defaultView.frameElement.getBoundingClientRect(); return { x: f.left, y: f.top }; } catch (e) { return { x: 0, y: 0 }; } }
  _selInfo(contents) {
    const s = contents.window.getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
    const range = s.getRangeAt(0), text = s.toString().replace(/s+/g, ' ').trim(); if (!text) return null;
    const cfi = contents.cfiFromRange(range), o = this._frameOffset(contents), b = range.getBoundingClientRect();
    return { epub: true, cfi, text, rect: { left: b.left + o.x, top: b.top + o.y, right: b.right + o.x, bottom: b.bottom + o.y, width: b.width, height: b.height }, clear: () => { try { s.removeAllRanges(); } catch (e) { } } };
  }
  _sel(contents) { try { const i = this._selInfo(contents); if (i) this.app.onSelection(i); } catch (e) { reportError(e, 'epub selection'); } }
  getSelectionInfo() { try { for (const c of (this.rendition.getContents() || [])) { const i = this._selInfo(c); if (i) return i; } } catch (e) { } return null; }
  markFresh() { this.area.classList.add('fresh'); clearTimeout(this._ft); this._ft = setTimeout(() => this.area.classList.remove('fresh'), 1800); }
  setCursor(c) { this._cur = c; try { (this.rendition.getContents() || []).forEach(x => this._cursorInto(x.document)); } catch (e) { } }
  _cursorInto(d) {
    try { let st = d.getElementById('br-cur'); if (!st) { st = d.createElement('style'); st.id = 'br-cur'; d.head.appendChild(st); }
      const hc = getComputedStyle(document.body).getPropertyValue('--hlc') || '#ffe066';
      st.textContent = (this._cur ? 'html,body,body *{cursor:' + this._cur + ' !important}' : '') + '::selection{background:' + (this._cur ? hc.trim() + '99' : 'Highlight') + '}'; } catch (e) { }
  }
  clearSelection() { try { (this.rendition.getContents() || []).forEach(c => c.window.getSelection().removeAllRanges()); } catch (e) { } }
  refreshAll() { this.refreshAnnotations(); }
  refreshAnnotations() {
    const r = this.rendition; if (!r) return;
    const A = this.app.ann.hl.filter(h => h.cfi);
    const want = new Map(A.map(h => [h.id, h]));
    for (const [id, h] of this.drawn) { if (!want.has(id) || want.get(id).c !== h.c || want.get(id).k !== h.k) { try { r.annotations.remove(h.cfi, h.k === 'ul' ? 'underline' : 'highlight'); } catch (e) { } this.drawn.delete(id); } }
    for (const h of A) {
      if (this.drawn.has(h.id)) continue;
      const cb = e => { try { const o = e && e.target && e.target.ownerDocument ? this._frameOffset({ document: e.target.ownerDocument }) : { x: 0, y: 0 }; this.app.onHit({ type: 'hl', item: h, rect: { left: (e.clientX || 0) + o.x, top: (e.clientY || 0) + o.y, right: (e.clientX || 0) + o.x, bottom: (e.clientY || 0) + o.y, width: 0, height: 0 } }, e); } catch (x) { } };
      try {
        if (h.k === 'ul') r.annotations.underline(h.cfi, { id: h.id }, cb, 'ul-' + h.id, { stroke: h.c, 'stroke-width': '2' });
        else r.annotations.highlight(h.cfi, { id: h.id }, cb, 'hl-' + h.id, { fill: h.c, 'fill-opacity': '0.4', 'mix-blend-mode': 'multiply' });
        this.drawn.set(h.id, { cfi: h.cfi, c: h.c, k: h.k });
      } catch (e) { /* section not rendered yet — epub.js re-applies when it is */ }
    }
  }

  /* ───────── search ───────── */
  async search(q, onProgress) {
    this.hits = []; this.hitIdx = -1; q = (q || '').trim(); this._tok = (this._tok || 0) + 1; const tok = this._tok;
    try { if (this._hitCfi) { this.rendition.annotations.remove(this._hitCfi, 'highlight'); this._hitCfi = null; } } catch (e) { }
    if (!q) { onProgress && onProgress(0, 0, true); return []; }
    const items = this.book.spine.spineItems || []; let i = 0;
    for (const item of items) {
      if (tok !== this._tok || this.destroyed) return this.hits;
      try { await item.load(this.book.load.bind(this.book)); (item.find(q) || []).forEach(x => this.hits.push({ cfi: x.cfi, excerpt: x.excerpt })); item.unload(); } catch (e) { }
      i++; if (i % 3 === 0 || i === items.length) { onProgress && onProgress(this.hits.length, i / items.length, i === items.length); await new Promise(r => setTimeout(r, 0)); }
      if (this.hits.length > 3000) break;
    }
    onProgress && onProgress(this.hits.length, 1, true); return this.hits;
  }
  goHit(dir) {
    if (!this.hits || !this.hits.length) return 0;
    this.hitIdx = this.hitIdx < 0 ? 0 : (this.hitIdx + dir + this.hits.length) % this.hits.length;
    const h = this.hits[this.hitIdx]; this.goto(h.cfi);
    try { if (this._hitCfi) this.rendition.annotations.remove(this._hitCfi, 'highlight'); this.rendition.annotations.highlight(h.cfi, {}, null, 'search-hit', { fill: '#ff9500', 'fill-opacity': '0.5' }); this._hitCfi = h.cfi; } catch (e) { }
    return this.hitIdx + 1;
  }
  refreshSearchLayers(clear) { if (clear) { try { if (this._hitCfi) this.rendition.annotations.remove(this._hitCfi, 'highlight'); this._hitCfi = null; } catch (e) { } } }
  clientRectOfHl() { return null; }
  hitTest() { return null; }
  destroy() {
    this.destroyed = true; window.removeEventListener('resize', this._onResize);
    try { this.rendition && this.rendition.destroy(); } catch (e) { } try { this.book && this.book.destroy(); } catch (e) { }
    this.host.innerHTML = '';
  }
  static async cover(buffer) {
    let book; try {
      book = ePub(buffer.slice ? buffer.slice(0) : buffer); await book.ready;
      const md = await book.loaded.metadata.catch(() => ({})); let cover = '';
      try {
        const url = await book.coverUrl();
        if (url) cover = await new Promise(res => { const im = new Image(); im.onload = () => { const s = 260 / im.width, c = document.createElement('canvas'); c.width = 260; c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .75)); }; im.onerror = () => res(''); im.src = url; });
      } catch (e) { }
      const out = { cover, pages: 0, title: (md.title || '').trim(), author: (md.creator || '').trim() }; try { book.destroy(); } catch (e) { } return out;
    } catch (e) { try { book && book.destroy(); } catch (_) { } throw e; }
  }
}
EpubReader.THEMES = {
  light: { body: { background: '#fbf9f4 !important', color: '#1f2328 !important', 'line-height': '1.65 !important', padding: '0 4% !important' }, 'a': { color: '#2a5fd0 !important' } },
  sepia: { body: { background: '#f3e7d0 !important', color: '#4a3b27 !important', 'line-height': '1.65 !important', padding: '0 4% !important' }, 'a': { color: '#8a4b12 !important' } },
  dark: { body: { background: '#171a21 !important', color: '#d5d9e0 !important', 'line-height': '1.65 !important', padding: '0 4% !important' }, 'a': { color: '#8ab4ff !important' } }
};
