// Z-Anatomy FBX -> compact web binaries.  node build.js <fbxDir> <outDir>
const parse = require('./fbx'), simplify = require('./simplify'), fs = require('fs'), path = require('path');
const [IN, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const clean = s => s.replace(/\.(g|r|l|j|t)$/i, '').replace(/\s*\(\/\/.*$/, '').trim();
const sideOf = n => /\.[oe]?\d*r$/i.test(n) ? 'r' : /\.[oe]?\d*l$/i.test(n) ? 'l' : '';
const groupOf = m => m.path.slice(0, -1).map(clean).filter(x => x && !/^\?+$/.test(x));
const out = {}; const put = (sys, rec) => (out[sys] = out[sys] || []).push(rec);
const marks = {};
function add(sys, m, name, ratio, extra) { const s = simplify(m.pos, m.tri, ratio); if (s.tri.length) put(sys, Object.assign({ n: name, s: sideOf(m.name), g: groupOf(m).slice(-3), pos: s.pos, tri: s.tri }, extra)); }
const load = f => parse(path.join(IN, f + '.fbx')).models;

for (const m of load('SkeletalSystem100')) {
  const nm = m.name;
  if (/\.[ij]$/i.test(nm) && m.pos) { const label = clean(nm), bone = m.path[m.path.length - 3]; if (bone) (marks[bone] = marks[bone] || []).push({ label, pos: m.pos }); continue; }
  if (!m.tri || /\.t$/i.test(nm) || /cross section/i.test(nm)) continue;
  const at = nm.match(/\.([oe])\d*[rl]$/i);
  if (at) add('attach', m, clean(nm.replace(/\.[oe]\d*[rl]$/i, '')), 0.3, { k: at[1].toLowerCase() });
  else add('skeleton', m, clean(nm), 0.7);
}
/* a landmark = the end of its leader line that touches the bone */
const bones = out.skeleton; const lm = {};
for (const [bone, list] of Object.entries(marks)) {
  const b = bones.find(x => x.n === clean(bone) && x.s === sideOf(bone)); if (!b) continue;
  const near = p => { let d = 1e9; for (let i = 0; i < b.pos.length; i += 3) d = Math.min(d, (p[0]-b.pos[i])**2 + (p[1]-b.pos[i+1])**2 + (p[2]-b.pos[i+2])**2); return d; };
  const arr = lm[b.n + '|' + b.s] = [];
  for (const { label, pos } of list) { if (arr.some(a => a[0] === label) || label === b.n) continue; let best, bd = 1e9; for (let i = 0; i < pos.length; i += 3) { const p = [pos[i], pos[i+1], pos[i+2]], d = near(p); if (d < bd) { bd = d; best = p; } } if (bd < 4) arr.push([label, ...best.map(v => +v.toFixed(2))]); }
}
for (const b of bones) { const k = b.n + '|' + b.s, o = b.n + '|' + (b.s === 'r' ? 'l' : 'r'); if (b.s === 'l' && !(lm[k] || []).length && lm[o]) lm[k] = lm[o].map(([l, x, y, z]) => [l, -x, y, z]); }

for (const m of load('MuscularSystem100')) { if (!m.tri || /\.(i|j|t)$/i.test(m.name)) continue; const p = m.path.join('>'), g = m.path.slice(0, -1).join('>'); if (/iliotibial tract|(flexor|extensor) retinaculum|retinaculum of (flexor|extensor)/i.test(m.name)) { add('ligaments', m, clean(m.name), 0.6); continue; } if (!/Muscles of|muscle|Epaxial|Hypaxial|Tensor fasciae/i.test(p) || /Fasciae\.|Bursae|Tendon sheaths|Cross Section/i.test(g)) continue; add('muscles', m, clean(m.name), 0.55); }
for (const m of load('Joints100')) { if (!m.tri || /\.(i|j|t)$/i.test(m.name) || /cross section/i.test(m.name)) continue; add('ligaments', m, clean(m.name), 0.6); }
for (const m of load('CardioVascular41')) { if (!m.tri || /\.(i|j|t)$/i.test(m.name)) continue; const top = m.path[0] || ''; if (/cross section/i.test(m.path.join())) continue; const sys = /^Venous/.test(top) ? 'veins' : /^Arterial/.test(top) ? 'arteries' : null; if (sys) add(sys, m, clean(m.name), 0.4); }
for (const m of load('NervousSystem100')) { if (!m.tri || /\.(i|j|t)$/i.test(m.name)) continue; const p = m.path.join('>'); if (/Sense organs|Cross Section|Meninges|Ependyma|White matter|Grey matter|Reticular/i.test(p)) continue; add('nerves', m, clean(m.name), /Brain/.test(p) ? 0.12 : 0.4); }
for (const m of load('LymphoidOrgans100')) { if (!m.tri || /\.(i|j|t)$/i.test(m.name) || /cross section/i.test(m.path.join())) continue; add('lymph', m, clean(m.name), 0.6); }

const manifest = { systems: {}, credit: 'Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D © DBCLS (CC BY-SA 2.1 JP). Meshes converted and simplified.' };
for (const [sys, parts] of Object.entries(out)) {
  const chunks = []; let off = 0, tris = 0;
  const meta = parts.map(p => { const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; for (let i = 0; i < p.pos.length; i++) { lo[i%3] = Math.min(lo[i%3], p.pos[i]); hi[i%3] = Math.max(hi[i%3], p.pos[i]); }
    const q = new Uint16Array(p.pos.length); for (let i = 0; i < q.length; i++) q[i] = Math.round((p.pos[i] - lo[i%3]) / ((hi[i%3] - lo[i%3]) || 1) * 65535);
    const nv = q.length / 3, I = nv > 65535 ? Uint32Array.from(p.tri) : Uint16Array.from(p.tri);
    const push = a => { let b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - b.length % 4)]); const o = off; chunks.push(b); off += b.length; return o; };
    tris += p.tri.length / 3; const rec = { n: p.n, s: p.s, g: p.g, nv, ni: I.length, v: push(q), i: push(I), lo: lo.map(v => +v.toFixed(3)), hi: hi.map(v => +v.toFixed(3)) }; if (p.k) rec.k = p.k; return rec; });
  let j = Buffer.from(JSON.stringify(meta)); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - j.length % 4, 32)]);
  const head = Buffer.alloc(4); head.writeUInt32LE(j.length); const file = Buffer.concat([head, j, ...chunks]); fs.writeFileSync(path.join(OUT, sys + '.bin'), file);
  manifest.systems[sys] = { parts: parts.length, tris, bytes: file.length }; console.log(sys, parts.length, 'parts', Math.round(tris/1000) + 'k tris', (file.length/1e6).toFixed(1) + 'MB');
}
fs.writeFileSync(path.join(OUT, 'landmarks.json'), JSON.stringify(lm)); fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('bones with markings', Object.keys(lm).length, 'markings', Object.values(lm).reduce((a, b) => a + b.length, 0));
