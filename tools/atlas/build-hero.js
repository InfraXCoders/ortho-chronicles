// Light skeleton for the home page: models/atlas/hero.bin, with the right arm split off so it can wave.  node tools/atlas/build-hero.js
const fs = require('fs'), path = require('path'), simplify = require('./simplify'); const D = path.join(__dirname, '../../models/atlas');
const f = fs.readFileSync(D + '/skeleton.bin'), jl = f.readUInt32LE(0), parts = JSON.parse(f.subarray(4, 4 + jl)), base = 4 + jl;
const G = { body: [], cart: [], upper: [], fore: [] };
for (const p of parts) {
  if (p.hi[0] - p.lo[0] < 1 && p.hi[1] - p.lo[1] < 1) continue;                       // ear ossicles and other specks
  const q = new Uint16Array(f.buffer, f.byteOffset + base + p.v, p.nv * 3), pos = Array.from(q, (v, i) => p.lo[i % 3] + v / 65535 * (p.hi[i % 3] - p.lo[i % 3]));
  const I = p.nv > 65535 ? new Uint32Array(f.buffer, f.byteOffset + base + p.i, p.ni) : new Uint16Array(f.buffer, f.byteOffset + base + p.i, p.ni);
  const cx = (p.lo[0] + p.hi[0]) / 2, cy = (p.lo[1] + p.hi[1]) / 2;
  const g = p.s === 'r' && p.n === 'Humerus' ? 'upper' : p.s === 'r' && cx < -20 && cy > 62 && cy < 102 ? 'fore' : /cartilage|disc|meniscus|labrum/i.test(p.n) ? 'cart' : 'body';
  const s = simplify(pos, Array.from(I), 0.24); G[g].push(s);
}
const chunks = []; let off = 0; const meta = [];
for (const [n, list] of Object.entries(G)) {
  const pos = [], tri = []; for (const s of list) { const o = pos.length / 3; for (const v of s.pos) pos.push(v); for (const i of s.tri) tri.push(i + o); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const q = Uint16Array.from(pos, (v, i) => Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535)), I = Uint32Array.from(tri);
  const push = a => { let b = Buffer.from(a.buffer); if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - b.length % 4)]); const o = off; chunks.push(b); off += b.length; return o; };
  meta.push({ n, nv: q.length / 3, ni: I.length, v: push(q), i: push(I), lo, hi }); console.log(n, list.length, 'bones', tri.length / 3, 'tris');
}
let j = Buffer.from(JSON.stringify(meta)); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - j.length % 4, 32)]);
const h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.writeFileSync(D + '/hero.bin', Buffer.concat([h, j, ...chunks])); console.log('hero.bin', (fs.statSync(D + '/hero.bin').size / 1e6).toFixed(2), 'MB');
