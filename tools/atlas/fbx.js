// minimal binary FBX reader: meshes with world transforms (data only, nothing in the file is executed)
const fs = require('fs'), zlib = require('zlib');
function parse(file) {
  const b = fs.readFileSync(file); const ver = b.readUInt32LE(23); const big = ver >= 7500; let p = 27;
  const u = () => { const v = big ? Number(b.readBigUInt64LE(p)) : b.readUInt32LE(p); p += big ? 8 : 4; return v; };
  function prop() { const t = String.fromCharCode(b[p++]); let v;
    if (t === 'Y') { v = b.readInt16LE(p); p += 2; } else if (t === 'C') { v = b[p++]; } else if (t === 'I') { v = b.readInt32LE(p); p += 4; }
    else if (t === 'F') { v = b.readFloatLE(p); p += 4; } else if (t === 'D') { v = b.readDoubleLE(p); p += 8; } else if (t === 'L') { v = Number(b.readBigInt64LE(p)); p += 8; }
    else if (t === 'S' || t === 'R') { const n = b.readUInt32LE(p); p += 4; v = t === 'S' ? b.toString('utf8', p, p + n) : null; p += n; }
    else { const n = b.readUInt32LE(p), enc = b.readUInt32LE(p + 4), len = b.readUInt32LE(p + 8); p += 12; let d = b.subarray(p, p + len); p += len; if (enc) d = zlib.inflateSync(d);
      const sz = { d: 8, f: 4, i: 4, l: 8, b: 1 }[t]; v = new Array(n); const rd = t === 'd' ? i => d.readDoubleLE(i) : t === 'f' ? i => d.readFloatLE(i) : t === 'i' ? i => d.readInt32LE(i) : t === 'l' ? i => Number(d.readBigInt64LE(i)) : i => d[i];
      for (let i = 0; i < n; i++) v[i] = rd(i * sz); }
    return v; }
  function node() { const end = u(), np = u(); u(); const nl = b[p++]; if (!end) return null; const name = b.toString('utf8', p, p + nl); p += nl; const props = []; for (let i = 0; i < np; i++) props.push(prop());
    const kids = []; while (p < end) { const k = node(); if (k) kids.push(k); } p = end; return { name, props, kids }; }
  const top = []; while (p < b.length - 200) { const n = node(); if (!n) break; top.push(n); }
  const get = n => top.find(x => x.name === n); const kid = (n, k) => n.kids.find(x => x.name === k);
  const objs = new Map(); for (const o of get('Objects').kids) objs.set(o.props[0], o);
  const parent = new Map(), geoOf = new Map();
  for (const c of get('Connections').kids) { const [type, a, bb] = c.props; if (type !== 'OO') continue; const A = objs.get(a), B = objs.get(bb); if (!A) continue;
    if (A.name === 'Model') parent.set(a, bb); else if (A.name === 'Geometry' && B && B.name === 'Model') geoOf.set(bb, a); }
  const P70 = m => { const o = {}; const p70 = kid(m, 'Properties70'); if (p70) for (const q of p70.kids) o[q.props[0]] = q.props.slice(4); return o; };
  const mul = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[r * 4 + c] += A[r * 4 + k] * B[k * 4 + c]; return C; };
  const T = v => [1,0,0,v[0], 0,1,0,v[1], 0,0,1,v[2], 0,0,0,1]; const S = v => [v[0],0,0,0, 0,v[1],0,0, 0,0,v[2],0, 0,0,0,1];
  const R = v => { const [x, y, z] = v.map(a => a * Math.PI / 180); const X = [1,0,0,0, 0,Math.cos(x),-Math.sin(x),0, 0,Math.sin(x),Math.cos(x),0, 0,0,0,1], Y = [Math.cos(y),0,Math.sin(y),0, 0,1,0,0, -Math.sin(y),0,Math.cos(y),0, 0,0,0,1], Z = [Math.cos(z),-Math.sin(z),0,0, Math.sin(z),Math.cos(z),0,0, 0,0,1,0, 0,0,0,1]; return mul(Z, mul(Y, X)); };
  const local = m => { const q = P70(m); return [T(q['Lcl Translation'] || [0,0,0]), R(q.PreRotation || [0,0,0]), R(q['Lcl Rotation'] || [0,0,0]), S(q['Lcl Scaling'] || [1,1,1])].reduce(mul); };
  const cache = new Map(); const world = id => { if (cache.has(id)) return cache.get(id); const m = objs.get(id); const pid = parent.get(id); const w = pid && objs.has(pid) ? mul(world(pid), local(m)) : local(m); cache.set(id, w); return w; };
  const clean = s => s.split('\u0000')[0];
  const models = [];
  for (const [id, o] of objs) { if (o.name !== 'Model') continue; const path = []; let c = id; while (c && objs.has(c)) { path.unshift(clean(objs.get(c).props[1])); c = parent.get(c); }
    const rec = { name: clean(o.props[1]), path, id }; const g = geoOf.get(id);
    if (g) { const G = objs.get(g); const V = kid(G, 'Vertices'), I = kid(G, 'PolygonVertexIndex');
      if (V && I) { const w = world(id), q = P70(o); const M = mul(w, mul(T(q.GeometricTranslation || [0,0,0]), mul(R(q.GeometricRotation || [0,0,0]), S(q.GeometricScaling || [1,1,1]))));
        const vs = V.props[0], pos = new Float32Array(vs.length); for (let i = 0; i < vs.length; i += 3) for (let r = 0; r < 3; r++) pos[i + r] = M[r*4] * vs[i] + M[r*4+1] * vs[i+1] + M[r*4+2] * vs[i+2] + M[r*4+3];
        const det = M[0]*(M[5]*M[10]-M[6]*M[9]) - M[1]*(M[4]*M[10]-M[6]*M[8]) + M[2]*(M[4]*M[9]-M[5]*M[8]);
        const tri = []; let poly = []; for (let k of I.props[0]) { const last = k < 0; if (last) k = ~k; poly.push(k); if (last) { for (let j = 1; j + 1 < poly.length; j++) det < 0 ? tri.push(poly[0], poly[j+1], poly[j]) : tri.push(poly[0], poly[j], poly[j+1]); poly = []; } }
        rec.pos = pos; rec.tri = tri; } }
    models.push(rec); }
  return { models, settings: P70(get('GlobalSettings')) };
}
module.exports = parse;
