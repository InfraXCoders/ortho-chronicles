/* OrthoChronicles Calorie Tracker — language engine (English / हिन्दी / ਪੰਜਾਬੀ)
   The app builds its screens in English; this layer translates everything that reaches the screen
   (text, placeholders, labels, dialogs, share text, reminders) using the dictionaries in ct-lang-*.js.
   Order for a piece of text: exact entry → pattern (with numbers/names) → split on separators and translate the parts. */
(function () {
  'use strict';
  const LANGS = { en: { n: 'English', loc: 'en-IN' }, hi: { n: 'हिन्दी', loc: 'hi-IN' }, pa: { n: 'ਪੰਜਾਬੀ', loc: 'pa-IN' } };
  const IDX = { hi: 0, pa: 1 };
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  let lang = LANGS[ls.get('ct_lang')] ? ls.get('ct_lang') : '';
  const EX = { hi: new Map(), pa: new Map() }, PAT = [], PATX = [], cache = { hi: new Map(), pa: new Map() }, missing = new Set();

  /* ── dictionary API ── */
  const esc = x => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  function T(rows) {
    for (const r of rows) {
      const key = norm(r[0]);
      if (/\{[ns]\}/.test(key)) {
        const types = []; let lit = 0;
        const src = key.split(/(\{[ns]\})/).map(p => { if (p === '{n}') { types.push('n'); return '(\\d+(?:[.,]\\d+)?)'; } if (p === '{s}') { types.push('s'); return '(.+?)'; } lit += p.length; return esc(p); }).join('');
        PATX.push({ re: new RegExp('^' + src + '$'), t: [r[1], r[2]], types, lit });
        PATX.sort((a, b) => b.lit - a.lit);
      } else { EX.hi.set(key, r[1]); EX.pa.set(key, r[2]); }
    }
  }
  const WGM = { hi: new Map(), pa: new Map() };
  function W(rows) { for (const r of rows) { const k = norm(r[0]).toLowerCase(); WGM.hi.set(k, r[1]); WGM.pa.set(k, r[2]); } }
  function D(obj) { for (const k in obj) { const v = obj[k]; T([[k, v[0], v[1]]]); } }
  function P(list) { list.forEach(p => PAT.push({ re: p[0], t: p[1] })); }
  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  /* ── translation ── */
  const SEP = /(\s[·|—–+]\s|\s*[,;:]\s+|\s\/\s|[()\[\]]|\s+[x×]\s+)/;
  function fillX(p, m, L) { return p.t[IDX[L]].replace(/\{(\d)\}/g, (_, i) => p.types[i - 1] === 's' ? tr(m[+i] || '', L) : (m[+i] || '')); }
  function fill(tpl, m, L) { return tpl.replace(/\{(\d)\}/g, (_, i) => tr(m[+i] || '', L)).replace(/\$(\d)/g, (_, i) => m[+i] || ''); }
  function trCore(s, L) {
    const ex = EX[L].get(s); if (ex != null) return ex;
    for (const p of PATX) { const m = p.re.exec(s); if (m) return fillX(p, m, L); }
    for (const p of PAT) { const m = p.re.exec(s); if (m) return fill(p.t[IDX[L]], m, L); }
    const qm = /^(.*\S)\s*\(([^()]*\d[^()]*)\)$/.exec(s);
    if (qm) { const b = trCore(qm[1], L), q = trPart(qm[2], L); if (b !== qm[1] || q !== qm[2]) return b + ' (' + q + ')'; }
    if (s.indexOf(' · ') > 0) { const it = s.split(' · '), o = it.map(x => trCore(norm(x), L)); if (o.some((x, i) => x !== it[i])) return o.join(' · '); }
    // split into parts; numbers and units stay as they are
    const parts = s.split(SEP); if (parts.length > 1) {
      let any = false; const out = parts.map((x, i) => { if (i % 2) return x; const r = trPart(x, L); if (r !== x) any = true; return r; });
      if (any) { let j = out.join(''); j = j.replace(/^(.+?)\s*\(\s*\1\s*\)/, '$1'); return j; }
    }
    return trPart(s, L);
  }
  function trPart(x, L) {
    const t = x.trim(); if (!t) return x;
    const ex = EX[L].get(t); if (ex != null) return x.replace(t, ex);
    for (const p of PATX) { const m = p.re.exec(t); if (m) return x.replace(t, fillX(p, m, L)); }
    for (const p of PAT) { const m = p.re.exec(t); if (m) return x.replace(t, fill(p.t[IDX[L]], m, L)); }
    // emoji / symbols in front of or behind the words: translate the words, keep the symbols
    const sy = /^([^\p{L}\p{N}{]+)(.*)$/u.exec(t); if (sy && sy[2]) { const r = trPart(sy[2], L); if (r !== sy[2]) return x.replace(t, sy[1].trim() + ' ' + r); }
    const sx = /^(.*[\p{L}\p{N}.!?)])\s*([^\p{L}\p{N}.!?),:;…]+)$/u.exec(t); if (sx) { const r = trPart(sx[1], L); if (r !== sx[1]) return x.replace(t, r + ' ' + sx[2].trim()); }
    const tp = /^(.*[A-Za-z0-9\u0900-\u0DFF])([,:;.!?…]+)$/.exec(t); if (tp) { const r = trPart(tp[1], L); if (r !== tp[1]) return x.replace(t, r + tp[2]); }
    // "12 g Banana", "1 cup", "3 slices": leading number + words
    const nm = /^(\d+(?:[.,]\d+)?(?:\s?[–-]\s?\d+)?)\s+(.+)$/.exec(t);
    if (nm) { const r = trPart(nm[2], L); if (r !== nm[2]) return x.replace(t, nm[1] + ' ' + r); }
    const gw = trWords(t, L); if (gw !== t) return x.replace(t, gw);
    return x;
  }
  /* word-by-word fallback for product names ("Royal Stag Whisky") and quantities ("1 bowl 250g") */
  function trWords(t, L) {
    if (/[.!?]\s|^\s*$/.test(t) || t.split(' ').length > 9) return t;
    const M = WGM[L]; if (!M.size) return t;
    let hit = 0, bad = 0;
    const out = t.replace(/[A-Za-z][A-Za-z'’-]*/g, w => { const r = M.get(w.toLowerCase()); if (r != null) { hit++; return r; } if (/^[a-z]/.test(w) && w.length > 3) bad++; return w; });
    return hit && !bad ? out : t;
  }
  function tr(s, L) {
    L = L || lang; if (L === 'en' || !L || !s) return s;
    const lead = /^\s*/.exec(s)[0], trail = /\s*$/.exec(s)[0], core = norm(s);
    if (!/[A-Za-z]/.test(core)) return s;
    const c = cache[L]; let r = c.get(core);
    if (r === undefined) { r = trCore(core, L); c.set(core, r); if (r === core && /[A-Za-z]{3}/.test(core)) missing.add(core); }
    return lead + r + trail;
  }

  /* ── DOM translation ── */
  const TA = ['placeholder', 'aria-label', 'title', 'alt'], TAV = ['placeholder', 'aria-label', 'title', 'alt', 'value'], SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE|NOSCRIPT)$/;
  const orig = new WeakMap(), origAttr = new WeakMap();
  let busy = false;
  function skipEl(el) { return !el || (el.nodeType === 1 && (SKIP.test(el.tagName) || el.closest('.notrans,[translate=no]'))); }
  function doText(n) {
    const p = n.parentNode; if (skipEl(p)) return;
    const cur = n.nodeValue; let o = orig.get(n);
    if (window.__ctH && o === undefined && cur.trim()) window.__ctH.add(norm(cur));
    if (!o) { if (!cur.trim()) return; o = { e: cur, t: cur }; orig.set(n, o); }
    else if (cur !== o.t) { o.e = cur; o.t = cur; }
    const t = tr(o.e); if (t !== cur) { n.nodeValue = t; } o.t = t;
  }
  function doAttrs(el) {
    if (skipEl(el)) return;
    for (const a of (el.tagName === 'INPUT' && /^(text|search|)$/.test(el.type || '') ? TAV : TA)) {
      if (!el.hasAttribute || !el.hasAttribute(a)) continue;
      let m = origAttr.get(el); if (!m) origAttr.set(el, m = {});
      const cur = el.getAttribute(a); let o = m[a];
      if (!o) { o = m[a] = { e: cur, t: cur }; if (window.__ctH && cur.trim()) window.__ctH.add(norm(cur)); } else if (cur !== o.t) { o.e = cur; o.t = cur; }
      const t = tr(o.e); if (t !== cur) el.setAttribute(a, t); o.t = t;
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 || skipEl(root)) return;
    doAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: n => n.nodeType === 1 && skipEl(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  const mo = new MutationObserver(list => {
    if (busy) return; busy = true;
    try { for (const m of list) { if (m.type === 'characterData') doText(m.target); else if (m.type === 'attributes') doAttrs(m.target); else m.addedNodes.forEach(walk); } } finally { busy = false; }
    mo.takeRecords();
  });
  function observe() { mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TAV }); }
  function retranslateAll() { busy = true; try { walk(document.body); document.title = tr(origTitle); } finally { busy = false; } mo.takeRecords(); }

  /* ── apply a language ── */
  const origTitle = document.title;
  const FONT_URL = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Gurmukhi:wght@400;500;600;700&display=swap';
  function setLang(l, silent) {
    if (!LANGS[l]) return; lang = l; ls.set('ct_lang', l);
    const h = document.documentElement; h.lang = l === 'en' ? 'en' : l; h.classList.remove('lang-en', 'lang-hi', 'lang-pa'); h.classList.add('lang-' + l);
    if (l !== 'en' && !document.getElementById('ctFonts')) { const k = document.createElement('link'); k.id = 'ctFonts'; k.rel = 'stylesheet'; k.href = FONT_URL; document.head.appendChild(k); }
    retranslateAll();
    document.dispatchEvent(new CustomEvent('ct-lang', { detail: l }));
    if (!silent && typeof window.renderAll === 'function') { try { window.renderAll(); } catch (e) { } }
  }

  /* dates and times follow the chosen language */
  ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach(fn => {
    const o = Date.prototype[fn]; Date.prototype[fn] = function (loc, opt) { return o.call(this, (loc == null || (Array.isArray(loc) && !loc.length)) ? (LANGS[lang] || LANGS.en).loc : loc, opt); };
  });
  /* dialogs and share text */
  const _confirm = window.confirm.bind(window), _alert = window.alert.bind(window);
  window.confirm = m => _confirm(tr(String(m))); window.alert = m => _alert(tr(String(m)));

  /* ── language picker ── */
  function css() {
    if (document.getElementById('ctLangCss')) return; const s = document.createElement('style'); s.id = 'ctLangCss';
    s.textContent = `
#langPick{position:fixed;inset:0;z-index:100000;background:linear-gradient(160deg,#0B6B5E,#10B981);display:none;flex-direction:column;align-items:center;justify-content:center;padding:28px 22px;color:#fff;text-align:center;font-family:Poppins,'Noto Sans Devanagari','Noto Sans Gurmukhi',system-ui,sans-serif;overflow:auto}
#langPick.on{display:flex}
#langPick .lp-ic{font-size:3.2rem;margin-bottom:8px}
#langPick h2{font-size:1.45rem;margin:0 0 6px;line-height:1.35;font-weight:700}
#langPick p{margin:0 0 22px;opacity:.9;font-size:.92rem;line-height:1.6}
#langPick .lp-list{width:100%;max-width:340px;display:flex;flex-direction:column;gap:12px}
#langPick button.lp{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:16px 20px;border:2px solid rgba(255,255,255,.35);border-radius:18px;background:rgba(255,255,255,.14);color:#fff;font:inherit;font-size:1.25rem;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent}
#langPick button.lp small{font-size:.78rem;font-weight:500;opacity:.85}
#langPick button.lp.on{background:#fff;color:#0B6B5E;border-color:#fff}
#langPick button.lp:active{transform:scale(.98)}
#langPick .lp-x{margin-top:18px;background:none;border:0;color:#fff;opacity:.85;font:inherit;font-size:.9rem;text-decoration:underline;cursor:pointer}
html.lang-hi body,html.lang-hi button,html.lang-hi input,html.lang-hi select{font-family:Poppins,'Noto Sans Devanagari','Nirmala UI','Mangal',sans-serif}
html.lang-pa body,html.lang-pa button,html.lang-pa input,html.lang-pa select{font-family:Poppins,'Noto Sans Gurmukhi','Nirmala UI','Raavi',sans-serif}
html.lang-hi *,html.lang-pa *{letter-spacing:0!important;text-transform:none!important}
html.lang-hi .seo-wrap,html.lang-pa .seo-wrap{display:none!important}
html.lang-hi body,html.lang-pa body{line-height:1.5}`;
    document.head.appendChild(s);
  }
  let pickCb = null;
  function openPicker(isChange, cb) {
    css(); pickCb = cb || null;
    let el = document.getElementById('langPick');
    if (!el) { el = document.createElement('div'); el.id = 'langPick'; el.className = 'notrans'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    el.innerHTML = '<div class="lp-ic">🌐</div><h2>Choose your language<br>भाषा चुनें<br>ਭਾਸ਼ਾ ਚੁਣੋ</h2><p>You can change it any time from the 🌐 button.<br>आप इसे कभी भी 🌐 बटन से बदल सकते हैं।<br>ਤੁਸੀਂ ਇਸਨੂੰ ਕਿਸੇ ਵੇਲੇ 🌐 ਬਟਨ ਨਾਲ ਬਦਲ ਸਕਦੇ ਹੋ।</p>' +
      '<div class="lp-list">' + [['en', 'English', 'App in English'], ['hi', 'हिन्दी', 'पूरा ऐप हिन्दी में'], ['pa', 'ਪੰਜਾਬੀ', 'ਪੂਰੀ ਐਪ ਪੰਜਾਬੀ ਵਿੱਚ']].map(x => '<button class="lp' + (lang === x[0] ? ' on' : '') + '" data-lp="' + x[0] + '"><span>' + x[1] + '</span><small>' + x[2] + '</small></button>').join('') + '</div>' +
      (isChange ? '<button class="lp-x" data-lp="">✕</button>' : '');
    el.classList.add('on');
    el.onclick = e => { const b = e.target.closest('[data-lp]'); if (!b) return; const v = b.dataset.lp; el.classList.remove('on'); if (v) { setLang(v); } if (pickCb) { const f = pickCb; pickCb = null; f(v || lang); } };
  }
  function ensureChosen() { if (!lang) { openPicker(false); } }

  window.CT_I18N = { D, T, P, W, tr, t: s => tr(String(s == null ? '' : s)), setLang, openPicker, get lang() { return lang; }, get missing() { return [...missing]; }, LANGS };
  let started = false;
  function init() { if (started) return; started = true; css(); if (lang) { document.documentElement.lang = lang; document.documentElement.classList.add('lang-' + lang); if (lang !== 'en') setLang(lang, true); } observe(); ensureChosen(); }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init); else init();
})();
