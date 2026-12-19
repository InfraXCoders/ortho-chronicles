// quadric edge-collapse simplification (keeps open borders, rejects flipped faces)
module.exports = function simplify(pos, tri, ratio) {
  // weld identical positions
  const map = new Map(), V = [], idx = new Int32Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) { const k = Math.round(pos[i]*2000)+','+Math.round(pos[i+1]*2000)+','+Math.round(pos[i+2]*2000); let v = map.get(k); if (v === undefined) { v = V.length; V.push([pos[i], pos[i+1], pos[i+2]]); map.set(k, v); } idx[i/3] = v; }
  let F = []; for (let i = 0; i < tri.length; i += 3) { const a = idx[tri[i]], b = idx[tri[i+1]], c = idx[tri[i+2]]; if (a !== b && b !== c && a !== c) F.push([a, b, c]); }
  let alive = F.length; const target = Math.max(60, Math.round(F.length * ratio));
  if (alive > target) {
    const Q = V.map(() => new Float64Array(10)), VF = V.map(() => []);
    const nrm = (a, b, c) => { const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]]; return [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; };
    const addPlane = (q, n, d, w) => { const [a, b, c] = n; const p = [a*a, a*b, a*c, a*d, b*b, b*c, b*d, c*c, c*d, d*d]; for (let i = 0; i < 10; i++) q[i] += w * p[i]; };
    const edges = new Map();
    F.forEach((f, fi) => { const n = nrm(V[f[0]], V[f[1]], V[f[2]]); const L = Math.hypot(...n) || 1e-12; const u = n.map(x => x / L); const d = -(u[0]*V[f[0]][0] + u[1]*V[f[0]][1] + u[2]*V[f[0]][2]);
      for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k+1)%3]; addPlane(Q[a], u, d, L); VF[a].push(fi); const key = a < b ? a*1e7+b : b*1e7+a; const e = edges.get(key); if (e) e.n++; else edges.set(key, { a, b, n: 1, u }); } });
    for (const e of edges.values()) if (e.n === 1) { const A = V[e.a], B = V[e.b]; const t = [B[0]-A[0], B[1]-A[1], B[2]-A[2]]; const m = [t[1]*e.u[2]-t[2]*e.u[1], t[2]*e.u[0]-t[0]*e.u[2], t[0]*e.u[1]-t[1]*e.u[0]]; const L = Math.hypot(...m) || 1e-12; const u = m.map(x => x / L); const d = -(u[0]*A[0]+u[1]*A[1]+u[2]*A[2]); addPlane(Q[e.a], u, d, L * 20); addPlane(Q[e.b], u, d, L * 20); }
    const err = (q, p) => { const [x, y, z] = p; return q[0]*x*x + 2*q[1]*x*y + 2*q[2]*x*z + 2*q[3]*x + q[4]*y*y + 2*q[5]*y*z + 2*q[6]*y + q[7]*z*z + 2*q[8]*z + q[9]; };
    const ver = new Int32Array(V.length), heap = [];
    const push = it => { heap.push(it); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].c <= it.c) break; heap[i] = heap[p]; i = p; } heap[i] = it; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2*i+1; if (c >= heap.length) break; if (c+1 < heap.length && heap[c+1].c < heap[c].c) c++; if (heap[c].c >= last.c) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    const cand = (a, b) => { const q = Q[a].map((x, i) => x + Q[b][i]); const A = V[a], B = V[b]; let best, c = Infinity; for (const p of [A, B, [(A[0]+B[0])/2, (A[1]+B[1])/2, (A[2]+B[2])/2]]) { const e = err(q, p); if (e < c) { c = e; best = p; } } push({ a, b, p: best, c, va: ver[a], vb: ver[b] }); };
    for (const e of edges.values()) cand(e.a, e.b);
    while (alive > target && heap.length) { const it = pop(); const { a, b, p } = it; if (ver[a] !== it.va || ver[b] !== it.vb || ver[a] < 0 || ver[b] < 0) continue;
      let flip = false; for (const v of [a, b]) { for (const fi of VF[v]) { const f = F[fi]; if (!f || (f.includes(a) && f.includes(b))) continue; const o = nrm(V[f[0]], V[f[1]], V[f[2]]); const nw = f.map(x => x === v ? p : V[x]); const n = nrm(...nw); if (o[0]*n[0]+o[1]*n[1]+o[2]*n[2] <= 0) { flip = true; break; } } if (flip) break; } if (flip) continue;
      V[a] = p; for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i];
      for (const fi of VF[b]) { const f = F[fi]; if (!f) continue; if (f.includes(a)) { F[fi] = null; alive--; } else { f[f.indexOf(b)] = a; VF[a].push(fi); } }
      VF[a] = VF[a].filter(fi => F[fi]); VF[b] = []; ver[b] = -1; ver[a]++;
      const nb = new Set(); for (const fi of VF[a]) for (const x of F[fi]) if (x !== a) nb.add(x); for (const x of nb) cand(a, x); }
    F = F.filter(Boolean);
  }
  const re = new Map(), op = [], oi = []; for (const f of F) for (const v of f) { let n = re.get(v); if (n === undefined) { n = re.size; re.set(v, n); op.push(...V[v]); } oi.push(n); }
  return { pos: op, tri: oi };
};
