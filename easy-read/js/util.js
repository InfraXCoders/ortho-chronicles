/* Book Reader — small utilities (never throw, never crash the UI) */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Wrap any handler so an unexpected error is reported but never breaks the app. */
function safe(fn, label) {
  return function () {
    try {
      const r = fn.apply(this, arguments);
      if (r && typeof r.catch === 'function') r.catch(e => reportError(e, label));
      return r;
    } catch (e) { reportError(e, label); }
  };
}
const _errLog = [];
function reportError(e, label) {
  try {
    const msg = (e && (e.message || e.name)) || String(e);
    _errLog.push({ t: Date.now(), label, msg, stack: e && e.stack });
    if (_errLog.length > 50) _errLog.shift();
    console.error('[BookReader]', label || '', e);
    if (/ResizeObserver|AbortError|RenderingCancelled|cancelled|Transport destroyed|Worker was destroyed/i.test(msg)) return; // benign
    toast('Something went wrong — your work is safe. (' + String(msg).slice(0, 80) + ')', 3500);
  } catch (_) { /* last resort: swallow */ }
}
window.addEventListener('error', ev => reportError(ev.error || ev.message, 'window'));
window.addEventListener('unhandledrejection', ev => reportError(ev.reason, 'promise'));

let _toastT;
function toast(msg, ms) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(_toastT); _toastT = setTimeout(() => t.classList.remove('on'), ms || 2200);
}
function debounce(fn, ms) { let t; const d = function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; d.flush = () => { clearTimeout(t); }; return d; }
function raf(fn) { let q = false; return function () { if (q) return; q = true; const a = arguments; requestAnimationFrame(() => { q = false; try { fn.apply(null, a); } catch (e) { reportError(e, 'raf'); } }); }; }
function fmtDate(ts) {
  if (!ts) return '';
  const d = Date.now() - ts, m = 60000, h = 3600000, day = 86400000;
  if (d < m) return 'just now'; if (d < h) return Math.floor(d / m) + ' min ago';
  if (d < day) return Math.floor(d / h) + ' h ago'; if (d < 7 * day) return Math.floor(d / day) + ' d ago';
  return new Date(ts).toLocaleDateString();
}
function fmtSize(b) { if (b > 1e9) return (b / 1e9).toFixed(1) + ' GB'; if (b > 1e6) return (b / 1e6).toFixed(1) + ' MB'; return Math.max(1, Math.round(b / 1e3)) + ' KB'; }
function download(name, text, type) {
  const C = window.Capacitor, P = C && C.Plugins;
  if (C && C.isNativePlatform && C.isNativePlatform() && P && P.Filesystem && P.Share) {      // Android: save to cache, then the system share sheet (save to Drive / Files / email…)
    (async () => {
      try {
        const data = btoa(unescape(encodeURIComponent(text)));
        const r = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
        await P.Share.share({ title: name, url: r.uri, dialogTitle: 'Save or share ' + name });
      } catch (e) { if (!/cancel/i.test(String(e && e.message))) reportError(e, 'download'); }
    })(); return;
  }
  const a = document.createElement('a'); const url = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
async function sha(buf) {
  try { const h = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(h)).slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch (e) { return uid() + uid(); }
}
