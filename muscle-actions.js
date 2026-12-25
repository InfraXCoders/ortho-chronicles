/* HD Atlas Anatomy — Muscle Actions.
   Isolate any muscle (all its heads) and watch it perform its action: the bones it moves
   rotate about the joint, the muscle shortens and bulges, and a card explains the movement.
   Uses window.__atlas from anatomy.html. Body frame: +x = the person's left, +y up, +z front. */
(function () {
  'use strict';
  const A = window.__atlas; if (!A || !window.THREE) return;
  const T = THREE, $ = s => document.querySelector(s);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const ANT = V(0, 0, 1), UP = V(0, 1, 0), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const LAT = s => V(s === 'l' ? 1 : -1, 0, 0), MED = s => V(s === 'l' ? -1 : 1, 0, 0);

  /* ── skeleton segments that move with each joint ── */
  const HAND = /carpal|metacarpal|of hand|^(Capitate|Hamate|Lunate|Pisiform|Scaphoid|Trapezium|Trapezoid|Triquetrum)/i;
  const FOOT = /of foot|^(Talus|Calcaneus|Navicular|Cuboid)|cuneiform|metatarsal/i;
  const SKULL = /^(Parietal|Frontal|Occipital|Sphenoid|Temporal|Ethmoid|Nasal bone|Lacrimal|Maxilla|Palatine|Zygomatic|Mandible|Vomer|Hyoid|Inferior nasal|Atlas|Axis|Malleus|Incus|Stapes|Thyroid|Cricoid|Arytenoid|Corniculate|Major alar|Lateral process|Nasal septal|Upper |Lower |Sinus|Posterior cells|Middle cells|Anterior cells|Vertebra C[3-6])/i;
  const LEG = /^(Femur|Patella|Tibia|Fibula|Hip bone|Sacrum|Coccyx|Vertebra L5)/i;
  const own = (p, s) => !p.s || p.s === s;
  const SEG = {
    sh: (p, s) => own(p, s) && (/^(Humerus|Radius|Ulna)/.test(p.n) || HAND.test(p.n)),
    el: (p, s) => own(p, s) && (/^(Radius|Ulna)/.test(p.n) || HAND.test(p.n)),
    fa: (p, s) => own(p, s) && (/^Radius/.test(p.n) || HAND.test(p.n)),
    wr: (p, s) => own(p, s) && HAND.test(p.n),
    fi: (p, s) => own(p, s) && /phalanx/i.test(p.n) && /of hand/i.test(p.n) && !/first finger/i.test(p.n),
    hip: (p, s) => own(p, s) && (/^(Femur|Patella|Tibia|Fibula)/.test(p.n) || FOOT.test(p.n)),
    kn: (p, s) => own(p, s) && (/^(Patella|Tibia|Fibula)/.test(p.n) || FOOT.test(p.n)),
    an: (p, s) => own(p, s) && FOOT.test(p.n),
    ne: p => SKULL.test(p.n),
    jaw: p => /^(Mandible|Lower )/.test(p.n),
    tr: p => !LEG.test(p.n) && !FOOT.test(p.n) && !/^(Femur|Patella|Tibia|Fibula)/.test(p.n),
    sc: (p, s) => own(p, s) && (/^(Scapula|Clavicle|Humerus|Radius|Ulna)/.test(p.n) || HAND.test(p.n))
  };

  /* ── geometry helpers (original, un-moved vertex positions) ── */
  const parts = () => A.parts;
  const skel = (re, s) => parts().filter(p => p.sys === 'skeleton' && re.test(p.n) && (!s || !p.s || p.s === s));
  function verts(list, pred) {
    const out = [], v = V(0, 0, 0);
    list.forEach(p => { const a = p.mesh.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (!pred || pred(v)) out.push(v.clone()); } });
    return out;
  }
  const box = list => { const b = new T.Box3(); list.forEach(p => { p.mesh.geometry.computeBoundingBox(); b.union(p.mesh.geometry.boundingBox); }); return b; };
  const avg = vs => { const c = V(0, 0, 0); vs.forEach(v => c.add(v)); return vs.length ? c.multiplyScalar(1 / vs.length) : c; };
  const endAvg = (list, top, d) => { const b = box(list), y = top ? b.max.y - d : b.min.y + d; return avg(verts(list, v => top ? v.y > y : v.y < y)); };

  /* ── joint centres, found from the bones themselves ── */
  const C = {
    sh: s => endAvg(skel(/^Humerus/, s), true, 4),
    el: s => endAvg(skel(/^Humerus/, s), false, 3),
    wr: s => endAvg(skel(/^(Radius|Ulna)/, s), false, 2),
    hip: s => { const f = skel(/^Femur/, s), b = box(f), mx = (b.min.x + b.max.x) / 2, med = s === 'r' ? (v => v.x > mx) : (v => v.x < mx); return avg(verts(f, v => v.y > b.max.y - 6 && med(v))); },
    kn: s => endAvg(skel(/^Femur/, s), false, 3),
    an: s => box(skel(/^Talus/, s)).getCenter(V(0, 0, 0)),
    ne: () => box(skel(/^Vertebra C7/)).getCenter(V(0, 0, 0)),
    tr: () => box(skel(/^Vertebra L5/)).getCenter(V(0, 0, 0)),
    jaw: () => { const m = skel(/^Mandible/), b = box(m); return avg(verts(m, v => v.y > b.max.y - 1.2 && v.z < b.min.z + (b.max.z - b.min.z) * .45)); },
    fi: s => { const ph = skel(/Proximal phalanx.*of hand/, s).filter(p => !/first/i.test(p.n)), b = box(ph), c = b.getCenter(V(0, 0, 0)); return V(c.x, b.max.y, c.z); }
  };
  const TIP = {
    sh: s => C.el(s), el: s => C.wr(s), wr: s => { const b = box(skel(HAND, s)); const c = b.getCenter(V(0, 0, 0)); return V(c.x, b.min.y, c.z); },
    fi: s => { const b = box(skel(/Distal phalanx.*of hand/, s).filter(p => !/first/i.test(p.n))); const c = b.getCenter(V(0, 0, 0)); return V(c.x, b.min.y, c.z); },
    hip: s => C.kn(s), kn: s => C.an(s),
    an: s => { const b = box(skel(FOOT, s)); const c = b.getCenter(V(0, 0, 0)); return V(c.x, c.y, b.max.z); },
    ne: () => { const b = box(skel(/^(Parietal|Frontal)/)); const c = b.getCenter(V(0, 0, 0)); return V(c.x, b.max.y, c.z); },
    tr: () => { const b = box(skel(/^Manubrium/)); return b.getCenter(V(0, 0, 0)); },
    jaw: () => { const b = box(skel(/^Mandible/)); const c = b.getCenter(V(0, 0, 0)); return V(c.x, b.min.y, b.max.z); }
  };

  /* ── how each joint moves ── axis = rotation axis; ref = a point/vector used to fix the direction;
        positive angle = flexion / abduction / internal rotation / etc. as named below ── */
  const longAxis = (j, s) => TIP[j](s).clone().sub(C[j](s)).normalize();
  const MODE = {
    sh:  { flex: s => [X, TIP.sh(s).sub(C.sh(s)), ANT], abd: s => [Z, TIP.sh(s).sub(C.sh(s)), LAT(s)], ir: s => [longAxis('sh', s), ANT, MED(s)] },
    el:  { flex: s => [X, TIP.el(s).sub(C.el(s)), ANT] },
    fa:  { sup: s => [longAxis('el', s), ANT, LAT(s)] },
    wr:  { flex: s => [X, TIP.wr(s).sub(C.wr(s)), ANT], dev: s => [Z, TIP.wr(s).sub(C.wr(s)), LAT(s)] },
    fi:  { flex: s => [X, TIP.fi(s).sub(C.fi(s)), ANT] },
    hip: { flex: s => [X, TIP.hip(s).sub(C.hip(s)), ANT], abd: s => [Z, TIP.hip(s).sub(C.hip(s)), LAT(s)], ir: s => [longAxis('hip', s), ANT, MED(s)] },
    kn:  { flex: s => [X, TIP.kn(s).sub(C.kn(s)), V(0, 0, -1)] },
    an:  { df: s => [X, TIP.an(s).sub(C.an(s)), UP], inv: s => [Z, V(0, -1, 0), MED(s)] },
    ne:  { flex: () => [X, TIP.ne().sub(C.ne()), ANT], lat: s => [Z, TIP.ne().sub(C.ne()), LAT(s)], rot: s => [Y, ANT, LAT(s)] },
    tr:  { flex: () => [X, TIP.tr().sub(C.tr()), ANT], lat: s => [Z, TIP.tr().sub(C.tr()), LAT(s)], rot: s => [Y, ANT, LAT(s)] },
    jaw: { open: () => [X, TIP.jaw().sub(C.jaw()), V(0, -1, 0)] }
  };
  const PIVOT = { fa: s => { const c = C.el(s); return endAvg(skel(/^Ulna/, s), true, 3).clone().lerp(c, 0); } };
  const TRANS = { elev: () => V(0, 3, 0), depr: () => V(0, -3, 0), retr: s => MED(s).multiplyScalar(3), prot: s => LAT(s).multiplyScalar(1.5).add(V(0, 0, 3)) };

  /* ── what every muscle does: [name regex, joint, mode, from°, to°, text] (angle > 0 = the mode's name) ── */
  const ACT = [
    [/acromial part of deltoid/, 'sh', 'abd', 0, 80, 'Shoulder abduction (from about 15° to 90°). The supraspinatus starts the movement.'],
    [/clavicular part of deltoid/, 'sh', 'flex', 0, 75, 'Shoulder flexion and internal rotation.'],
    [/scapular spinal part of deltoid/, 'sh', 'flex', 50, -30, 'Shoulder extension and external rotation.'],
    [/supraspinatus/, 'sh', 'abd', 0, 55, 'Initiates shoulder abduction (first 15°) and holds the humeral head in the glenoid.'],
    [/infraspinatus|teres minor/, 'sh', 'ir', 0, -50, 'External (lateral) rotation of the shoulder; steadies the humeral head.'],
    [/subscapularis/, 'sh', 'ir', 0, 55, 'Internal (medial) rotation of the shoulder; the only anterior rotator cuff muscle.'],
    [/teres major|latissimus dorsi/, 'sh', 'flex', 75, -20, 'Shoulder extension, adduction and internal rotation — the "climbing" muscle.'],
    [/clavicular head of pectoralis major/, 'sh', 'flex', 0, 75, 'Shoulder flexion, adduction and internal rotation.'],
    [/pectoralis major/, 'sh', 'abd', 75, 0, 'Adducts and internally rotates the arm; with the clavicular head it flexes the shoulder.'],
    [/coracobrachialis/, 'sh', 'flex', 0, 55, 'Shoulder flexion and adduction.'],
    [/biceps brachii/, 'el', 'flex', 0, 115, 'Elbow flexion and forearm supination. The strongest supinator when the elbow is bent.'],
    [/brachialis/, 'el', 'flex', 0, 115, 'Elbow flexion — the "workhorse" of the elbow in every forearm position.'],
    [/brachioradialis/, 'el', 'flex', 0, 100, 'Elbow flexion, strongest with the forearm in mid-pronation (hammer grip).'],
    [/triceps brachii/, 'el', 'flex', 110, 0, 'Elbow extension. The long head also extends and adducts the shoulder.'],
    [/anconeus/, 'el', 'flex', 90, 0, 'Assists elbow extension and tensions the joint capsule.'],
    [/pronator/, 'fa', 'sup', 80, -10, 'Pronation — turns the palm to face backwards/downwards.'],
    [/supinator/, 'fa', 'sup', -60, 80, 'Supination — turns the palm to face forwards/upwards.'],
    [/flexor carpi radialis|palmaris longus/, 'wr', 'flex', 0, 60, 'Wrist flexion (flexor carpi radialis also deviates the wrist radially).'],
    [/flexor carpi ulnaris/, 'wr', 'flex', 0, 60, 'Wrist flexion and ulnar deviation.'],
    [/extensor carpi radialis/, 'wr', 'flex', 0, -55, 'Wrist extension and radial deviation.'],
    [/extensor carpi ulnaris/, 'wr', 'flex', 0, -55, 'Wrist extension and ulnar deviation.'],
    [/flexor digitorum (superficialis|profundus)/, 'fi', 'flex', 0, 80, 'Flexes the fingers (superficialis: middle joints; profundus: the fingertips too).'],
    [/extensor digitorum$|extensor indicis|extensor digiti minimi/, 'fi', 'flex', 70, 0, 'Extends the fingers at the knuckles and assists wrist extension.'],
    [/iliacus|psoas major/, 'hip', 'flex', 0, 70, 'Hip flexion — the most powerful hip flexor (iliopsoas).'],
    [/rectus femoris/, 'hip', 'flex', 0, 65, 'Hip flexion; the only quadriceps head that crosses the hip (it also extends the knee).'],
    [/sartorius/, 'hip', 'flex', 0, 60, 'Hip flexion, abduction and external rotation; flexes the knee — the "tailor\'s" position.'],
    [/pectineus/, 'hip', 'flex', 0, 55, 'Hip flexion and adduction.'],
    [/gluteus maximus/, 'hip', 'flex', 60, -15, 'Hip extension and external rotation — rising from sitting, climbing stairs.'],
    [/gluteus medius|gluteus minimus/, 'hip', 'abd', 0, 40, 'Hip abduction; stabilises the pelvis in single-leg stance (Trendelenburg).'],
    [/tensor fasciae latae/, 'hip', 'abd', 0, 35, 'Hip abduction, flexion and internal rotation; tensions the iliotibial band.'],
    [/piriformis|gemellus|obturator|quadratus femoris/, 'hip', 'ir', 0, -40, 'External rotation of the hip (deep lateral rotators).'],
    [/adductor (magnus|longus|brevis|minimus)|gracilis/, 'hip', 'abd', 40, 0, 'Hip adduction (adductor magnus also extends the hip; gracilis also flexes the knee).'],
    [/biceps femoris|semimembranosus|semitendinosus/, 'kn', 'flex', 0, 100, 'Knee flexion and hip extension (hamstrings).'],
    [/vastus|quadriceps/, 'kn', 'flex', 90, 0, 'Knee extension — the quadriceps straighten the knee.'],
    [/popliteus/, 'kn', 'flex', 0, 22, '"Unlocks" the knee by internally rotating the tibia on the femur, then flexes it.'],
    [/gastrocnemius|soleus|plantaris|calcaneal tendon/, 'an', 'df', 15, -40, 'Ankle plantarflexion — rising onto the toes, push-off in walking.'],
    [/flexor digitorum longus|flexor hallucis longus/, 'an', 'df', 10, -35, 'Plantarflexion of the ankle and flexion of the toes.'],
    [/tibialis anterior/, 'an', 'df', -20, 25, 'Ankle dorsiflexion and inversion — lifts the foot clear in the swing phase.'],
    [/extensor digitorum longus|extensor hallucis longus|fibularis tertius/, 'an', 'df', -15, 20, 'Dorsiflexion of the ankle and extension of the toes.'],
    [/tibialis posterior/, 'an', 'inv', 0, 25, 'Inversion of the foot; the main dynamic support of the medial arch.'],
    [/fibularis (longus|brevis)/, 'an', 'inv', 20, -15, 'Eversion of the foot; fibularis longus also supports the arches.'],
    [/sternocleidomastoid/, 'ne', 'rot', 0, -45, 'Turns the head to the opposite side and tilts it to the same side; both together flex the neck.'],
    [/splenius/, 'ne', 'rot', 0, 40, 'Rotates the head to the same side; both sides together extend the neck.'],
    [/rectus posterior|obliquus (inferior|superior) capitis|semispinalis|longissimus capitis|spinalis capitis|longissimus colli|spinalis colli/, 'ne', 'flex', 0, -28, 'Extends the head and neck (the suboccipitals fine-tune head position).'],
    [/longus capitis|longus colli|rectus anterior capitis/, 'ne', 'flex', 0, 35, 'Flexes the head and neck (deep cervical flexors).'],
    [/scalenus/, 'ne', 'lat', 0, 22, 'Bends the neck to the same side and elevates the first two ribs in inspiration.'],
    [/descending part of trapezius|levator scapulae/, 'sc', 'elev', 0, 1, 'Elevates the scapula — shrugging the shoulder.'],
    [/transverse part of trapezius|rhomboid/, 'sc', 'retr', 0, 1, 'Retracts the scapula — pulls the shoulder blades together.'],
    [/ascending part of trapezius|subclavius/, 'sc', 'depr', 0, 1, 'Depresses the scapula and steadies the clavicle.'],
    [/serratus anterior|pectoralis minor/, 'sc', 'prot', 0, 1, 'Protracts the scapula — the "boxer\'s" muscle; keeps the blade flat on the ribs.'],
    [/rectus abdominis/, 'tr', 'flex', 0, 35, 'Flexes the trunk (sit-up) and compresses the abdomen.'],
    [/external abdominal oblique/, 'tr', 'rot', 0, -28, 'Rotates the trunk to the opposite side and flexes it; compresses the abdomen.'],
    [/internal abdominal oblique/, 'tr', 'rot', 0, 28, 'Rotates the trunk to the same side and flexes it; compresses the abdomen.'],
    [/quadratus lumborum/, 'tr', 'lat', 0, 18, 'Bends the trunk sideways (lateral flexion) and hitches the pelvis; fixes the 12th rib.'],
    [/iliocostalis|longissimus thoracis|spinalis thoracis/, 'tr', 'flex', 30, -15, 'Extends the trunk — the erector spinae keep you upright.'],
    [/multifidus|rotatores/, 'tr', 'rot', 0, -22, 'Rotates the spine to the opposite side and stabilises each vertebral segment.'],
    [/masseter|temporalis|medial pterygoid/, 'jaw', 'open', 18, 0, 'Closes the jaw (elevates the mandible) — the chewing muscles.'],
    [/lateral pterygoid/, 'jaw', 'open', 0, 20, 'Opens the jaw and protrudes the mandible by pulling the condyle forwards.'],
    [/digastric|mylohyoid|geniohyoid/, 'jaw', 'open', 0, 20, 'Depresses the mandible (opens the mouth) and elevates the hyoid in swallowing.']
  ];
  /* muscles that do not move a large joint: described, shown contracting */
  const NOTE = [
    [/frontalis/, 'Raises the eyebrows and wrinkles the forehead.'], [/occipitalis/, 'Draws the scalp backwards.'],
    [/orbicularis oculi/, 'Closes the eyelids (blinking and screwing the eyes shut).'], [/orbicularis oris/, 'Closes and purses the lips.'],
    [/zygomaticus major/, 'Draws the corner of the mouth up and back — smiling.'], [/zygomaticus minor|levator labii/, 'Raises the upper lip.'],
    [/depressor anguli oris/, 'Draws the corner of the mouth down — frowning.'], [/depressor labii/, 'Pulls the lower lip down and sideways.'],
    [/mentalis/, 'Raises and protrudes the lower lip, wrinkling the chin.'], [/bucinator/, 'Presses the cheek against the teeth; helps chewing and blowing.'],
    [/risorius/, 'Draws the corner of the mouth sideways.'], [/corrugator/, 'Draws the eyebrows together and down — frowning.'],
    [/procerus|nasalis/, 'Wrinkles the nose bridge / flares the nostrils.'], [/platysma/, 'Tenses the neck skin and depresses the jaw.'],
    [/(lateral|medial|superior|inferior) rectus muscle|oblique muscle|levator palpebrae/, 'Moves the eye (extra-ocular muscle): the six muscles rotate the globe in every direction.'],
    [/transversus abdominis/, 'Compresses the abdominal contents and braces the trunk — the body\'s natural "corset".'],
    [/intercostal|transversus thoracis|levatores/, 'Moves the ribs in breathing: external intercostals raise them (inspiration), internal and innermost lower them (forced expiration).'],
    [/interspinales|intertransversarii/, 'Small stabilisers that extend and bend the spine segment by segment.'],
    [/serratus posterior/, 'Assists breathing by raising (superior) or lowering (inferior) the ribs.'],
    [/pharyngeal|stylopharyngeus|palatopharyngeus/, 'Constricts or lifts the pharynx in swallowing.'],
    [/hyoglossus|genioglossus/, 'Moves the tongue (hyoglossus depresses, genioglossus protrudes).'],
    [/omohyoid|sternohyoid|sternothyroid|thyrohyoid|stylohyoid/, 'Depresses or steadies the hyoid and larynx (the strap muscles) — swallowing and speech.'],
    [/pollicis|opponens pollicis|adductor pollicis/, 'Moves the thumb: flexes, extends, abducts, adducts and opposes it for pinch and grip.'],
    [/digiti minimi of hand|lumbrical muscles of hand|interossei muscles of hand|palmar interossei/, 'Intrinsic hand muscles: flex the knuckles, extend the finger joints and spread or close the fingers.'],
    [/hallucis|digiti minimi of foot|brevis|lumbrical muscles of foot|interossei muscles of foot|plantar|quadratus plantae/, 'Intrinsic foot muscles: move the toes and support the arches of the foot.'],
    [/coccygeus|coccygeus|levator ani|iliococcygeus|pubococcygeus|pubo-analis|anal sphincter/, 'Pelvic floor: supports the pelvic organs and keeps continence.'],
    [/cricothyroid|arytenoid|crico-arytenoid|thyro-arytenoid/, 'Moves the vocal folds — tenses, relaxes, opens or closes the voice box.'],
    [/aponeurosis|tendon|retinaculum|ligament|linea alba|tarsus|trochlea|ring/, 'Connective tissue that transmits muscle force and holds tendons in place.']
  ];

  /* ── helpers on muscle records ── */
  const baseName = n => n.replace(/^\(|\)$/g, '').replace(/^(superficial|deep|long|short|medial|lateral|humeral|ulnar|radial|humero-ulnar|oblique|transverse|clavicular|sternocostal|abdominal|superior|inferior|anterior|posterior|dorsal|ventral|scapular spinal|acromial|ascending|descending|straight|external|internal)( \w+)? (head|part|belly)s? of /i, '').replace(/ muscles?$/i, '').toLowerCase();
  function actionFor(r) { const n = r.n.toLowerCase(); return ACT.find(a => a[0].test(n)) || null; }
  const family = r => { const a = actionFor(r); return parts().filter(p => p.sys === 'muscles' && p.s === r.s && baseName(p.n) === baseName(r.n) && actionFor(p) === a); };
  function noteFor(r) { const n = r.n.toLowerCase(); const h = NOTE.find(a => a[0].test(n)); return h ? h[1] : 'Contracts to shorten along its fibres and pull its insertion toward its origin. Switch on "Muscle origins & insertions" in Layers to see the attachments.'; }

  /* ── motion state ── */
  let cur = null, raf = 0, playing = true, prog = 0, tStart = 0, dist = [], fam = [], joint = null;
  const posOf = (p) => p.mesh.geometry.attributes.position;
  function endpoints(mesh) {   // origin/insertion ends of a muscle mesh along its long axis
    const F = mesh.geometry.attributes.aF, P = posOf({ mesh }), n = P.count; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) { const u = F.getZ(i); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    const a = V(0, 0, 0), b = V(0, 0, 0); let na = 0, nb = 0, k = (hi - lo) * .1;
    for (let i = 0; i < n; i++) { const u = F.getZ(i), v = V(P.getX(i), P.getY(i), P.getZ(i)); if (u < lo + k) { a.add(v); na++; } if (u > hi - k) { b.add(v); nb++; } }
    return [a.multiplyScalar(1 / (na || 1)), b.multiplyScalar(1 / (nb || 1))];
  }
  function motionMatrix(spec, s, ang) {   // matrix that moves the distal segment
    const m = new T.Matrix4();
    if (spec.kind === 'trans') return m.makeTranslation(...spec.vec.clone().multiplyScalar(ang).toArray());
    const sign = Math.sign(spec.axis.clone().cross(spec.ref).dot(spec.want)) || 1;
    const q = new T.Quaternion().setFromAxisAngle(spec.axis, sign * ang * Math.PI / 180 * spec.mult);
    const a = new T.Matrix4().makeTranslation(spec.pivot.x, spec.pivot.y, spec.pivot.z), b = new T.Matrix4().makeTranslation(-spec.pivot.x, -spec.pivot.y, -spec.pivot.z);
    return a.multiply(new T.Matrix4().makeRotationFromQuaternion(q)).multiply(b);
  }
  function buildSpec(act, s) {
    const [, j, mode] = act;
    if (j === 'sc') return { kind: 'trans', vec: TRANS[mode](s), mult: 1 };
    if (j === 'fa') {   // forearm rotation: radius + hand turn about the line from radial head to ulnar head
      const rh = endAvg(skel(/^Radius/, s), true, 2), uh = endAvg(skel(/^Ulna/, s), false, 2), ax = uh.clone().sub(rh).normalize();
      return { axis: ax, ref: ANT.clone(), want: LAT(s), pivot: rh, mult: 1 };
    }
    const [axis, ref, want] = MODE[j][mode](s);
    return { axis: axis.clone().normalize(), ref: ref.clone(), want: want.clone(), pivot: C[j](s), mult: 1 };
  }

  function clearPose() {
    dist.forEach(p => { p.mesh.matrixAutoUpdate = true; p.mesh.matrix.identity(); p.mesh.position.set(0, 0, 0); p.mesh.quaternion.identity(); p.mesh.scale.set(1, 1, 1); p.mesh.updateMatrix(); p.mesh.updateMatrixWorld(true); });
    fam.forEach(p => { const u = p.mesh.material.userData.act; if (u) { u.uOn.value = 0; u.uBulge.value = 0; } p.mesh.material.emissive.setHex(0); });
    dist = []; fam = [];
  }
  function stop(restoreView) {
    cancelAnimationFrame(raf); raf = 0; clearPose(); cur = null; joint = null;
    if (restoreView) A.restore();
    A.redraw();
  }
  function setProgress(p) {   // p in 0..1 : relaxed → contracted
    prog = p; if (!cur) return;
    const ang = cur.act[3] + (cur.act[4] - cur.act[3]) * p;
    const M = cur.spec ? motionMatrix(cur.spec, cur.r.s, cur.spec.kind === 'trans' ? p : ang) : null;
    if (M) dist.forEach(q => { q.mesh.matrixAutoUpdate = false; q.mesh.matrix.copy(M); q.mesh.updateMatrixWorld(true); });
    fam.forEach(q => {
      const u = q.mesh.material.userData.act; if (!u) return;
      if (M) { u.uMat.value.copy(M); u.uOn.value = 1; }
      u.uBulge.value = .12 + .5 * p;
      q.mesh.material.emissive.setRGB(.28 * p, .01 * p, .01 * p); q.mesh.material.emissiveIntensity = 1;
    });
    const s = $('#actProg'); if (s && document.activeElement !== s) s.value = Math.round(p * 100);
    A.redraw();
  }
  const ease = t => t * t * (3 - 2 * t);
  function loop(ts) {
    raf = requestAnimationFrame(loop); if (!cur) return;
    if (playing) {
      const T0 = 1.7, H = .55, T1 = 1.3, H2 = .4, tot = T0 + H + T1 + H2, t = ((ts - tStart) / 1000) % tot;
      const p = t < T0 ? ease(t / T0) : t < T0 + H ? 1 : t < T0 + H + T1 ? 1 - ease((t - T0 - H) / T1) : 0;
      setProgress(p);
    }
  }

  async function start(r) {
    stop(false);
    const act = actionFor(r), s = r.s;
    A.setSystem('skeleton', true); A.setSystem('muscles', true); await A.loaded();
    fam = family(r); if (!fam.length) fam = [r];
    cur = { r, act, name: r.n };
    let spec = null;
    if (act) { try { spec = buildSpec(act, s); } catch (e) { console.warn('action setup failed', e); } }
    cur.spec = spec;
    if (spec) {
      dist = parts().filter(p => p.sys === 'skeleton' && SEG[act[1]](p, s));
      const c = box(dist).getCenter(V(0, 0, 0));
      fam.forEach(f => {
        const u = f.mesh.material.userData.act, [e0, e1] = endpoints(f.mesh);
        const ins = e0.distanceTo(c) < e1.distanceTo(c) ? [e1, e0] : [e0, e1];   // [origin, insertion]
        const d = ins[1].clone().sub(ins[0]), len = d.length() || 1;
        u.uO.value.copy(ins[0]); u.uDir.value.copy(d.normalize()); u.uLen.value = len;
      });
    }
    // isolate the muscle (all heads) with a ghosted skeleton around it
    const list = [...fam, ...parts().filter(p => p.sys === 'skeleton')];
    A.isolate(list); A.ghost('skeleton', .6);
    if (spec && dist.length) {
      const b = box(fam); if (spec.pivot) b.expandByPoint(spec.pivot);
      const c = b.getCenter(V(0, 0, 0)), len = b.getSize(V(0, 0, 0)).length(), m = act[2];
      const side = (m === 'flex' || m === 'df' || m === 'open' || m === 'lat' && act[1] === 'ne') && act[1] !== 'sc';
      const dir = side ? LAT(s).clone().setY(.08) : (act[1] === 'sc' || act[1] === 'tr' && m === 'rot' ? V(0, .05, -1) : V(0, .05, 1));
      A.view([c.x, c.y, c.z], Math.max(58, len * 1.6 + 26), dir);
    } else A.frame(fam, 2.6);
    fam.forEach(f => { f.mesh.material.emissive.setHex(0); });
    tStart = performance.now(); playing = true; prog = 0;
    card(); setProgress(0); if (!raf) raf = requestAnimationFrame(loop);
  }

  /* ── info-card UI ── */
  const esc = A.esc;
  function card() {
    const info = $('#info'); if (!info || !cur) return;
    document.getElementById('actCard')?.remove();
    const act = cur.act, txt = act ? act[5] : noteFor(cur.r), moves = act ? 'Moves the joint — watch the bones' : 'Contraction shown (no large joint movement)';
    const el = document.createElement('div'); el.id = 'actCard'; el.className = 'actcard';
    el.innerHTML = `<div class="ah"><b>Muscle action</b><small>${esc(moves)}</small></div><p>${esc(txt)}</p>
      <div class="actctl"><button data-act="pp" class="on">${playing ? '❚❚ Pause' : '▶ Play'}</button><button data-act="re">⟲ Replay</button><button data-act="exit">Show all</button></div>
      <div class="actsl"><span>Relaxed</span><input id="actProg" type="range" min="0" max="100" value="${Math.round(prog * 100)}" aria-label="Relaxed to contracted"><span>Contracted</span></div>`;
    const h2 = info.querySelector('.g'); if (h2) h2.after(el); else info.prepend(el);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'pp') { playing = !playing; if (playing) tStart = performance.now() - prog * 1700; b.textContent = playing ? '❚❚ Pause' : '▶ Play'; }
    else if (a === 're') { tStart = performance.now(); playing = true; const pp = document.querySelector('[data-act=pp]'); if (pp) pp.textContent = '❚❚ Pause'; }
    else if (a === 'exit') { stop(true); }
    else if (a === 'go') { const r = A.__lastSel; if (r) start(r); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'actProg') { playing = false; const pp = document.querySelector('[data-act=pp]'); if (pp) pp.textContent = '▶ Play'; setProgress(e.target.value / 100); } });

  /* ── mode toggle + hooks ── */
  let mode = false;
  const btn = $('#bAct');
  if (btn) btn.onclick = () => { mode = !mode; btn.classList.toggle('on', mode); const hint = $('#load'); if (mode) { hint.style.display = 'block'; hint.textContent = 'Muscle actions on — tap any muscle to isolate it and see it work.'; setTimeout(() => { if (hint.textContent.startsWith('Muscle actions')) hint.style.display = 'none'; }, 3200); } else if (cur) stop(true); };
  A.onSelect = r => {
    A.__lastSel = r;
    if (!r) { if (cur) stop(true); return; }
    if (r.sys !== 'muscles') {   // a bone tapped while a muscle is playing keeps the current muscle in view
      if (cur) { setTimeout(() => A.select(cur.r), 0); } return;
    }
    if (cur && r === cur.r) { card(); return; }
    if (mode) { start(r); return; }
    const info = $('#info'); if (!info) return;
    document.getElementById('actCard')?.remove();
    const g = info.querySelector('.g'), el = document.createElement('div'); el.id = 'actCard'; el.className = 'actcard';
    el.innerHTML = '<button data-act="go" class="actgo">▶ Isolate &amp; perform action</button>'; if (g) g.after(el); else info.prepend(el);
  };
  ['#bAll', '#bReset'].forEach(id => { const b = $(id); if (b) b.addEventListener('click', () => { if (cur) stop(true); }); });

  const css = document.createElement('style');
  css.textContent = `.actcard{margin:8px 0 10px;padding:10px 11px;border-radius:12px;background:linear-gradient(135deg,rgba(185,28,28,.22),rgba(255,255,255,.04));border:1px solid rgba(248,113,113,.45)}
.actcard .ah{display:flex;flex-direction:column;gap:1px;margin-bottom:5px}.actcard .ah b{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#fca5a5}.actcard .ah small{color:#8ea0c0;font-size:11px}
.actcard p{font-size:13px;color:#e8eef7;margin:0 0 8px}.actctl{display:flex;gap:6px;flex-wrap:wrap}.actctl button{padding:5px 10px;font-size:12px;font-weight:600;border-radius:999px}
.actctl button.on{background:#b91c1c;border-color:#f87171}.actsl{display:flex;align-items:center;gap:7px;margin-top:9px;font-size:10px;color:#8ea0c0}.actsl input{flex:1;padding:0;accent-color:#f87171}
.actgo{width:100%;padding:9px 10px;font-weight:700;border-radius:10px;background:linear-gradient(135deg,#b91c1c,#7f1d1d);border-color:#f87171;color:#fff}
#bAct.on{background:linear-gradient(135deg,#b91c1c,#7f1d1d);border-color:#f87171;color:#fff}`;
  document.head.appendChild(css);
  window.__atlas.muscleAction = { start: r => start(r), info: () => ({ has: !!(cur && cur.spec), dist: dist.length, fam: fam.length, act: cur && cur.act && cur.act[5], M: cur && cur.spec ? motionMatrix(cur.spec, cur.r.s, cur.spec.kind === 'trans' ? 1 : cur.act[4]).elements.every(Number.isFinite) : null }), actionFor, setProgress };
})();
