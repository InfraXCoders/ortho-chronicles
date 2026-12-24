/* Book Reader — storage. IndexedDB (library, private file copies, annotations, settings)
   with an in-memory + localStorage fallback so a storage problem can never crash the reader. */
'use strict';
const DB = {
  db: null, ok: false, mem: { books: {}, files: {}, ann: {}, settings: {} },
  STORES: { books: 'id', files: 'id', ann: 'id', settings: 'key' },

  open() {
    return new Promise(resolve => {
      try {
        if (!window.indexedDB) throw new Error('no indexedDB');
        const rq = indexedDB.open('bookreader', 1);
        rq.onupgradeneeded = () => {
          const d = rq.result;
          Object.keys(DB.STORES).forEach(s => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: DB.STORES[s] }); });
        };
        rq.onsuccess = () => {
          DB.db = rq.result; DB.ok = true;
          DB.db.onversionchange = () => { try { DB.db.close(); } catch (e) { } DB.ok = false; };
          resolve(true);
        };
        rq.onerror = () => { DB.fail(rq.error); resolve(false); };
        rq.onblocked = () => { DB.fail(new Error('blocked')); resolve(false); };
      } catch (e) { DB.fail(e); resolve(false); }
    });
  },
  fail(e) { DB.ok = false; console.warn('IndexedDB unavailable, using memory fallback', e); try { document.body.classList.add('nodb'); } catch (_) { } },

  _tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      try {
        const tx = DB.db.transaction(store, mode), os = tx.objectStore(store);
        const rq = fn(os);
        tx.oncomplete = () => resolve(rq && rq.result);
        tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('tx aborted'));
      } catch (e) { reject(e); }
    });
  },
  async get(store, key) {
    if (DB.ok) { try { return await DB._tx(store, 'readonly', os => os.get(key)); } catch (e) { reportError(e, 'db.get'); } }
    if (store === 'ann' || store === 'settings') { try { const s = localStorage.getItem('br_' + store + '_' + key); if (s) return JSON.parse(s); } catch (e) { } }
    return DB.mem[store][key];
  },
  async put(store, val) {
    const key = val[DB.STORES[store]];
    DB.mem[store][key] = val;
    if (DB.ok) { try { await DB._tx(store, 'readwrite', os => os.put(val)); return true; } catch (e) { reportError(e, 'db.put ' + store); if (store === 'files') return false; } }
    if (store === 'ann' || store === 'settings') { try { localStorage.setItem('br_' + store + '_' + key, JSON.stringify(val)); return true; } catch (e) { } }
    return false;
  },
  async del(store, key) {
    delete DB.mem[store][key];
    if (DB.ok) { try { await DB._tx(store, 'readwrite', os => os.delete(key)); } catch (e) { reportError(e, 'db.del'); } }
    try { localStorage.removeItem('br_' + store + '_' + key); } catch (e) { }
  },
  async all(store) {
    if (DB.ok) { try { return await DB._tx(store, 'readonly', os => os.getAll()); } catch (e) { reportError(e, 'db.all'); } }
    return Object.values(DB.mem[store]);
  },
  async persist() { try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { } },

  async setting(key, def) { const r = await DB.get('settings', key); return r && 'value' in r ? r.value : def; },
  setSetting(key, value) { return DB.put('settings', { key, value }); }
};
