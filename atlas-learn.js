/* HD Atlas Anatomy — learning layer: structure notes, guided tours, quizzes and #s= deep links.
   Uses window.__atlas (exposed by anatomy.html) and models/atlas/learn.json. */
(function () {
  'use strict';
  const A = window.__atlas; if (!A) return;
  const $ = s => document.querySelector(s), esc = A.esc;
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const SYS = { s: 'skeleton', m: 'muscles', t: 'ligaments', a: 'arteries', v: 'veins', n: 'nerves', l: 'lymph' };

  /* teaching entry -> names of the atlas meshes it covers  (order matters: first match wins for a mesh) */
  const M = {
    skull: ['s', /frontal bone|parietal bone|occipital bone|temporal bone|sphenoid|ethmoid|mandible|maxilla|zygomatic|nasal bone|lacrimal bone|palatine bone|vomer/i],
    cervical: ['s', /^(atlas|axis)\b|vertebra c\d/i], thoracic: ['s', /vertebra t\d/i], lumbar: ['s', /vertebra l\d/i], sacrum: ['s', /sacrum|coccyx/i],
    ribcage: ['s', /\brib\b|sternum|costal cartilage/i], clavicle: ['s', /^clavicle$/i], scapula: ['s', /^scapula$/i], humerus: ['s', /^humerus$/i], radius: ['s', /^radius$/i], ulna: ['s', /^ulna$/i],
    scaphoid: ['s', /^scaphoid/i], lunate: ['s', /^lunate/i], triquetrum: ['s', /^triquetr/i], pisiform: ['s', /^pisiform/i], trapezium: ['s', /^trapezium/i], trapezoid: ['s', /^trapezoid/i], capitate: ['s', /^capitate/i], hamate: ['s', /^hamate/i],
    hand: ['s', /metacarpal|phalanx.*(hand|finger of hand)/i], pelvis: ['s', /hip bone|coxal/i], femur: ['s', /^femur$/i], patella: ['s', /^patella$/i], tibia: ['s', /^tibia$/i], fibula: ['s', /^fibula$/i],
    calcaneus: ['s', /^calcaneus/i], talus: ['s', /^talus/i], navicular: ['s', /^navicular/i], cuboid: ['s', /^cuboid/i], cuneiforms: ['s', /cuneiform/i], foot: ['s', /metatarsal|phalanx.*foot/i],
    deltoid: ['m', /deltoid/i], biceps: ['m', /biceps brachii/i], triceps: ['m', /triceps brachii/i], pectminor: ['m', /pectoralis minor/i], pectoralis: ['m', /pectoralis major/i], latissimus: ['m', /latissimus/i], trapezius: ['m', /trapezius/i],
    gluteusmax: ['m', /gluteus maximus/i], gluteusmed: ['m', /gluteus medius/i], quadriceps: ['m', /rectus femoris|vastus/i], hamstrings: ['m', /biceps femoris|semitendinosus|semimembranosus/i], gastroc: ['m', /gastrocnemius|soleus/i],
    tibant: ['m', /tibialis anterior/i], rectusabd: ['m', /rectus abdominis/i], scm: ['m', /sternocleidomastoid/i], supraspinatus: ['m', /supraspinatus/i], infraspinatus: ['m', /infraspinatus/i], subscapularis: ['m', /subscapularis/i],
    teresminor: ['m', /teres minor/i], teresmajor: ['m', /teres major/i], brachioradialis: ['m', /brachioradialis/i], flexorgroup: ['m', /flexor carpi|palmaris longus|pronator teres|flexor digitorum superficialis/i],
    extensorgroup: ['m', /extensor carpi|extensor digitorum(?! longus| brevis)|extensor digiti/i], serratusposterior: ['m', /serratus posterior/i], serratus: ['m', /serratus anterior/i], erectorspinae: ['m', /iliocostalis|longissimus|\bspinalis/i],
    psoas: ['m', /psoas|iliacus/i], tfl: ['m', /tensor fasciae/i], adductors: ['m', /adductor (longus|brevis|magnus|minimus)|gracilis|pectineus/i], sartorius: ['m', /sartorius/i], tibpost: ['m', /tibialis posterior/i], peroneals: ['m', /fibularis|peroneus/i],
    hiprotators: ['m', /piriformis|gemellus|obturator internus|obturator externus|quadratus femoris/i], rhomboids: ['m', /rhomboid/i], scalenes: ['m', /scalen/i], popliteus: ['m', /popliteus/i], plantaris: ['m', /plantaris/i],
    antextensors: ['m', /extensor digitorum longus|extensor hallucis longus/i], deepflexors: ['m', /flexor digitorum longus|flexor hallucis longus/i], splenius: ['m', /splenius/i], semispinalis: ['m', /semispinalis/i], extoblique: ['m', /external (abdominal )?oblique/i],
    subclavius: ['m', /^subclavius/i], infrahyoid: ['m', /sternohyoid|sternothyroid|thyrohyoid|omohyoid/i], levatorscap: ['m', /levator scapulae/i], suboccipital: ['m', /obliquus capitis|rectus (capitis )?posterior/i], deepneckflex: ['m', /longus colli|longus capitis/i],
    deeprotators: ['m', /multifidus|rotatores/i], pelvicfloor: ['m', /levator ani|pubococcygeus|iliococcygeus|puborectalis/i], transvthoracis: ['m', /transversus thoracis/i],
    achilles: ['m', /calcaneal tendon/i], itband: ['t', /iliotibial/i], iom_forearm: ['t', /interosseous membrane of forearm/i], iom_leg: ['t', /interosseous membrane of leg/i], flexret_wrist: ['t', /flexor retinaculum/i], extret_wrist: ['t', /extensor retinaculum/i], plantar_lig: ['t', /long plantar ligament/i], patellar_lig: ['t', /patellar ligament/i],
    aorta: ['a', /aorta|aortic arch/i], carotid: ['a', /common carotid/i], ext_carotid: ['a', /external carotid/i], subclav_art: ['a', /subclavian artery|axillary artery|^brachial artery/i], radial_art: ['a', /^radial artery|^ulnar artery/i], profunda_brachii: ['a', /deep brachial|profunda brachii/i], circumflex_hum: ['a', /circumflex humeral/i],
    femoral_art: ['a', /^femoral artery|popliteal artery/i], profunda_femoris: ['a', /deep femoral|profunda femoris|circumflex femoral/i], tibial_art: ['a', /tibial artery/i], dorsalis_pedis: ['a', /dorsalis pedis|dorsal artery of foot/i], peroneal_art: ['a', /fibular artery|peroneal artery/i], internal_iliac: ['a', /internal iliac/i], vertebral_art: ['a', /vertebral artery/i],
    venacava: ['v', /vena cava/i], jugular: ['v', /internal jugular/i], ext_jugular: ['v', /external jugular/i], cephalic: ['v', /cephalic vein|basilic/i], femoral_v: ['v', /femoral vein|popliteal vein/i], small_saphenous: ['v', /small saphenous/i], saphenous: ['v', /great saphenous/i], azygos: ['v', /azygos/i], brachiocephalic_v: ['v', /brachiocephalic|subclavian vein/i], calfpump: ['v', /tibial vein|fibular vein/i],
    brachplex: ['n', /brachial plexus/i], antinterosseous: ['n', /anterior interosseous/i], post_interosseous: ['n', /posterior interosseous/i], median: ['n', /median nerve/i], ulnar: ['n', /ulnar nerve/i], musculocutaneous: ['n', /musculocutaneous/i], axillary_n: ['n', /axillary nerve/i], radial: ['n', /radial nerve/i],
    saphenous_n: ['n', /saphenous nerve/i], femoral_n: ['n', /^femoral nerve|of femoral nerve/i], sciatic: ['n', /sciatic nerve/i], deep_peroneal: ['n', /deep (fibular|peroneal)|superficial (fibular|peroneal)/i], peroneal: ['n', /common (fibular|peroneal)|^tibial nerve/i], spinalcord: ['n', /spinal cord|cauda equina|segments/i],
    suprascapular: ['n', /suprascapular/i], longthoracic: ['n', /long thoracic/i], dorsalscapular: ['n', /dorsal scapular/i], thoracodorsal: ['n', /thoracodorsal/i], obturator_n: ['n', /obturator nerve/i], lfcn: ['n', /lateral (femoral cutaneous|cutaneous nerve of thigh)/i], sup_gluteal: ['n', /superior gluteal/i], infgluteal: ['n', /inferior gluteal/i],
    sural: ['n', /sural nerve/i], intercostal: ['n', /intercostal nerve/i], phrenic: ['n', /phrenic/i], iliohypogastric: ['n', /iliohypogastric|ilio-?inguinal/i], pudendal: ['n', /pudendal/i], plantarnerves: ['n', /plantar nerve/i], occipital_n: ['n', /greater occipital/i], pectoral_n: ['n', /pectoral nerve/i],
    axillary_ln: ['l', /axillary node/i], inguinal_ln: ['l', /inguinal/i], popliteal_ln: ['l', /popliteal/i], epitrochlear_ln: ['l', /cubital|epitrochlear/i], supraclav_ln: ['l', /supraclavicular/i], parasternal_ln: ['l', /parasternal/i], intercostal_ln: ['l', /intercostal|diaphragmatic/i], cervical_ln: ['l', /cervical|jugular|submental|submandibular/i], paraaortic_ln: ['l', /aortic|caval|iliac/i], mediastinal_ln: ['l', /mediastinal|tracheal|bronch|hilar/i]
  };

  let DATA = null, REGIONS = {};
  const ready = Promise.all([fetch('models/atlas/learn.json').then(r => r.json()), fetch('anatomy-regions.json').then(r => r.json()).catch(() => ({}))]).then(([d, r]) => { DATA = d; REGIONS = r; });
  const entryOf = p => { const sys = p.sys === 'attach' ? 'muscles' : p.sys; for (const [id, [s, rx]] of Object.entries(M)) if (SYS[s] === sys && rx.test(p.n)) return id; return null; };
  const partsOf = (id, side) => { const m = M[id]; if (!m) return []; const all = A.parts.filter(p => p.sys === SYS[m[0]] && m[1].test(p.n) && entryOf(p) === id); const s = side ? all.filter(p => !p.s || p.s === side) : all; return s.length ? s : all; };
  const load = id => M[id] ? A.loadSystem(SYS[M[id][0]]) : Promise.resolve();

  /* ── notes shown in the info card ── */
  A.notes = p => {
    if (!DATA) return '';
    const id = entryOf(p), d = id && DATA.structures[id]; if (!d) return '';
    const rows = d.detail ? Object.entries(d.detail).map(([k, v]) => `<dt>${esc(k.replace(/_/g, ' '))}</dt><dd>${esc(v)}</dd>`).join('') : '';
    const clin = (d.clinical || []).map(c => `<h4>${esc(c.t)}</h4><p>${esc(c.d)}</p>`).join('');
    const guide = REGIONS[id] ? `<p><a href="${esc(REGIONS[id].file)}" target="_top">Read the ${esc(REGIONS[id].title)} guide</a></p>` : '';
    return `<div class="notes"><h4>About ${esc(d.name)}</h4><p>${esc(d.overview || '')}</p>${rows ? '<dl>' + rows + '</dl>' : ''}${clin}${guide}</div>`;
  };
  A.markNote = (bone, label) => {
    if (!DATA) return ''; const d = DATA.structures[entryOf({ sys: 'skeleton', n: bone })]; if (!d) return '';
    const key = s => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/ of .*$/, '').trim();
    const m = (d.marks || []).find(x => key(x[0]) === key(label)); return m ? m[1] : '';
  };

  /* ── panel ── */
  const panel = $('#learn'); let tab = 'tours', tour = null, step = 0, quiz = null;
  function open(t) { tab = t || tab; panel.style.display = 'block'; document.body.classList.add('learning'); A.resize(); render(); }
  function close() { panel.style.display = 'none'; document.body.classList.remove('learning'); A.resize(); endQuiz(); tour = null; A.highlight([]); A.restore(); }
  $('#bLearn').onclick = () => panel.style.display === 'block' && tab === 'tours' ? close() : open('tours');
  $('#bQuiz').onclick = () => panel.style.display === 'block' && tab === 'quiz' ? close() : open('quiz');
  const head = () => `<div class="lhead"><button data-t="tours" class="${tab === 'tours' ? 'on' : ''}">Guided tours</button><button data-t="quiz" class="${tab === 'quiz' ? 'on' : ''}">Quiz</button><button data-x="1" aria-label="Close">✕</button></div>`;
  function render() {
    if (!DATA) { panel.innerHTML = head() + '<p>Loading…</p>'; ready.then(render); return; }
    if (tab === 'tours') {
      if (!tour) panel.innerHTML = head() + DATA.tours.map((t, i) => `<button class="card" data-tour="${i}"><b>${esc(t.t)}</b><span>${esc(t.d)} · ${t.steps.length} stops</span></button>`).join('');
      else { const s = tour.steps[step]; panel.innerHTML = head() + `<small>${esc(tour.t)} · ${step + 1} of ${tour.steps.length}</small><h3>${esc(s[0])}</h3><p>${esc(s[2])}</p><div class="pills"><button data-go="-1" ${step ? '' : 'disabled'}>Back</button><button data-go="1">${step + 1 < tour.steps.length ? 'Next' : 'Finish'}</button><button data-go="0">All tours</button></div>`; }
    } else quizView();
  }
  async function showStep() {
    const s = tour.steps[step], m = /^(.*?)(?:_([lr]))?$/.exec(s[1]); const id = M[s[1]] ? s[1] : m[1], side = M[s[1]] ? '' : m[2];
    render(); await load(id); A.restore(); A.select(null);
    for (const sys of ['muscles', 'ligaments', 'arteries', 'veins', 'nerves', 'lymph']) A.setSystem(sys, tour.layers.includes(sys === 'ligaments' ? 'tendons' : sys === 'lymph' ? 'lymph' : sys));
    A.setSystem('skeleton', true); A.setSystem(SYS[M[id] ? M[id][0] : 's'], true);
    const ps = partsOf(id, side); if (!ps.length) return;
    // muscles in front would hide a nerve or vessel: ghost them
    A.ghost('muscles', ['nerves', 'arteries', 'veins'].includes(ps[0].sys) ? .15 : 1);
    if (ps[0].sys === 'muscles') A.isolate([...ps, ...A.parts.filter(p => p.sys !== 'muscles')]);   // deep muscles are covered by others
    A.highlight(ps); A.frame(ps, 3);
  }

  /* ── quiz ── */
  const MODES = [
    ['name-m', 'Name the muscle', 'A muscle is highlighted on the skeleton.'], ['name-s', 'Name the bone', 'Pick the highlighted bone.'],
    ['mark', 'Bone markings', 'Tuberosities, fossae, grooves and crests.'], ['name-n', 'Name the nerve', 'Peripheral nerves.'], ['name-a', 'Name the artery', 'Main arteries.'],
    ['find', 'Find it', 'Tap the named muscle on the body.'], ['facts', 'Nerve supply & actions', 'Muscle knowledge questions.']];
  const best = m => +(ls.get('atlas_best_' + m) || 0);
  const major = sysLetter => Object.keys(M).filter(id => M[id][0] === sysLetter && DATA.structures[id] && partsOf(id, 'r').length);
  async function startQuiz(mode) {
    const sys = { 'name-m': 'm', 'name-s': 's', mark: 's', 'name-n': 'n', 'name-a': 'a', find: 'm', facts: 'm' }[mode];
    panel.innerHTML = head() + '<p>Loading the models…</p>'; A.select(null); A.highlight([]);
    await A.loadSystem('skeleton'); await A.loadSystem(SYS[sys]); await A.marksReady;
    let qs = [];
    if (mode === 'mark') {
      const bones = A.parts.filter(p => p.sys === 'skeleton' && p.s !== 'l' && (A.marks()[p.n + '|' + p.s] || []).length >= 4);
      for (const b of shuffle(bones)) { const list = A.marks()[b.n + '|' + b.s], m = list[Math.random() * list.length | 0]; qs.push({ bone: b, m, a: m[0], opts: [m[0], ...shuffle(list.filter(x => x[0] !== m[0]).map(x => x[0])).slice(0, 3)] }); if (qs.length === 10) break; }
    } else if (mode === 'facts') {
      const ids = major('m').filter(id => DATA.structures[id].detail);
      for (const id of shuffle(ids.slice())) {
        const d = DATA.structures[id].detail, keys = ['Nerve', 'Action', 'Insertion', 'Origin'].filter(k => d[k]); if (!keys.length) continue;
        const k = keys[Math.random() * Math.min(2, keys.length) | 0], others = [...new Set(ids.map(i => DATA.structures[i].detail[k]).filter(v => v && v !== d[k]))];
        qs.push({ id, text: `${k === 'Nerve' ? 'Nerve supply' : k === 'Action' ? 'Main action' : k} of ${DATA.structures[id].name}?`, a: d[k], opts: [d[k], ...shuffle(others).slice(0, 3)] }); if (qs.length === 10) break;
      }
    } else {
      const ids = major(sys);
      for (const id of shuffle(ids.slice()).slice(0, 10)) qs.push({ id, a: DATA.structures[id].name, opts: [DATA.structures[id].name, ...shuffle(ids.filter(x => x !== id)).slice(0, 3).map(x => DATA.structures[x].name)] });
    }
    qs.forEach(q => shuffle(q.opts));
    quiz = { mode, qs, i: 0, score: 0, done: false }; showQ();
  }
  function showQ() {
    const q = quiz.qs[quiz.i]; quiz.done = false; A.restore(); A.select(null);
    A.setLabels(false);
    for (const s of ['muscles', 'attach', 'ligaments', 'arteries', 'veins', 'nerves', 'lymph']) A.setSystem(s, false);
    A.setSystem('skeleton', true);
    if (quiz.mode === 'mark') { A.isolate([q.bone]); A.highlight([]); A.frame([q.bone], 1.25); A.dot([q.m[1], q.m[2], q.m[3]], q.bone); }
    else if (quiz.mode === 'find') { A.setSystem('muscles', true); A.highlight([]); A.view([0, 92, 0], 370, [0, .05, 1]); }
    else { const ps = partsOf(q.id, 'r'); A.setSystem(ps[0].sys, true); A.isolate([...ps, ...A.parts.filter(p => p.sys === 'skeleton')]); A.highlight(ps); A.frame(ps, ps[0].sys === 'skeleton' ? 2 : 2.6); }
    quizView();
    if (quiz.mode === 'find') A.intercept = p => {
      if (quiz.done) return true; if (!p) return true;
      const hit = entryOf(p); answer(hit === q.id, null, hit ? DATA.structures[hit].name : p.n); return true;
    };
  }
  function answer(ok, btn, picked) {
    const q = quiz.qs[quiz.i]; quiz.done = true; if (ok) quiz.score++;
    if (quiz.mode === 'find' || quiz.mode === 'facts') { const ps = partsOf(q.id, 'r'); A.setSystem('muscles', true); A.highlight(ps); A.frame(ps, 2.6); A.ghost('muscles', 1); }
    panel.querySelectorAll('[data-o]').forEach(b => { b.disabled = true; if (q.opts[+b.dataset.o] === q.a) b.classList.add('ok'); });
    if (btn && !ok) btn.classList.add('no');
    const note = quiz.mode === 'mark' ? A.markNote(q.bone.n, q.a) : q.id && DATA.structures[q.id].detail ? Object.entries(DATA.structures[q.id].detail).filter(([k]) => /Nerve|Action/.test(k)).map(([k, v]) => k + ': ' + v).join(' · ') : (q.id ? DATA.structures[q.id].overview || '' : '');
    $('#fb').innerHTML = `<p class="${ok ? 'good' : 'bad'}">${ok ? '✓ Correct' : '✗ ' + (picked ? 'That is ' + esc(picked) + '. ' : '') + 'Answer: ' + esc(quiz.mode === 'find' ? DATA.structures[q.id].name : q.a)}</p><p>${esc(note)}</p><div class="pills"><button data-next="1">${quiz.i + 1 < quiz.qs.length ? 'Next' : 'See score'}</button></div>`;
    panel.scrollTop = panel.scrollHeight;
  }
  function quizView() {
    if (!quiz) { panel.innerHTML = head() + MODES.map(([k, t, d]) => `<button class="card" data-mode="${k}"><b>${t}</b><span>${d} · 10 questions${best(k) ? ' · best ' + best(k) + '/10' : ''}</span></button>`).join(''); return; }
    if (quiz.i >= quiz.qs.length) { if (quiz.score > best(quiz.mode)) ls.set('atlas_best_' + quiz.mode, quiz.score); panel.innerHTML = head() + `<h3>You scored ${quiz.score} / ${quiz.qs.length}</h3><div class="pills"><button data-mode="${quiz.mode}">Try again</button><button data-menu="1">Other quizzes</button></div>`; return; }
    const q = quiz.qs[quiz.i];
    const text = quiz.mode === 'find' ? 'Tap: ' + DATA.structures[q.id].name : quiz.mode === 'facts' ? q.text : quiz.mode === 'mark' ? 'Which marking on the ' + q.bone.n.toLowerCase() + ' is at the gold dot?' : 'Name the highlighted structure.';
    panel.innerHTML = head() + `<small>Question ${quiz.i + 1} of ${quiz.qs.length} · score ${quiz.score}</small><h3>${esc(text)}</h3>${quiz.mode === 'find' ? '<div class="pills"><button data-skip="1">Show me</button></div>' : q.opts.map((o, i) => `<button class="opt" data-o="${i}">${esc(o)}</button>`).join('')}<div id="fb"></div>`;
  }
  function endQuiz() { if (!quiz) return; quiz = null; A.intercept = null; A.dot(null); A.setLabels(true); A.restore(); }

  panel.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.x) return close();
    if (d.t) { if (d.t !== tab) { endQuiz(); tour = null; A.highlight([]); A.restore(); } tab = d.t; return render(); }
    if (d.tour) { tour = DATA.tours[+d.tour]; step = 0; return showStep(); }
    if (d.go !== undefined) { const g = +d.go; if (!g || step + g >= tour.steps.length) { tour = null; A.highlight([]); A.restore(); return render(); } step = Math.max(0, step + g); return showStep(); }
    if (d.mode) { endQuiz(); return startQuiz(d.mode); }
    if (d.menu) { endQuiz(); return render(); }
    if (d.o !== undefined && !quiz.done) { const q = quiz.qs[quiz.i]; return answer(q.opts[+d.o] === q.a, b); }
    if (d.skip && !quiz.done) return answer(false, null, '');
    if (d.next) { quiz.i++; A.dot(null); A.highlight([]); if (quiz.i < quiz.qs.length) return showQ(); A.intercept = null; A.restore(); return quizView(); }
  });

  /* ── links like anatomy.html#s=biceps_l from the study guides ── */
  async function deepLink() {
    const m = /[#&?]s=([a-z0-9_]+)/i.exec(location.hash + location.search); if (!m) return;
    await ready;
    let id = m[1], side = ''; if (!M[id]) { const s = /^(.*)_([lr])$/.exec(id); if (s) { id = s[1]; side = s[2]; } }
    const ALIAS = { biceps_tendon: 'biceps', triceps_tendon: 'triceps', supraspinatus_tendon: 'supraspinatus', quad_tendon: 'quadriceps' };
    const wanted = id; id = ALIAS[id] || id;
    if (M[id]) { await load(id); await A.loadSystem('skeleton'); }
    const ps = partsOf(id, side);
    if (!ps.length) {   // taught in the guides but not modelled: show the notes instead
      const d = DATA.structures[wanted]; if (!d) return;
      const box = $('#info'); box.innerHTML = '<h2>' + esc(d.name) + '</h2><p class="bad">This structure is not in the 3D model.</p><div class="notes"><p>' + esc(d.overview || '') + '</p></div>'; box.style.display = 'block'; return;
    }
    A.setSystem(ps[0].sys, true); if (ps[0].sys !== 'muscles') A.setSystem('muscles', false);
    A.select(ps[0]); A.highlight(ps); A.frame(ps);
  }
  addEventListener('hashchange', deepLink); deepLink();
  window.__atlasLearn = { M, partsOf, entryOf, ready };
})();
