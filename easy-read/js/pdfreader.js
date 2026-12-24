/* Book Reader — PDF engine (pdf.js) with smooth zoom, lazy rendering, text selection, highlights, ink, notes, search */
'use strict';
const K = 96 / 72;                 // CSS px per PDF point at 100 %
const ZMIN = 0.2, ZMAX = 6;

class PdfReader {
  constructor(host, app) {
    this.host = host; this.app = app;
    this.pdf = null; this.st = []; this.zoom = 1; this.cur = 1; this.total = 0;
    this.queue = []; this.active = 0; this.destroyed = false; this.textCache = {};
    this.hits = []; this.hitIdx = -1; this.sq = '';
    host.innerHTML = '<div class="pv-scroll"><div class="pv-pages"></div><div class="bk" hidden><div class="bk-cover"><div class="bk-spread"><div class="bk-slot L"></div><div class="bk-slot R"></div></div></div></div></div><button class="bk-arrow L" hidden title="Previous page (←)" aria-label="Previous page">‹</button><button class="bk-arrow R" hidden title="Next page (→)" aria-label="Next page">›</button>';
    this.scroll = $('.pv-scroll', host); this.pages = $('.pv-pages', host);
    this.layout = 'scroll'; this.single = false; this.auto = false; this.spread = 0; this.spreads = 1; this.flipping = false;
    this.bk = $('.bk', host); this.spreadEl = $('.bk-spread', host); this.slotL = $('.bk-slot.L', host); this.slotR = $('.bk-slot.R', host);
    this.scroll.style.setProperty('--z', 1); this.fresh = new Map();
    $('.bk-arrow.L', host).onclick = safe(() => this.bookTurn(-1), 'arrowL'); $('.bk-arrow.R', host).onclick = safe(() => this.bookTurn(1), 'arrowR');
    this._bind();
  }

  /* ───────────── open / close ───────────── */
  async open(buffer, pos) {
    if (!window.pdfjsLib) throw new Error('PDF engine failed to load');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const data = new Uint8Array(buffer.slice ? buffer.slice(0) : buffer);
    const task = pdfjsLib.getDocument({ data, isEvalSupported: false, disableFontFace: false, useSystemFonts: true });
    task.onPassword = (cb, reason) => {
      const pw = prompt(reason === 2 ? 'Wrong password. Try again:' : 'This PDF is password protected. Enter password:');
      if (pw == null) { try { task.destroy(); } catch (e) { } return; }
      cb(pw);
    };
    this.pdf = await task.promise;
    this.total = this.pdf.numPages;
    const first = await this.pdf.getPage(1); const v = first.getViewport({ scale: 1 });
    this.baseW = v.width; this.baseH = v.height;
    this._build();
    // layout + initial zoom
    const lay = (pos && pos.layout) || this.app.layout || 'book'; this.single = lay === 'single'; this.layout = lay === 'scroll' ? 'scroll' : 'book';
    if (this.layout === 'book' && !this.single && (this.scroll.clientWidth || innerWidth) < 720) { this.single = true; this.auto = true; }   // phones: one page at a time
    this.fitMode = pos && pos.fit !== undefined ? pos.fit : (pos && pos.zoom ? null : (this.layout === 'book' ? 'page' : 'width'));
    if (this.layout === 'book') this._setBookDom(true);
    const z = pos && pos.zoom ? pos.zoom : 1;
    this._applyZoom(this.fitMode === 'width' ? this._fitWidthZoom() : this.fitMode === 'page' ? this._fitPageZoom() : z);
    if (this.layout === 'book') { this._bookPlace(this._spreadOf((pos && pos.page) || 1)); }
    else requestAnimationFrame(() => { this.goto((pos && pos.page) || 1, (pos && pos.y) || 0, true); this.schedule(); this._detectPage(); });
    this._scanSizes();
    this.app.onLayout && this.app.onLayout(this.lmode());
    return { pages: this.total };
  }

  destroy() {
    this.destroyed = true; try { document.removeEventListener('selectionchange', this._selH); document.removeEventListener('selectionchange', this._liveH); } catch (e) { }
    try { this.ioNear && this.ioNear.disconnect(); this.ioFar && this.ioFar.disconnect(); } catch (e) { }
    try { this.st.forEach(s => s && s.task && s.task.cancel()); } catch (e) { }
    try { this.pdf && this.pdf.destroy(); } catch (e) { }
    this.pdf = null; this.st = []; this.host.innerHTML = '';
    clearTimeout(this._zT);
  }

  /* ───────────── layout ───────────── */
  _build() {
    this.pages.innerHTML = ''; this.st = [null];
    const frag = document.createDocumentFragment();
    for (let n = 1; n <= this.total; n++) {
      const el = document.createElement('div'); el.className = 'pg'; el.dataset.n = n;
      el.style.setProperty('--pw', this.baseW); el.style.setProperty('--ph', this.baseH);
      const lbl = document.createElement('div'); lbl.className = 'pgno'; lbl.textContent = n; el.appendChild(lbl);
      this.st[n] = { n, el, inner: null, w: this.baseW, h: this.baseH, rz: 0, near: false, busy: false, again: false, task: null, sized: false };
      frag.appendChild(el);
    }
    this.pages.appendChild(frag);
    const mk = m => new IntersectionObserver(es => es.forEach(e => this._io(e, m)), { root: this.scroll, rootMargin: m === 'near' ? '120% 0px 120% 0px' : '320% 0px 320% 0px' });
    this.ioNear = mk('near'); this.ioFar = mk('far');
    for (let n = 1; n <= this.total; n++) { this.ioNear.observe(this.st[n].el); this.ioFar.observe(this.st[n].el); }
  }
  _io(e, which) {
    if (this.layout === 'book') return;
    const st = this.st[+e.target.dataset.n]; if (!st) return;
    if (which === 'near') { st.near = e.isIntersecting; if (e.isIntersecting) this.schedule(); }
    else if (!e.isIntersecting) this._release(st);
  }
  _setSize(n, w, h) {
    const st = this.st[n]; if (!st) return;
    st.sized = true;
    if (Math.abs(st.w - w) < .5 && Math.abs(st.h - h) < .5) return;
    const oldH = st.h * this.zoom * K;
    st.w = w; st.h = h;
    st.el.style.setProperty('--pw', w); st.el.style.setProperty('--ph', h);
    if (st.inner) { const svg = $('.ink', st.inner); if (svg) svg.setAttribute('viewBox', '0 0 1000 ' + (1000 * h / w)); }
    if (this.layout === 'scroll' && n < this.cur) this.scroll.scrollTop += (h * this.zoom * K - oldH);   // keep reading position stable
  }
  async _scanSizes() {            // learn real page sizes in the background (mixed-size PDFs)
    const N = this.total;
    for (let i = 2; i <= N && !this.destroyed; i += 12) {
      await Promise.all(Array.from({ length: 12 }, (_, k) => i + k).filter(n => n <= N).map(async n => {
        try { const p = await this.pdf.getPage(n); const v = p.getViewport({ scale: 1 }); this._setSize(n, v.width, v.height); } catch (e) { }
      }));
      await new Promise(r => setTimeout(r, 16));
    }
  }
  _bkMx() { return this.scroll.clientWidth < 760 ? 52 : 184; }
  _bkMy() { return this.scroll.clientWidth < 760 ? 76 : 108; }
  _fitWidthZoom() {
    if (this.layout === 'book') { const w = this.scroll.clientWidth - this._bkMx(); return clamp(w / ((this.single ? 1 : 2) * this.baseW * K), ZMIN, 4); }
    const w = this.scroll.clientWidth - 40; return clamp(w / (this.baseW * K), ZMIN, 4);
  }
  _fitPageZoom() {
    if (this.layout === 'book') { const w = this.scroll.clientWidth - this._bkMx(), h = this.scroll.clientHeight - this._bkMy(); return clamp(Math.min(w / ((this.single ? 1 : 2) * this.baseW * K), h / (this.baseH * K)), ZMIN, 4); }
    const w = this.scroll.clientWidth - 40, h = this.scroll.clientHeight - 30; return clamp(Math.min(w / (this.baseW * K), h / (this.baseH * K)), ZMIN, 4);
  }

  /* ───────────── zoom ───────────── */
  fit(mode) {
    this.fitMode = mode;
    this.setZoom(mode === 'width' ? this._fitWidthZoom() : this._fitPageZoom(), null, null, true);
    this.fitMode = mode;
  }
  _applyZoom(z) { this.zoom = clamp(z, ZMIN, ZMAX); this.scroll.style.setProperty('--z', this.zoom); this.app.onZoom(this.zoom, this.fitMode); }
  setZoom(z, cx, cy, keepFit) {
    z = clamp(z, ZMIN, ZMAX); if (Math.abs(z - this.zoom) < 0.0005) return;
    if (!keepFit) this.fitMode = null;
    const sr = this.scroll.getBoundingClientRect();
    if (cx == null) { cx = sr.left + sr.width / 2; cy = sr.top + sr.height / 2; }
    // anchor: the page + fractional point under the cursor
    let anchor = null;
    const pn = this._pageAt(cx, cy) || this.cur, el = this.st[pn] && this.st[pn].el;
    if (el) { const r = el.getBoundingClientRect(); anchor = { el, fx: (cx - r.left) / Math.max(1, r.width), fy: (cy - r.top) / Math.max(1, r.height) }; }
    this._applyZoom(z);
    if (anchor) {
      const r2 = anchor.el.getBoundingClientRect();
      this.scroll.scrollTop += (r2.top + anchor.fy * r2.height) - cy;
      this.scroll.scrollLeft += (r2.left + anchor.fx * r2.width) - cx;
    }
    this.app.hideFloating();
    clearTimeout(this._zT); this._zT = setTimeout(() => this._rerenderSharp(), 140);   // crisp re-render after the gesture settles
    this._posChanged();
  }
  zoomBy(f, cx, cy) { this.setZoom(this.zoom * f, cx, cy); }
  _rerenderSharp() { this.st.forEach(s => { if (s && s.inner && s.rz !== this.zoom) s.stale = true; }); this.schedule(); }

  /* ───────────── render queue ───────────── */
  schedule() {
    if (this._sq) return; this._sq = true;
    requestAnimationFrame(() => { this._sq = false; this._pump(); });
  }
  _pump() {
    if (this.destroyed) return;
    const need = [];
    for (let n = 1; n <= this.total; n++) {
      const s = this.st[n]; if (!s.near) continue;
      if (s.rz !== this.zoom && !s.busy) need.push(s);
    }
    need.sort((a, b) => Math.abs(a.n - this.cur) - Math.abs(b.n - this.cur));
    this.queue = need;
    while (this.active < 2 && this.queue.length) {
      const s = this.queue.shift(); this.active++;
      this._render(s.n).catch(e => reportError(e, 'render')).finally(() => { this.active--; this.schedule(); });
    }
  }
  _ensureInner(st) {
    if (st.inner) return st.inner;
    const inner = document.createElement('div'); inner.className = 'inner';
    inner.style.setProperty('--rz', this.zoom);
    inner.innerHTML = '<div class="hl"></div><div class="sr"></div><svg class="ink" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none"></svg><div class="nt"></div>';
    $('.ink', inner).setAttribute('viewBox', '0 0 1000 ' + (1000 * st.h / st.w));
    st.el.appendChild(inner); st.inner = inner;
    return inner;
  }
  async _render(n) {
    const st = this.st[n]; if (!st || st.busy || this.destroyed) return;
    st.busy = true; const z = this.zoom;
    try {
      const page = await this.pdf.getPage(n); if (this.destroyed) return;
      const v1 = page.getViewport({ scale: 1 }); this._setSize(n, v1.width, v1.height);
      const vp = page.getViewport({ scale: z * K });
      let dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const px = vp.width * vp.height * dpr * dpr, MAX = 26e6; if (px > MAX) dpr *= Math.sqrt(MAX / px);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width * dpr)); canvas.height = Math.max(1, Math.floor(vp.height * dpr));
      canvas.style.width = vp.width + 'px'; canvas.style.height = vp.height + 'px';
      const ctx = canvas.getContext('2d', { alpha: false });
      st.task = page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null, background: '#ffffff' });
      await st.task.promise; st.task = null;
      if (this.destroyed || !st.near && Math.abs(n - this.cur) > 6) { return; }
      // text layer
      const tl = document.createElement('div'); tl.className = 'textLayer';
      tl.style.setProperty('--scale-factor', vp.scale);          // pdf.js 3.11 positions text with this variable
      tl.style.width = vp.width + 'px'; tl.style.height = vp.height + 'px';
      try {
        const tc = await page.getTextContent({ normalizeWhitespace: true });
        const rt = pdfjsLib.renderTextLayer({ textContentSource: tc, container: tl, viewport: vp, textDivs: [] });
        await rt.promise;
      } catch (e) { /* page without text is fine */ }
      tl.style.width = vp.width + 'px'; tl.style.height = vp.height + 'px';   // plain px (older engines)
      const eoc = document.createElement('div'); eoc.className = 'endOfContent'; tl.appendChild(eoc);
      tl.addEventListener('mousedown', () => eoc.classList.add('active'));
      tl.addEventListener('mouseup', () => eoc.classList.remove('active'));
      tl.addEventListener('mouseleave', () => eoc.classList.remove('active'));
      if (this.destroyed) return;
      const inner = this._ensureInner(st);
      // size the inner box for this render scale, then swap layers in (no flicker)
      inner.style.setProperty('--rz', z);
      const oldC = $('canvas', inner), oldT = $('.textLayer', inner);
      inner.insertBefore(canvas, inner.firstChild); if (oldC) oldC.remove();
      inner.insertBefore(tl, $('.ink', inner)); if (oldT) oldT.remove();
      st.rz = z; st.stale = false; st.failed = false; st.el.classList.remove('failed');
      this._renderOverlays(n);
      if (this.hits.length) this._renderSearch(n);
    } catch (e) {
      st.task = null;
      const m = (e && (e.message || e.name)) || '';
      if (!/cancel/i.test(m) && !this.destroyed) { st.failed = true; st.el.classList.add('failed'); st.rz = z; reportError(e, 'page ' + n); }
    } finally {
      st.busy = false;
      if (st.again || (st.rz !== this.zoom && st.near)) { st.again = false; this.schedule(); }
    }
  }
  _release(st) {
    if (!st || !st.inner) return;
    try { if (st.task) st.task.cancel(); } catch (e) { }
    st.inner.remove(); st.inner = null; st.rz = 0;
  }
  retryFailed() { this.st.forEach(s => { if (s && s.failed) { s.rz = 0; s.failed = false; } }); this.schedule(); }

  /* ───────────── navigation ───────────── */
  goto(n, yFrac, instant) {
    if (this.layout === 'book') return this._bookGoto(n, instant);
    n = clamp(Math.round(n), 1, this.total || 1); const st = this.st[n]; if (!st) return;
    const sr = this.scroll.getBoundingClientRect(), r = st.el.getBoundingClientRect();
    this.scroll.scrollTo({ top: this.scroll.scrollTop + (r.top - sr.top) - 8 + (yFrac || 0) * r.height - (yFrac ? sr.height * 0.25 : 0), behavior: instant ? 'auto' : 'smooth' });
    if (instant) { this.cur = n; this.app.onPage(n, this.total); }
    this.schedule();
  }
  scrollByPage(dir) { if (this.layout === 'book') return this.bookTurn(dir); this.scroll.scrollBy({ top: dir * this.scroll.clientHeight * 0.9, behavior: 'smooth' }); }
  _detectPage() {
    if (this.layout === 'book') return;
    if (this.destroyed || !this.total || !this.st.length) return;
    const sr = this.scroll.getBoundingClientRect(), mid = sr.top + sr.height * 0.4;
    let best = this.cur, found = false;
    const lo = Math.max(1, this.cur - 40), hi = Math.min(this.total, this.cur + 40);
    for (let n = lo; n <= hi; n++) {
      if (!this.st[n]) continue; const r = this.st[n].el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) { best = n; found = true; break; }
    }
    if (!found) { // fall back to a wider scan (fast scrollbar drags)
      for (let n = 1; n <= this.total; n++) { if (!this.st[n]) continue; const r = this.st[n].el.getBoundingClientRect(); if (r.bottom > mid) { best = n; break; } }
    }
    if (best !== this.cur) { this.cur = best; this.app.onPage(best, this.total); }
  }
  getPos() {
    const st = this.st[this.cur]; if (!st || this.destroyed) return { page: 1 };
    if (this.layout === 'book') return { page: this.cur, y: 0, zoom: this.zoom, fit: this.fitMode, layout: this.auto ? 'book' : this.lmode() };
    const sr = this.scroll.getBoundingClientRect(), r = st.el.getBoundingClientRect();
    return { page: this.cur, y: clamp((sr.top - r.top) / Math.max(1, r.height), 0, 1), zoom: this.zoom, fit: this.fitMode, layout: 'scroll' };
  }
  _posChanged() { this.app.onPosChanged(); }

  /* ───────────── BOOK LAYOUT: two-page spread + page-turn ───────────── */
  lmode() { return this.layout === 'scroll' ? 'scroll' : this.single ? 'single' : 'book'; }
  _autoLayout() {
    if (this.layout !== 'book' || this.destroyed) return false; const narrow = (this.scroll.clientWidth || innerWidth) < 720;
    if (!this.single && narrow) { this.single = true; this.auto = true; } else if (this.single && this.auto && !narrow) { this.single = false; this.auto = false; } else return false;
    const page = this.cur; this._setBookDom(true); this.fitMode = 'page'; this._applyZoom(this._fitPageZoom()); this._bookPlace(this._spreadOf(page));
    this.app.onLayout && this.app.onLayout(this.lmode()); return true;
  }
  setLayout(l) {
    if (l === 'single' && this.auto) { this.auto = false; return; }
    if (l !== 'single') this.auto = false;
    if (l === this.lmode() || this.destroyed) return;
    const page = this.cur;
    this.app.hideFloating();
    if (l === 'book' || l === 'single') {
      this.single = l === 'single'; this.layout = 'book'; this.fitMode = 'page'; this._setBookDom(true);
      this._applyZoom(this._fitPageZoom()); this._bookPlace(this._spreadOf(page));
    } else {
      this.single = false; this.layout = 'scroll'; this._setBookDom(false); this.fitMode = 'width';
      this.st.forEach(s => { if (s) { s.near = false; this.pages.appendChild(s.el); } });
      this._applyZoom(this._fitWidthZoom());
      try { this.ioNear.disconnect(); for (let n = 1; n <= this.total; n++) this.ioNear.observe(this.st[n].el); } catch (e) { }
      requestAnimationFrame(() => { this.goto(page, 0, true); this.schedule(); this._detectPage(); });
    }
    this.app.onLayout && this.app.onLayout(this.lmode()); this._posChanged();
  }
  _setBookDom(on) {
    this.spreads = this.single ? this.total : Math.floor(this.total / 2) + 1;
    this.bk.classList.toggle('single', !!this.single);
    this.host.classList.toggle('booklayout', on);
    this.bk.hidden = !on; this.pages.style.display = on ? 'none' : '';
    $$('.bk-arrow', this.host).forEach(b => b.hidden = !on);
  }
  _spreadOf(n) { n = clamp(Math.round(n) || 1, 1, this.total); if (this.single) return n - 1; return n <= 1 ? 0 : Math.floor(n / 2); }
  _spreadPages(i) { const N = this.total; if (this.single) return { L: null, R: i + 1 <= N ? i + 1 : null }; return i === 0 ? { L: null, R: 1 } : { L: 2 * i <= N ? 2 * i : null, R: 2 * i + 1 <= N ? 2 * i + 1 : null }; }
  _slotSet(which, n) {
    const slot = which === 'L' ? this.slotL : this.slotR;
    Array.from(slot.children).forEach(c => { if (c.classList.contains('pg')) { c.style.display = 'none'; this.pages.appendChild(c); } else c.remove(); });
    slot.classList.toggle('blank', !n);
    slot.style.setProperty('--pw', this.baseW); slot.style.setProperty('--ph', this.baseH);
    if (n) { const st = this.st[n]; slot.style.setProperty('--pw', st.w); slot.style.setProperty('--ph', st.h); st.el.style.display = ''; slot.appendChild(st.el); }
    else { const b = document.createElement('div'); b.className = which === 'L' && this.spread === 0 && !this.flipping ? 'bk-inside' : 'bk-blank'; slot.appendChild(b); }
  }
  _bookFlags(i) {
    const keep = new Set();
    for (let k = i - 1; k <= i + 1; k++) if (k >= 0 && k < this.spreads) { const p = this._spreadPages(k); [p.L, p.R].forEach(n => n && keep.add(n)); }
    for (let n = 1; n <= this.total; n++) {
      const st = this.st[n]; const want = keep.has(n);
      st.near = want;
      if (!want && st.inner && Math.abs(this._spreadOf(n) - i) > 2) this._release(st);
    }
    this.schedule();
  }
  _bookPlace(i) {
    i = clamp(i, 0, this.spreads - 1); this.spread = i;
    const p = this._spreadPages(i); this._slotSet('L', p.L); this._slotSet('R', p.R);
    this.slotL.classList.toggle('cover-edge', i === 0); this.slotR.classList.toggle('last-edge', !this._spreadPages(i + 1 < this.spreads ? i + 1 : i).R && i + 1 >= this.spreads);
    this.cur = p.L || p.R; this.app.onPage(this.cur, this.total); this._bookFlags(i);
    this.bk.dataset.progress = (i / Math.max(1, this.spreads - 1)).toFixed(3);
    this.bk.style.setProperty('--edgeL', Math.round(2 + 9 * (i / Math.max(1, this.spreads - 1))) + 'px');
    this.bk.style.setProperty('--edgeR', Math.round(2 + 9 * (1 - i / Math.max(1, this.spreads - 1))) + 'px');
    this._posChanged();
  }
  _bookGoto(n, instant) {
    const ni = this._spreadOf(n); if (ni === this.spread) { this.cur = this._spreadPages(ni).L || this._spreadPages(ni).R; return; }
    if (instant || Math.abs(ni - this.spread) > 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { this._bookPlace(ni); this.spreadEl.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 260 }); }
    else this._flipTo(ni, ni > this.spread ? 1 : -1);
  }
  bookTurn(dir) {
    if (this.flipping) { this._pending = dir; return; }
    const ni = this.spread + dir;
    if (ni < 0 || ni >= this.spreads) { this.spreadEl.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 10}px)` }, { transform: 'translateX(0)' }], { duration: 220 }); return; }
    this._flipTo(ni, dir);
  }
  async _ensureRendered(list) {
    const t0 = performance.now();
    for (const n of list) {
      const st = this.st[n]; if (!st) continue; st.near = true;
      while ((!st.inner || st.rz !== this.zoom || st.busy) && performance.now() - t0 < 900) { if (!st.busy) this._render(n).catch(() => { }); await new Promise(r => setTimeout(r, 30)); }
    }
  }
  _snap(n) {
    const st = n && this.st[n]; const el = document.createElement('div'); el.className = 'snapface';
    if (!st) return el;
    const src = st.inner && $('canvas', st.inner);
    if (src) {
      const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
      x.globalCompositeOperation = 'multiply';
      for (const h of this.app.ann.hl) {
        if (h.p !== n) continue; x.fillStyle = h.c; x.globalAlpha = .6;
        for (const r of h.r) { if (h.k === 'ul') { x.globalAlpha = 1; x.fillRect(r[0] * c.width, (r[1] + r[3]) * c.height - 1, r[2] * c.width, 3); } else x.fillRect(r[0] * c.width, r[1] * c.height, r[2] * c.width, r[3] * c.height); }
      }
      c.className = 'snapcv'; el.appendChild(c);
    }
    return el;
  }
  async _flipTo(ni, dir) {
    if (this.flipping) return; this.flipping = true; this.app.hideFloating();
    if (this.single) {                                            // page by page: slide + fade
      try {
        await this._ensureRendered(this._spreadPages(ni).R ? [this._spreadPages(ni).R] : []);
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) await this.spreadEl.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 46}px)`, opacity: 0 }], { duration: 150, easing: 'ease-in' }).finished.catch(() => { });
        this._bookPlace(ni);
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.spreadEl.animate([{ transform: `translateX(${dir * 46}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 230, easing: 'cubic-bezier(.2,.7,.2,1)' });
      } catch (e) { reportError(e, 'slide'); }
      this.flipping = false; if (this._pending) { const d = this._pending; this._pending = 0; setTimeout(() => this.bookTurn(d), 30); } return;
    }
    const i = this.spread, cur = this._spreadPages(i), nxt = this._spreadPages(ni);
    try {
      await this._ensureRendered([cur.L, cur.R, nxt.L, nxt.R].filter(Boolean));
      const slotW = this.slotL.offsetWidth, slotH = this.slotL.offsetHeight;
      const flip = document.createElement('div'); flip.className = 'flip ' + (dir > 0 ? 'fwd' : 'back');
      flip.style.cssText = `width:${slotW}px;height:${slotH}px;left:${dir > 0 ? slotW : 0}px;transform-origin:${dir > 0 ? 'left' : 'right'} center`;
      const mkFace = (n, cls, blankCls) => { const f = document.createElement('div'); f.className = 'face ' + cls; const sn = this._snap(n); if (!n) sn.classList.add(blankCls); f.appendChild(sn); const sh = document.createElement('div'); sh.className = 'shade'; f.appendChild(sh); return f; };
      const frontN = dir > 0 ? cur.R : cur.L, backN = dir > 0 ? nxt.L : nxt.R;
      const front = mkFace(frontN, 'front', 'blank'), back = mkFace(backN, 'back', 'blank');
      flip.appendChild(front); flip.appendChild(back);
      const cast = document.createElement('div'); cast.className = 'cast ' + (dir > 0 ? 'fwd' : 'back'); cast.style.cssText = `width:${slotW}px;height:${slotH}px;left:${dir > 0 ? slotW : 0}px`;
      // underlay: the page that will be revealed under the turning leaf
      if (dir > 0) this._slotSet('R', nxt.R); else this._slotSet('L', nxt.L);
      this.spreadEl.appendChild(cast); this.spreadEl.appendChild(flip);
      const dur = 760, ease = 'cubic-bezier(.45,.05,.2,1)', rot = dir > 0 ? -180 : 180;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { cast.remove(); flip.remove(); }
      else {
        const a = flip.animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${rot}deg)` }], { duration: dur, easing: ease, fill: 'forwards' });
        front.lastChild.animate([{ opacity: 0 }, { opacity: .5, offset: .5 }, { opacity: .5 }], { duration: dur, easing: ease, fill: 'forwards' });
        back.lastChild.animate([{ opacity: .55 }, { opacity: .55, offset: .5 }, { opacity: 0 }], { duration: dur, easing: ease, fill: 'forwards' });
        cast.animate([{ opacity: 0, transform: 'scaleX(.15)' }, { opacity: .55, transform: 'scaleX(.9)', offset: .5 }, { opacity: 0, transform: 'scaleX(1)' }], { duration: dur, easing: ease, fill: 'forwards' });
        await a.finished.catch(() => { });
        cast.remove(); flip.remove();
      }
    } catch (e) { reportError(e, 'flip'); }
    this._bookPlace(ni);
    this.flipping = false;
    if (this._pending) { const d = this._pending; this._pending = 0; setTimeout(() => this.bookTurn(d), 30); }
  }
  markFresh(items) {
    if (this._liveShown) { this._liveShown = false; return; }          // the live brush stroke already painted it
    (items || []).forEach(h => this.fresh.set(h.id, true));
    setTimeout(() => { (items || []).forEach(h => this.fresh.delete(h.id)); }, 2200);
  }

  /* ───────────── input: wheel / pinch / selection / tools ───────────── */
  _bind() {
    const sc = this.scroll;
    let accF = 1, accX = 0, accY = 0, wq = false;
    const applyWheel = () => { wq = false; const f = accF; accF = 1; this.setZoom(this.zoom * f, accX, accY); };
    let bw = 0, bwT = 0;
    sc.addEventListener('wheel', safe(e => {
      if (!(e.ctrlKey || e.metaKey) && this.layout === 'book') {
        const fits = sc.scrollHeight <= sc.clientHeight + 4 && sc.scrollWidth <= sc.clientWidth + 4;
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (fits ? e.deltaY : 0);
        if (d) { e.preventDefault(); bw += d; clearTimeout(bwT); bwT = setTimeout(() => { bw = 0; }, 220); if (Math.abs(bw) > 70 && !this.flipping) { this.bookTurn(bw > 0 ? 1 : -1); bw = 0; } }
        return;
      }
      if (e.ctrlKey || e.metaKey) {            // trackpad pinch (ctrl+wheel) and mouse Ctrl+wheel
        e.preventDefault();
        const k = e.deltaMode === 1 ? 0.045 : e.deltaMode === 2 ? 0.5 : 0.0022;
        accF *= Math.exp(-e.deltaY * k); accX = e.clientX; accY = e.clientY;
        if (!wq) { wq = true; requestAnimationFrame(applyWheel); }
      }
    }, 'wheel'), { passive: false });

    // touch-screen pinch
    const pts = new Map(); let pd = 0, pz = 1;
    sc.addEventListener('pointerdown', safe(e => {
      if (this._panStart(e)) return;
      if (e.pointerType === 'touch') { pts.set(e.pointerId, e); if (pts.size === 2) { const a = [...pts.values()]; pd = Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY); pz = this.zoom; } }
      if (e.pointerType === 'touch' && pts.size === 1 && this._fingerPans() && !(window.Stylus && Stylus.penDown)) this._fp = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop, id: e.pointerId, moved: false }; else if (e.pointerType === 'touch') this._fp = null;
      this._toolDown(e);
    }, 'ptrdown'));
    sc.addEventListener('pointermove', safe(e => {
      if (this._pan) { this._panMove(e); return; }
      if (e.pointerType === 'touch' && pts.has(e.pointerId)) {
        pts.set(e.pointerId, e);
        if (pts.size === 2 && pd) { const a = [...pts.values()]; const d = Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY); this.setZoom(pz * d / pd, (a[0].clientX + a[1].clientX) / 2, (a[0].clientY + a[1].clientY) / 2); }
      }
      if (this._fp && e.pointerId === this._fp.id && pts.size < 2) { const f = this._fp, dx = e.clientX - f.x, dy = e.clientY - f.y; if (f.moved || Math.hypot(dx, dy) > 4) { f.moved = true; sc.scrollLeft = f.l - dx; sc.scrollTop = f.t - dy; } }
      this._toolMove(e);
    }, 'ptrmove'));
    const up = safe(e => { if (this._pan) { this._panEnd(e); return; } pts.delete(e.pointerId); if (pts.size < 2) pd = 0; if (this._fp && e.pointerId === this._fp.id) { const f = this._fp; this._fp = null; const dx = e.clientX - f.x, dy = e.clientY - f.y; if (f.moved && this.layout === 'book' && sc.scrollWidth <= sc.clientWidth + 4 && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.5) this.bookTurn(dx < 0 ? 1 : -1); } this._toolUp(e); }, 'ptrup');
    sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);

    this._liveH = raf(() => this._liveSel()); document.addEventListener('selectionchange', this._liveH);
    sc.addEventListener('scroll', raf(() => { if (this.destroyed) return; this._detectPage(); this._posChanged(); this.schedule(); this.app.hideFloating(true); }), { passive: true });
    window.addEventListener('resize', debounce(() => { if (this.destroyed) return; if (this._autoLayout()) return; if (this.fitMode) this.fit(this.fitMode); }, 120));

    // selection → popup / auto highlight
    sc.addEventListener('mouseup', safe(e => { setTimeout(() => this._afterPointer(e), 10); }, 'mouseup'));
    sc.addEventListener('keyup', safe(e => { if (e.shiftKey) setTimeout(() => this._afterPointer(e), 10); }, 'keyup'));
    sc.addEventListener('dblclick', safe(e => setTimeout(() => this._afterPointer(e), 10), 'dbl'));
    if (window.matchMedia('(pointer:coarse)').matches) {                                       // touch: long-press selection has no mouseup, so react when the selection settles
      this._selH = debounce(() => { if (this.destroyed || this._pan || this._drawing) return; const s = getSelection(); if (!s || s.isCollapsed || !s.anchorNode || !this.scroll.contains(s.anchorNode)) return; this._afterPointer(null); }, 500);
      document.addEventListener('selectionchange', this._selH);
    }
  }
  /* grab-and-drag the page area (Hand tool, middle button, or dragging on empty page background) */
  _fingerPans() { return this.app.tool === 'pen' && window.Stylus && !Stylus.fingerDraws(); }
  _panStart(e) {
    if (e.pointerType === 'touch' || (e.button !== 0 && e.button !== 1)) return false;
    const t = this.app.tool, hand = t === 'hand' || e.button === 1;
    if (!hand && !(t === 'select' && e.target.closest && !e.target.closest('.textLayer span,.hr,.sn,.hn,button,a,.bk-arrow'))) return false;
    if (!hand && e.target === this.scroll && false) return false;
    const sc = this.scroll; this._pan = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop, id: e.pointerId, moved: false };
    try { sc.setPointerCapture(e.pointerId); } catch (x) { }
    e.preventDefault(); this.app.hideFloating(true); return true;
  }
  _panMove(e) {
    const p = this._pan; if (!p || e.pointerId !== p.id) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < 3) return; if (!p.moved) { p.moved = true; this.scroll.classList.add('panning'); getSelection().removeAllRanges(); }
    this.scroll.scrollLeft = p.l - dx; this.scroll.scrollTop = p.t - dy;
  }
  _panEnd(e) {
    const p = this._pan; if (!p) return; this._pan = null; const sc = this.scroll; sc.classList.remove('panning'); try { sc.releasePointerCapture(p.id); } catch (x) { }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (p.moved && this.layout === 'book' && sc.scrollWidth <= sc.clientWidth + 4 && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.5) this.bookTurn(dx < 0 ? 1 : -1);   // swipe turns the page
    else if (!p.moved) setTimeout(() => this._afterPointer({ type: 'mouseup', button: 0, clientX: e.clientX, clientY: e.clientY }), 0);
  }
  _afterPointer(e) {
    if (this.destroyed || this._drawing) return;
    const info = this.getSelectionInfo();
    if (info) { this.app.onSelection(info); return; }
    // plain click: hit-test existing annotations
    if (e && e.type === 'mouseup' && e.button === 0 && !this._moved) {
      const hit = this.hitTest(e.clientX, e.clientY);
      if (hit) this.app.onHit(hit, e); else this.app.hideFloating();
    }
  }

  /* ───────────── selection geometry ───────────── */
  _pageAt(x, y) {
    if (this.destroyed || !this.st.length) return 0;
    const lo = Math.max(1, this.cur - 6), hi = Math.min(this.total, this.cur + 6);
    for (let n = lo; n <= hi; n++) { if (!this.st[n]) continue; const r = this.st[n].el.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return n; }
    return 0;
  }
  getSelectionInfo() {
    const sel = window.getSelection(); if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!this.scroll.contains(range.commonAncestorContainer)) return null;
    const text = sel.toString().replace(/\s+/g, ' ').trim(); if (!text) return null;
    const rects = Array.from(range.getClientRects()).filter(r => r.width > 1 && r.height > 2);
    const per = new Map();
    for (const r of rects) {
      const n = this._pageAt(r.left + r.width / 2, r.top + r.height / 2); if (!n) continue;
      const pr = this.st[n].el.getBoundingClientRect(); if (pr.width < 2) continue;
      let x = (r.left - pr.left) / pr.width, y = (r.top - pr.top) / pr.height, w = r.width / pr.width, h = r.height / pr.height;
      if (h > 0.2 || w > 1.02) continue;                    // ignore container-sized artefacts
      x = clamp(x, 0, 1); y = clamp(y, 0, 1); w = Math.min(w, 1 - x); h = Math.min(h, 1 - y);
      if (!per.has(n)) per.set(n, []); per.get(n).push([x, y, w, h]);
    }
    if (!per.size) return null;
    const items = [];
    per.forEach((list, p) => items.push({ p, r: this._mergeLines(list) }));
    items.sort((a, b) => a.p - b.p);
    const u = range.getBoundingClientRect();
    return { items, text, rect: { left: u.left, top: u.top, right: u.right, bottom: u.bottom, width: u.width, height: u.height } };
  }
  _mergeLines(list) {
    list.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
    const out = [];
    for (const r of list) {
      const last = out[out.length - 1];
      if (last && Math.abs((last[1] + last[3] / 2) - (r[1] + r[3] / 2)) < Math.max(last[3], r[3]) * 0.5 && r[0] <= last[0] + last[2] + 0.02) {
        const x2 = Math.max(last[0] + last[2], r[0] + r[2]), y1 = Math.min(last[1], r[1]), y2 = Math.max(last[1] + last[3], r[1] + r[3]);
        last[0] = Math.min(last[0], r[0]); last[2] = x2 - last[0]; last[1] = y1; last[3] = y2 - y1;
      } else out.push(r.slice());
    }
    return out;
  }
  hitTest(cx, cy) {
    const n = this._pageAt(cx, cy); if (!n) return null;
    const pr = this.st[n].el.getBoundingClientRect(), x = (cx - pr.left) / pr.width, y = (cy - pr.top) / pr.height, A = this.app.ann;
    for (const nt of A.notes) if (nt.p === n && Math.abs(nt.x - x) < 14 / pr.width && Math.abs(nt.y - y) < 14 / pr.height) return { type: 'note', item: nt, p: n };
    for (let i = A.hl.length - 1; i >= 0; i--) {
      const h = A.hl[i]; if (h.p !== n) continue;
      for (const r of h.r) { const pad = h.k === 'ul' ? 0.004 : 0; if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] - pad && y <= r[1] + r[3] + pad) return { type: 'hl', item: h, p: n, rect: this._clientRect(n, r) }; }
    }
    return null;
  }
  _clientRect(n, r) {
    const pr = this.st[n].el.getBoundingClientRect();
    return { left: pr.left + r[0] * pr.width, top: pr.top + r[1] * pr.height, right: pr.left + (r[0] + r[2]) * pr.width, bottom: pr.top + (r[1] + r[3]) * pr.height, width: r[2] * pr.width, height: r[3] * pr.height };
  }
  clientRectOfHl(h) { return h.r && h.r[0] && this.st[h.p] ? this._clientRect(h.p, h.r[0]) : null; }
  /* live highlighter: paints the marker under the pointer while you drag across text */
  _liveClear() { this.scroll.querySelectorAll('.hr.live').forEach(e => e.remove()); }
  _liveSel() {
    if (this.destroyed || this._pan) return; const t = this.app.tool;
    if (t !== 'hl' && t !== 'ul') { if (this._liveShown) { this._liveClear(); this._liveShown = false; } return; }
    const info = this.getSelectionInfo(); this._liveClear();
    if (!info) { this._liveShown = false; return; }
    this._liveShown = true;
    for (const it of info.items) {
      const st = this.st[it.p]; if (!st || !st.inner) continue; const hl = $('.hl', st.inner); if (!hl) continue;
      for (const r of it.r) {
        const d = document.createElement('div');
        if (t === 'ul') { d.className = 'hr ul live'; d.style.cssText = `left:${r[0] * 100}%;top:${(r[1] + r[3]) * 100}%;width:${r[2] * 100}%;--c:${this.app.color}`; }
        else { d.className = 'hr hl live'; d.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%;--c:${this.app.color}`; }
        hl.appendChild(d);
      }
    }
  }
  clearSelection() { try { window.getSelection().removeAllRanges(); } catch (e) { } }

  /* ───────────── annotation overlays ───────────── */
  refreshAll() { for (let n = 1; n <= this.total; n++) if (this.st[n].inner) this._renderOverlays(n); }
  refresh(n) { if (this.st[n] && this.st[n].inner) this._renderOverlays(n); }
  _renderOverlays(n) {
    const st = this.st[n]; if (!st || !st.inner) return; this._sweepAt = 0;
    const A = this.app.ann, hl = $('.hl', st.inner), ink = $('.ink', st.inner), nt = $('.nt', st.inner);
    hl.innerHTML = '';
    for (const h of A.hl) {
      if (h.p !== n) continue;
      for (const r of h.r) {
        const d = document.createElement('div');
        if (h.k === 'ul') { d.className = 'hr ul'; d.style.cssText = `left:${r[0] * 100}%;top:${(r[1] + r[3]) * 100}%;width:${r[2] * 100}%;--c:${h.c}`; }
        else { d.className = 'hr hl'; d.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%;--c:${h.c}`; }
        if (this.fresh.has(h.id)) {                     // marker "glide": each line sweeps left→right, one after another
          const ms = clamp(r[2] * st.w * K * this.zoom * 1.1, 160, 700); d.classList.add('sweep');
          d.style.setProperty('--d', ms + 'ms'); d.style.setProperty('--dl', (this._sweepAt || 0) + 'ms'); this._sweepAt = (this._sweepAt || 0) + ms * 0.85;
        }
        hl.appendChild(d);
      }
      if (h.n) { const r = h.r[h.r.length - 1], b = document.createElement('div'); b.className = 'hn'; b.style.cssText = `left:${(r[0] + r[2]) * 100}%;top:${r[1] * 100}%`; b.textContent = '💬'; hl.appendChild(b); }
    }
    // ink
    const H = 1000 * st.h / st.w;
    ink.innerHTML = '';
    for (const s of A.ink) {
      if (s.p !== n) continue;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', this._path(s.pts, H)); p.setAttribute('stroke', s.c); p.setAttribute('stroke-width', s.w);
      p.setAttribute('fill', 'none'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      if (s.hl) p.setAttribute('stroke-opacity', '.45'); else if (s.ty === 'pencil') { p.setAttribute('stroke-opacity', '.82'); p.setAttribute('filter', 'url(#erPencil)'); }
      p.dataset.id = s.id; ink.appendChild(p);
    }
    // sticky notes
    nt.innerHTML = '';
    for (const x of A.notes) {
      if (x.p !== n) continue;
      const d = document.createElement('div'); d.className = 'sn'; d.style.cssText = `left:${x.x * 100}%;top:${x.y * 100}%;--c:${x.c || '#ffd43b'}`; d.title = x.t || 'Note'; d.textContent = '📝';
      nt.appendChild(d);
    }
  }
  _path(pts, H) {
    if (!pts.length) return '';
    const P = pts.map(p => [p[0] * 1000, p[1] * H]);
    if (P.length === 1) return `M${P[0][0]},${P[0][1]} l0.01,0.01`;
    let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; d += ` Q${P[i][0].toFixed(1)},${P[i][1].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`; }
    const l = P[P.length - 1]; return d + ` L${l[0].toFixed(1)},${l[1].toFixed(1)}`;
  }

  /* ───────────── pen / eraser / note tools ───────────── */
  _toolDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this._moved = false; this._down = { x: e.clientX, y: e.clientY };
    let tool = this.app.tool;
    if (e.pointerType === 'touch' && (tool === 'pen' || tool === 'erase') && window.Stylus && (!Stylus.fingerDraws() || Stylus.penDown)) return;      // palm rejection: once a stylus is used, fingers never draw
    if (e.pointerType === 'pen' && (e.buttons & 32 || e.button === 5)) tool = 'erase';              // S Pen / Apple Pencil eraser end
    const pg = e.target.closest && e.target.closest('.pg'); if (!pg) return;
    const n = +pg.dataset.n, st = this.st[n];
    if (tool === 'pen') {
      e.preventDefault(); this._drawing = { n, pts: [], id: uid() };
      try { pg.setPointerCapture(e.pointerId); } catch (_) { }
      const r = pg.getBoundingClientRect(); this._addPt(e, r);
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const ps = this.app.penStyle(); this._drawing.ps = ps; p.setAttribute('stroke', this.app.color); p.setAttribute('stroke-width', ps.w); p.setAttribute('fill', 'none');
      p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); if (ps.o < 1) p.setAttribute('stroke-opacity', ps.o); if (ps.ty === 'pencil') p.setAttribute('filter', 'url(#erPencil)');
      if (st.inner) $('.ink', st.inner).appendChild(p); this._drawing.el = p;
    } else if (tool === 'erase') {
      e.preventDefault(); this._erasing = true; this._eraseAt(e);
    }
  }
  _addPt(e, r) {
    const d = this._drawing; if (!d) return; const p = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    const l = d.pts[d.pts.length - 1]; if (l && Math.hypot(l[0] - p[0], l[1] - p[1]) < 0.0012) return; d.pts.push(p);
  }
  _toolMove(e) {
    if (this._down && Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y) > 4) this._moved = true;
    const d = this._drawing;
    if (d) {
      const st = this.st[d.n], r = st.el.getBoundingClientRect();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(ev => this._addPt(ev, r));
      d.el.setAttribute('d', this._path(d.pts, 1000 * st.h / st.w));
    } else if (this._erasing) this._eraseAt(e);
  }
  _toolUp(e) {
    const d = this._drawing;
    if (d) {
      this._drawing = null;
      if (d.pts.length) {
        const A = this.app.ann;
        this.app.mutate(() => A.ink.push({ id: d.id, p: d.n, c: this.app.color, w: d.ps ? d.ps.w : this.app.penW, hl: !!(d.ps && d.ps.ty === 'marker'), ty: d.ps ? d.ps.ty : 'pen', pts: d.pts }));
      }
      if (d.el) d.el.remove(); this.refresh(d.n);
    }
    if (this._erasing) { this._erasing = false; }
    // note tool: single click on empty page area
    if (this.app.tool === 'note' && !this._moved && e.button === 0) {
      const pg = e.target.closest && e.target.closest('.pg');
      if (pg && !this.hitTest(e.clientX, e.clientY)) {
        const r = pg.getBoundingClientRect();
        this.app.onNewNote(+pg.dataset.n, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, { left: e.clientX, top: e.clientY, right: e.clientX, bottom: e.clientY, width: 0, height: 0 });
      }
    }
    this._down = null;
  }
  _eraseAt(e) {
    const n = this._pageAt(e.clientX, e.clientY); if (!n) return;
    const st = this.st[n], r = st.el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, A = this.app.ann;
    const tol = 9 / r.width; let changed = false;
    const hitInk = A.ink.filter(s => s.p === n && s.pts.some(p => Math.hypot(p[0] - x, (p[1] - y) * r.height / r.width) < tol));
    if (hitInk.length) { this.app.mutate(() => { A.ink = A.ink.filter(s => !hitInk.includes(s)); }); changed = true; }
    const h = this.hitTest(e.clientX, e.clientY);
    if (h && h.type === 'hl') { this.app.mutate(() => { A.hl = A.hl.filter(z => z !== h.item); }); changed = true; }
    else if (h && h.type === 'note') { this.app.mutate(() => { A.notes = A.notes.filter(z => z !== h.item); }); changed = true; }
    if (changed) this.refresh(n);
  }

  /* ───────────── search ───────────── */
  async _pageText(n) {
    if (this.textCache[n]) return this.textCache[n];
    const page = await this.pdf.getPage(n), tc = await page.getTextContent({ normalizeWhitespace: true });
    let str = '', items = [];
    for (const it of tc.items) { if (typeof it.str !== 'string') continue; items.push({ o: str.length, len: it.str.length, tr: it.transform, w: it.width, h: it.height || Math.abs(it.transform[3]) }); str += it.str + (it.hasEOL ? ' ' : ''); }
    const v = page.getViewport({ scale: 1 });
    return (this.textCache[n] = { str, low: str.toLowerCase(), items, vw: v.width, vh: v.height, v });
  }
  async search(q, onProgress) {
    this.sq = q.trim().toLowerCase(); this.hits = []; this.hitIdx = -1; const tok = this._st = (this._st || 0) + 1;
    this.refreshSearchLayers(true);
    if (!this.sq) { onProgress && onProgress(0, 0, true); return []; }
    for (let n = 1; n <= this.total; n++) {
      if (tok !== this._st || this.destroyed) return this.hits;
      let t; try { t = await this._pageText(n); } catch (e) { continue; }
      let i = 0;
      while ((i = t.low.indexOf(this.sq, i)) !== -1) {
        this.hits.push({ n, s: i, e: i + this.sq.length, r: this._hitRects(t, i, i + this.sq.length) });
        i += Math.max(1, this.sq.length);
        if (this.hits.length > 5000) break;
      }
      if (n % 8 === 0 || n === this.total) { onProgress && onProgress(this.hits.length, n / this.total, n === this.total); await new Promise(r => setTimeout(r, 0)); }
      if (this.hits.length > 5000) break;
    }
    onProgress && onProgress(this.hits.length, 1, true);
    return this.hits;
  }
  _hitRects(t, s, e) {
    const out = [];
    for (const it of t.items) {
      const a = Math.max(s, it.o), b = Math.min(e, it.o + it.len); if (b <= a || !it.len) continue;
      const x1 = it.tr[4] + (a - it.o) / it.len * it.w, x2 = it.tr[4] + (b - it.o) / it.len * it.w, y1 = it.tr[5], y2 = it.tr[5] + it.h;
      const r = t.v.convertToViewportRectangle([x1, y1, x2, y2]);
      const X = Math.min(r[0], r[2]), Y = Math.min(r[1], r[3]), W = Math.abs(r[2] - r[0]), Hh = Math.abs(r[3] - r[1]);
      out.push([X / t.vw, Y / t.vh, W / t.vw, Hh / t.vh]);
    }
    return out;
  }
  refreshSearchLayers(clear) { for (let n = 1; n <= this.total; n++) { const s = this.st[n]; if (s && s.inner) { if (clear) $('.sr', s.inner).innerHTML = ''; else this._renderSearch(n); } } }
  _renderSearch(n) {
    const s = this.st[n]; if (!s || !s.inner) return; const sr = $('.sr', s.inner); sr.innerHTML = '';
    this.hits.forEach((h, i) => { if (h.n !== n) return; h.r.forEach(r => { const d = document.createElement('div'); d.className = 'sh' + (i === this.hitIdx ? ' cur' : ''); d.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%`; sr.appendChild(d); }); });
  }
  goHit(dir) {
    if (!this.hits.length) return 0;
    if (this.hitIdx < 0) { // first hit at/after the current page
      const i = this.hits.findIndex(h => h.n >= this.cur); this.hitIdx = i < 0 ? 0 : i;
    } else this.hitIdx = (this.hitIdx + dir + this.hits.length) % this.hits.length;
    const h = this.hits[this.hitIdx]; this.refreshSearchLayers();
    this.goto(h.n, h.r[0] ? h.r[0][1] : 0); setTimeout(() => this.refreshSearchLayers(), 350);
    return this.hitIdx + 1;
  }

  /* ───────────── outline & cover ───────────── */
  async getOutline() {
    try {
      const o = await this.pdf.getOutline(); if (!o) return [];
      const conv = items => items.map(i => ({ title: i.title, dest: i.dest, items: conv(i.items || []) }));
      return conv(o);
    } catch (e) { return []; }
  }
  async gotoDest(dest) {
    try {
      let d = dest; if (typeof d === 'string') d = await this.pdf.getDestination(d); if (!d) return;
      const idx = typeof d[0] === 'object' ? await this.pdf.getPageIndex(d[0]) : d[0];
      this.goto(idx + 1);
    } catch (e) { reportError(e, 'gotoDest'); }
  }
  static async cover(buffer) {
    let doc; try {
      const data = new Uint8Array(buffer.slice ? buffer.slice(0) : buffer);
      doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
      const page = await doc.getPage(1), v = page.getViewport({ scale: 1 }), s = 260 / v.width, vp = page.getViewport({ scale: s });
      const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const meta = await doc.getMetadata().catch(() => null);
      const out = { cover: c.toDataURL('image/jpeg', 0.72), pages: doc.numPages, title: meta && meta.info && meta.info.Title ? String(meta.info.Title).trim() : '' };
      doc.destroy(); return out;
    } catch (e) { try { doc && doc.destroy(); } catch (_) { } throw e; }
  }
}
