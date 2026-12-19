/* Home page hero: the atlas skeleton, which waves when the page has loaded (and again when pointed at). */
(function () {
  'use strict';
  const box = document.getElementById('heroSkel'); if (!box) return;
  const wide = matchMedia('(min-width:901px)'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let started = false;
  const script = src => new Promise((ok, no) => { if (window.THREE) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  function begin() {
    if (started || !wide.matches) return; started = true;            // hidden on small screens, so nothing is downloaded there
    Promise.all([fetch('models/atlas/hero.bin').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
      script('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js')]).then(([buf]) => run(buf)).catch(e => { console.warn('hero skeleton unavailable', e); box.style.display = 'none'; });
  }
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin);
  wide.addEventListener('change', begin);

  const NOISE = `
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  function boneMaterial() {   // same grainy bone as the atlas
    const m = new THREE.MeshStandardMaterial({ color: 0x4a361d, roughness: .84, side: THREE.DoubleSide }); m.extensions = { derivatives: true };
    m.onBeforeCompile = s => {
      s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
      s.fragmentShader = 'varying vec3 vP;\n' + NOISE + '\n' + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float far=clamp(1.7-length(fwidth(vP))*2.2,0.,1.), sp=n3(vP.zxy*2.6+11.), pit=smoothstep(.66,.86,n3(vP.yzx*3.4+5.));
          diffuseColor.rgb*=(.84+.2*n3(vP*.7)+.12*n3(vP*3.))*(1.+far*((sp-.5)*.3-pit*.26));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {float h=(n3(vP*2.2)-.5)*.16*clamp(1.6-length(fwidth(vP))*3.,0.,1.); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
           float det=dot(sx,r1); normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}`);
    };
    return m;
  }

  function run(buf) {
    const jl = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), base = 4 + jl;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .98;
    box.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 10, 2000);
    scene.add(new THREE.HemisphereLight(0xeef4ff, 0x33241c, .8));
    const light = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); };
    light(0xfff1e0, 1.1, .6, .7, 1); light(0x9db8ff, .7, -.8, .3, -1); light(0xffffff, .3, -1, -.2, .6);

    const geo = {}; for (const p of meta) {
      const q = new Uint16Array(buf, base + p.v, p.nv * 3), pos = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) pos[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
      const g = geo[p.n] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, base + p.i, p.ni), 1)); g.computeVertexNormals();
    }
    // joint centres: the two ends of the humerus
    const a = geo.upper.attributes.position.array; let top = -1e9, bot = 1e9; for (let i = 1; i < a.length; i += 3) { top = Math.max(top, a[i]); bot = Math.min(bot, a[i]); }
    const centre = keep => { const c = new THREE.Vector3(); let n = 0; for (let i = 0; i < a.length; i += 3) if (keep(a[i + 1])) { c.add(new THREE.Vector3(a[i], a[i + 1], a[i + 2])); n++; } return c.divideScalar(n); };
    const shoulder = centre(y => y > top - 3), elbow = centre(y => y < bot + 2.5);

    const bone = boneMaterial(), cart = new THREE.MeshStandardMaterial({ color: 0x716d54, roughness: .5, side: THREE.DoubleSide });
    const figure = new THREE.Group(); scene.add(figure);
    figure.add(new THREE.Mesh(geo.body, bone), new THREE.Mesh(geo.cart, cart));
    const upper = new THREE.Group(); upper.position.copy(shoulder); figure.add(upper);
    const um = new THREE.Mesh(geo.upper, bone); um.position.copy(shoulder).negate(); upper.add(um);
    const fore = new THREE.Group(); fore.position.copy(elbow).sub(shoulder); upper.add(fore);
    const fm = new THREE.Mesh(geo.fore, bone); fm.position.copy(elbow).negate(); fore.add(fm);

    function size() {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h); camera.aspect = w / h;
      const half = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(196 / 2 / half, 112 / 2 / half / camera.aspect);   // fits the body and the raised arm
      camera.position.set(-6, 95, dist); camera.lookAt(-6, 92, 0); camera.updateProjectionMatrix();
    }
    size(); new ResizeObserver(size).observe(box);

    const D = Math.PI / 180, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), LEN = 4.6;
    let waveAt = performance.now() + 500, visible = true, last = 0;
    new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(box);
    box.addEventListener('pointerenter', () => { const now = performance.now(); if (now > waveAt + LEN * 1000) waveAt = now; });
    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible || document.hidden || now - last < 30) return; last = now;
      const t = still ? -1 : (now - waveAt) / 1000;
      const up = t < 0 ? 0 : ease(t / .9) * ease((LEN - t) / .9);                 // raise, hold, lower
      upper.rotation.z = -92 * D * up; upper.rotation.x = -8 * D * up;
      fore.rotation.z = (-82 + (t > .8 && t < 3.8 ? Math.sin((t - .8) * 7.4) * 27 * ease((t - .8) * 3) * ease((3.8 - t) * 3) : 0)) * D * up;
      figure.rotation.y = still ? -.12 : -.12 + Math.sin(now / 2600) * .16;
      figure.position.y = still ? 0 : Math.sin(now / 900) * .35;
      renderer.render(scene, camera);
      box.classList.add('ready');
    }
    requestAnimationFrame(frame);
    window.__heroSkel = { wave: () => { waveAt = performance.now(); }, at: s => { waveAt = performance.now() - s * 1000; } };
  }
})();
