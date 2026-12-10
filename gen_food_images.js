// Downloads freely-licensed food photos (Wikimedia Commons) for common foods in ct-data.js -> foodimg/<id>.jpg + foodimg/credits.json
//   node gen_food_images.js [limit]       re-runnable: skips foods that already have a photo.
//   A photo you delete by hand is treated as rejected: it is remembered in foodimg/rejects.json and the next-best photo is tried.
const fs = require('fs'), vm = require('vm'), https = require('https');
const R = __dirname + '/'; const OUT = R + 'foodimg/'; fs.mkdirSync(OUT, { recursive: true });
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(R + 'ct-data.js', 'utf8') + '\n;this.FOODS=FOODS;', ctx); const FOODS = ctx.FOODS;
const UA = 'OrthoChroniclesCalorieTracker/1.0 (educational nutrition app; https://www.orthochronicles.info)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url, bin) { return new Promise((ok, no) => { https.get(url, { headers: { 'User-Agent': UA } }, res => { if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return ok(get(res.headers.location, bin)); if (res.statusCode !== 200) { res.resume(); return no(new Error('HTTP ' + res.statusCode)); } const c = []; res.on('data', d => c.push(d)); res.on('end', () => ok(bin ? Buffer.concat(c) : Buffer.concat(c).toString('utf8'))); }).on('error', no); }); }
const CATS = new Set(['fruit', 'vegetable', 'grain', 'legume', 'dairy', 'protein', 'snack', 'salad', 'southindian', 'northindian', 'sabzi', 'bread', 'seafood']);
const BEV = /tea|chai|coffee|lassi|chaas|buttermilk|coconut water|juice|milk|smoothie|shake|nimbu|sharbat|jaljeera/i;
// words that mean "not a photo of the food on a plate/in hand": maps, plants in the field, shop displays, multi-dish collages ...
const BAD = /\b(map|diagram|logo|icon|flag|chart|stamp|poster|painting|drawing|sketch|cartoon|vector|tree|flower|bloom|blossom|plant|plantation|field|farm|market|vendor|shop|stall|menu|restaurant|label|packaging|package|nutrition|fssai|factory|harvest|seedling|garden|cultivation|growing|orchard|seller|street|shelf|supermarket|bush|branch|stem|root|milkshake|and)s?\b/i;
const OKLIC = /^(cc[- ]by(?!-nc)(?!-nd)|cc0|public domain|pd|attribution)/i;
const strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const toks = s => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['and', 'the', 'with', 'for', 'dish', 'food', 'fresh', 'raw', 'cooked', 'boiled', 'fried', 'plain'].includes(w));
async function search(q) {
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=360&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap');
  const j = JSON.parse(await get(u)); return Object.values((j.query && j.query.pages) || {});
}
function pick(pages, want, rej) {
  let best = null;
  for (const p of pages) {
    const ii = p.imageinfo && p.imageinfo[0]; if (!ii || ii.mime !== 'image/jpeg' || ii.width < 600 || ii.height < 400) continue;
    const fn = p.title.replace(/^File:/, ''); if ((rej || []).includes(fn)) continue;
    const t = fn.replace(/\.[a-z]+$/i, ''); if (BAD.test(t)) continue;
    const md = ii.extmetadata || {}; const lic = strip(md.LicenseShortName && md.LicenseShortName.value); if (!OKLIC.test(lic)) continue;
    const tt = new Set(toks(t)); const hit = want.filter(w => tt.has(w) || [...tt].some(x => x.startsWith(w) || w.startsWith(x))).length; const need = want.length === 1 ? 1 : Math.ceil(want.length * 0.6);
    if (hit < need) continue; const score = hit / want.length + (ii.width > 1500 ? 0.05 : 0) - (p.index || 0) * 0.01;
    if (!best || score > best.score) best = { score, ii, t, lic, md, p };
  }
  return best;
}
(async () => {
  const limit = +process.argv[2] || 9999;
  const credits = fs.existsSync(OUT + 'credits.json') ? JSON.parse(fs.readFileSync(OUT + 'credits.json', 'utf8')) : {};
  const rejects = fs.existsSync(OUT + 'rejects.json') ? JSON.parse(fs.readFileSync(OUT + 'rejects.json', 'utf8')) : {};
  for (const id of Object.keys(credits)) if (!fs.existsSync(OUT + id + '.jpg')) { (rejects[id] = rejects[id] || []).push(credits[id].file); delete credits[id]; }
  fs.writeFileSync(OUT + 'rejects.json', JSON.stringify(rejects));
  const todo = FOODS.filter(f => (CATS.has(f.cat) || (f.cat === 'beverage' && BEV.test(f.name))) && !fs.existsSync(OUT + f.id + '.jpg')).slice(0, limit);
  console.log('foods to fetch:', todo.length); let ok = 0, miss = 0;
  const worker = async () => {
    while (todo.length) {
      const f = todo.shift(); const base = f.name.replace(/\s*\(.*?\)/g, '').trim(); const alt = (f.name.match(/\(([^)]*)\)/) || [])[1] || '';
      const queries = [base, base + ' food']; if (alt && !/^\d/.test(alt)) queries.push(alt + ' ' + base);
      let best = null;
      for (const q of queries) { try { best = pick(await search(q), toks(base), rejects[f.id]); } catch (e) { await sleep(1500); } await sleep(150); if (best) break; }
      if (!best) { miss++; console.log('  ·', f.id, f.name, '— none'); continue; }
      try {
        const buf = await get(best.ii.thumburl, true); if (buf.length < 4000) throw new Error('tiny'); fs.writeFileSync(OUT + f.id + '.jpg', buf);
        credits[f.id] = { food: f.name, file: best.p.title.replace(/^File:/, ''), author: strip(best.md.Artist && best.md.Artist.value).slice(0, 90), license: best.lic, page: best.ii.descriptionurl };
        ok++; console.log('  ✓', f.id, f.name, '←', best.t.slice(0, 60));
      } catch (e) { miss++; console.log('  ✗', f.id, f.name, e.message); }
      if (ok % 15 === 0) fs.writeFileSync(OUT + 'credits.json', JSON.stringify(credits, null, 1));
      await sleep(150);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  fs.writeFileSync(OUT + 'credits.json', JSON.stringify(credits, null, 1)); console.log('done: saved', ok, 'missed', miss);
})();
