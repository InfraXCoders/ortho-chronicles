/* Hammer — answer engine. Order: urgent warning signs → built-in topic library → quiz question bank → atlas anatomy notes → Wikipedia.
   Exposes window.HammerPlus.handle(text, ui) used by the chatbot in index.html. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const norm = s => String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

  /* topic: [title, search words (|), what it is, symptoms, usual treatment, see a doctor if, site page] */
  const T = [
    ['Knee osteoarthritis', 'osteoarthritis knee|knee arthritis|oa knee|knee pain|ghutna|knee joint pain', 'Wear of the knee joint cartilage, commonest after 50.', 'Pain on stairs, squatting or walking, short morning stiffness, grinding, swelling.', 'Weight loss, quadriceps strengthening, walking aids, pain medicines and injections; knee replacement when pain limits daily life despite these.', 'the knee is hot and red, locks, gives way, or you cannot bear weight.', 'knee-conditions.html'],
    ['ACL injury', 'acl|anterior cruciate|cruciate ligament', 'A tear of the ligament that stops the shin bone sliding forward, usually from a twisting injury.', 'A pop, rapid swelling, the knee giving way.', 'Physiotherapy for many; arthroscopic reconstruction for active people with instability.', 'the knee swells within hours of a twist or keeps giving way.', 'acl-injury-reconstruction-guide.html'],
    ['Meniscus tear', 'meniscus|meniscal|locked knee|knee locking', 'A tear in the C-shaped cushion cartilage of the knee.', 'Joint-line pain, swelling, catching or locking.', 'Rest and exercises for many degenerate tears; keyhole repair or trimming when there is locking.', 'the knee is stuck and will not straighten.', 'meniscus-tear-knee.html'],
    ['Knee replacement', 'knee replacement|tkr|total knee', 'Resurfacing the worn ends of the knee with metal and plastic parts.', 'Offered for severe pain and stiffness from arthritis.', 'Walking starts within a day or two; most daily activities return in 6 to 12 weeks, with full recovery up to a year.', 'after surgery you get fever, wound discharge, calf swelling or breathlessness.', 'knee-conditions.html'],
    ['Hip fracture', 'hip fracture|fracture neck of femur|neck femur|intertrochanteric|broken hip', 'A break of the upper thigh bone, common after a simple fall in older people.', 'Groin pain, unable to stand, leg short and turned outwards.', 'Surgery (fixation or replacement), ideally within 48 hours, then early walking.', 'an older person cannot stand after a fall: go to hospital at once.', 'hip-fracture-elderly.html'],
    ['Hip replacement', 'hip replacement|thr|total hip', 'Replacing the worn ball and socket of the hip.', 'For arthritis, avascular necrosis or some fractures.', 'Walking within a day or two; most activity returns over 6 to 12 weeks.', 'sudden pain, a short turned leg, fever or calf swelling after surgery.', 'hip-replacement-recovery.html'],
    ['Avascular necrosis of the hip', 'avascular necrosis|avn|osteonecrosis', 'Loss of blood supply to the femoral head, linked to steroids, alcohol, injury and sickle cell disease.', 'Groin pain, later limp and stiffness.', 'Early stages: core decompression and medicines; late collapse: hip replacement.', 'you have groin pain and have used steroids or drink heavily.', 'hip-conditions.html'],
    ['Frozen shoulder', 'frozen shoulder|adhesive capsulitis|periarthritis shoulder|stiff shoulder', 'Painful stiffening of the shoulder capsule, more common with diabetes.', 'Night pain and loss of rotation, both active and passive.', 'Pain relief, gentle stretching, injection; most improve over 1 to 3 years.', 'the shoulder is stiff after an injury or there is fever.', 'frozen-shoulder.html'],
    ['Rotator cuff tear', 'rotator cuff|supraspinatus|shoulder pain|painful arc|impingement', 'Irritation or tearing of the tendons that lift and rotate the arm.', 'Pain on overhead activity, night pain, weakness.', 'Physiotherapy and injection; repair for significant or traumatic tears.', 'you suddenly cannot lift the arm after an injury.', 'rotator-cuff-tear.html'],
    ['Shoulder dislocation', 'shoulder dislocation|dislocated shoulder|recurrent dislocation', 'The arm bone comes out of its socket, usually forwards.', 'Severe pain, squared-off shoulder, arm held away.', 'Reduction in hospital, sling, then strengthening; surgery if it keeps recurring.', 'immediately: do not try to put it back yourself.', 'shoulder-conditions.html'],
    ['Tennis elbow', 'tennis elbow|lateral epicondylitis|elbow pain outer', 'Overuse of the tendon on the outer side of the elbow.', 'Pain on gripping, lifting a cup or wringing clothes.', 'Activity change, eccentric exercises, brace; usually settles in months.', 'the elbow is swollen, locked or numb.', 'tennis-elbow-treatment.html'],
    ["Golfer's elbow", 'golfers elbow|medial epicondylitis', 'Overuse of the flexor tendon origin on the inner elbow.', 'Inner elbow pain on gripping and wrist bending.', 'Rest from the trigger, exercises, brace.', 'there is numbness in the little finger.', 'elbow-hand-wrist-conditions.html'],
    ['Carpal tunnel syndrome', 'carpal tunnel|median nerve compression|numb hand|hand numbness|tingling hand|tingling fingers', 'Pressure on the median nerve at the wrist.', 'Night tingling of thumb, index and middle fingers, clumsiness.', 'Night splint, injection, or a small release operation.', 'there is wasting at the base of the thumb or constant numbness.', 'carpal-tunnel-syndrome.html'],
    ["De Quervain's tenosynovitis", 'de quervain|thumb side wrist pain|radial styloid', 'Tight sheath around two thumb tendons at the wrist.', 'Pain on lifting a baby or moving the thumb.', 'Thumb splint, injection, rarely release.', 'pain follows a fall (a fracture must be excluded).', 'elbow-hand-wrist-conditions.html'],
    ['Trigger finger', 'trigger finger|trigger thumb|finger locking|finger stuck', 'A finger tendon catching at the A1 pulley.', 'Clicking or locking, worse in the morning.', 'Injection often works; small release if not.', 'the finger is stuck bent.', 'elbow-hand-wrist-conditions.html'],
    ['Scaphoid fracture', 'scaphoid|snuffbox', 'A break in a small wrist bone from a fall on the hand.', 'Tenderness in the hollow at the base of the thumb.', 'Cast or screw fixation. It may not show on the first X-ray.', 'wrist pain persists after a fall even if the X-ray was normal.', 'elbow-hand-wrist-conditions.html'],
    ['Colles fracture', 'colles|wrist fracture|distal radius|broken wrist', 'A break near the wrist end of the radius, common with osteoporosis.', 'Pain, swelling, dinner-fork shape.', 'Manipulation and cast, or plate fixation if unstable.', 'fingers go numb, white or very tight in the cast.', 'elbow-hand-wrist-conditions.html'],
    ['Low back pain', 'back pain|backache|lumbago|lower back|kamar dard', 'Very common and usually from muscles, joints or discs; most settles within weeks.', 'Pain and stiffness, worse with certain movements.', 'Stay active, heat, short-term pain relief, core exercises.', 'there is leg weakness, numbness around the buttocks, bladder or bowel change, fever, weight loss, or pain after a fall.', 'back-pain-guide.html'],
    ['Slipped disc and sciatica', 'sciatica|slipped disc|disc prolapse|herniated disc|pain down leg', 'Disc material pressing on a nerve root.', 'Leg pain below the knee, tingling, sometimes weakness.', 'Most improve in 6 to 12 weeks with activity and medicines; injection or surgery if not.', 'there is saddle numbness, bladder or bowel trouble, or worsening weakness: this is an emergency.', 'sciatica-slipped-disc.html'],
    ['Cervical spondylosis', 'cervical spondylosis|neck pain|spondylitis neck|gardan dard', 'Age-related wear of the neck discs and joints.', 'Neck pain and stiffness, sometimes arm pain.', 'Posture, neck exercises, heat, medicines.', 'hands become clumsy, walking unsteady, or an arm weakens.', 'cervical-spondylosis-neck-pain.html'],
    ['Spinal stenosis', 'spinal stenosis|canal stenosis|claudication', 'Narrowing of the spinal canal.', 'Leg heaviness on walking, eased by sitting or bending forward.', 'Exercises, medicines, injection; decompression if disabling.', 'walking distance falls quickly or bladder function changes.', 'spine-and-back-conditions.html'],
    ['Scoliosis', 'scoliosis|curved spine|kyphoscoliosis', 'A sideways, rotated curve of the spine.', 'Uneven shoulders or waist, a rib hump on bending.', 'Observation for small curves, bracing while growing, surgery for large ones (measured by Cobb angle).', 'a curve is progressing, painful, or there are nerve symptoms.', 'spine-and-back-conditions.html'],
    ['Ankylosing spondylitis', 'ankylosing|bamboo spine|inflammatory back pain|hla b27', 'Inflammatory arthritis of spine and sacroiliac joints, usually starting before 40.', 'Morning stiffness over 30 minutes, better with exercise.', 'Daily exercise, anti-inflammatories, biologics.', 'the eye is red and painful or neck pain follows a minor fall.', 'spine-and-back-conditions.html'],
    ['Osteoporosis', 'osteoporosis|weak bones|bone density|dexa', 'Thin, fragile bones that break easily.', 'Silent until a fracture; height loss.', 'Calcium, vitamin D, weight-bearing exercise, fall prevention, bisphosphonates and other medicines.', 'you break a bone after a minor fall.', 'osteoporosis-bone-health.html'],
    ['Vitamin D deficiency and rickets', 'vitamin d|rickets|osteomalacia|calcium deficiency', 'Poor bone mineralisation.', 'Bone pain, weakness; bowed legs in children.', 'Vitamin D and calcium in doses set after a blood test; sunlight and diet.', 'a child has bowed legs or delayed walking.', 'osteoporosis-bone-health.html'],
    ['Rheumatoid arthritis', 'rheumatoid|ra factor|multiple joint pain', 'An autoimmune arthritis, often of hands and feet on both sides.', 'Swollen joints, morning stiffness over an hour, tiredness.', 'Early disease-modifying drugs under a rheumatologist, plus exercise.', 'several joints are swollen for more than six weeks.', 'spine-and-back-conditions.html'],
    ['Gout', 'gout|uric acid|big toe pain', 'Crystal arthritis from high uric acid.', 'Sudden hot, very painful joint, often the big toe.', 'Rest, ice, anti-inflammatories; long-term urate-lowering medicine if recurrent.', 'a joint is hot and you have fever (infection must be excluded).', 'foot-and-ankle-conditions.html'],
    ['Ankle sprain', 'ankle sprain|twisted ankle|ankle injury|ankle ligament', 'Stretched or torn ankle ligaments, usually the outer side.', 'Swelling, bruising, pain on walking.', 'Protection, ice, compression, elevation, early movement and balance training.', 'you cannot take four steps or there is bone tenderness (an X-ray is needed).', 'ankle-sprain-fracture-recovery.html'],
    ['Plantar fasciitis', 'plantar fasciitis|heel pain|heel spur', 'Strain of the band under the foot.', 'Sharp heel pain on the first steps in the morning.', 'Calf and fascia stretching, cushioned shoes, weight control.', 'pain is at rest or night, or follows a fall.', 'plantar-fasciitis-heel-pain.html'],
    ['Flat foot', 'flat foot|flatfoot|flat feet|pes planus', 'A low or absent arch.', 'Often none; sometimes ache.', 'Flexible painless flat feet in children need no treatment; arch supports and exercises if painful.', 'the foot is stiff, painful or only one side has collapsed.', 'foot-and-ankle-conditions.html'],
    ['Clubfoot', 'clubfoot|club foot|ctev|talipes', 'A foot turned in and down from birth.', 'Seen at birth.', 'Ponseti casting from the first weeks, usually a heel cord release, then a foot brace for years.', 'as early as possible after birth.', 'pediatric-orthopedics.html'],
    ['Hip dysplasia in children', 'ddh|hip dysplasia|congenital dislocation|cdh', 'A shallow or dislocated hip in infants.', 'Limited hip opening, unequal creases, later a limp.', 'Pavlik harness in early infancy; reduction or surgery if late.', 'a baby hip clicks or clunks, or a child limps.', 'pediatric-orthopedics.html'],
    ['Perthes disease and SCFE', 'perthes|scfe|slipped epiphysis|child limp|limping child', 'Childhood hip disorders: blood supply loss (Perthes) or slipping of the growth plate (SCFE).', 'Limp, hip or knee pain.', 'Perthes: keep the head contained. SCFE: urgent pinning.', 'a child limps or has knee pain for more than a few days; SCFE is urgent.', 'pediatric-orthopedics.html'],
    ['Growing pains', 'growing pains|child leg pain', 'Harmless evening aches in both legs of young children.', 'Night pain, normal by morning, no limp.', 'Massage, warmth, reassurance.', 'there is a limp, swelling, fever, one-sided or daytime pain.', 'pediatric-orthopedics.html'],
    ['Fracture care', 'fracture|broken bone|haddi|bone healing|cast care', 'A break in a bone; most heal in 6 to 12 weeks, longer in the lower limb and in smokers.', 'Pain, swelling, deformity, inability to use the part.', 'Reduction if needed, then cast or fixation, then rehabilitation.', 'there is an open wound, numbness, a pale cold limb, or severe pain inside a cast.', 'fracture-healing.html'],
    ['Plaster cast care', 'plaster|cast itching|cast wet|splint care', 'Looking after a cast protects the healing bone.', 'Some swelling in the first two days is normal.', 'Keep it dry, raise the limb, move fingers or toes, put nothing inside it.', 'pain increases, fingers or toes go numb or blue, or the cast smells.', 'fracture-healing.html'],
    ['Compartment syndrome', 'compartment syndrome|tight cast', 'Dangerous pressure inside a muscle compartment after injury.', 'Pain out of proportion and on stretching the fingers or toes.', 'Remove tight dressings and emergency fasciotomy.', 'immediately: this is a surgical emergency.', ''],
    ['Bone and joint infection', 'osteomyelitis|septic arthritis|bone infection|joint infection|pus in joint', 'Germs in bone or joint.', 'Fever, hot swollen painful part; a child refuses to use the limb.', 'Urgent antibiotics and often surgical washout.', 'the same day.', ''],
    ['Bone tuberculosis', 'bone tb|spine tb|pott|tuberculosis', 'Tuberculosis of spine or joints.', 'Long-standing pain, weight loss, fever, sometimes a swelling or weakness.', 'A full course of anti-TB drugs; surgery for instability or nerve compression.', 'there is leg weakness with back pain.', 'spine-and-back-conditions.html'],
    ['Bone tumours', 'bone tumor|bone tumour|bone cancer|osteosarcoma|ewing|giant cell|osteochondroma', 'Growths in bone; many are benign.', 'A lump, night pain, or a break with minor force.', 'Imaging and biopsy at a specialist centre before any treatment.', 'there is night pain or a growing swelling, especially in a young person.', ''],
    ['Sports injuries: first aid', 'sports injury|muscle strain|muscle pull|sprain|ligament injury', 'Strains, sprains and overuse injuries.', 'Pain, swelling, loss of movement.', 'Protect, ice 15 to 20 minutes, compress, elevate, then graded movement.', 'there was a pop, deformity, or you cannot bear weight.', 'gym.html'],
    ['Achilles tendon', 'achilles|calf pop|heel cord', 'The tendon joining the calf to the heel.', 'Rupture feels like a kick; weak push-off.', 'Boot or repair for rupture; eccentric exercises for tendinopathy.', 'you felt a snap and cannot stand on tiptoe.', 'foot-and-ankle-conditions.html'],
    ['After-surgery recovery', 'recovery|physiotherapy|physio|rehab|after surgery|stitches', 'Rehabilitation restores movement and strength.', 'Some pain and swelling are expected.', 'Follow the exercise plan, walk as advised, keep the wound clean, take clot prevention as prescribed.', 'there is fever, discharge, spreading redness, calf pain or breathlessness.', ''],
    ['Diet for bones and healing', 'diet|food for bones|calcium food|protein for healing|what to eat', 'Bones need protein, calcium and vitamin D.', 'Not applicable.', 'Milk, curd, paneer, pulses, eggs, green leafy vegetables, sunlight; stop smoking, limit alcohol.', 'you may need supplements; ask after a blood test.', 'calorie-tracker.html'],
    ['Posture', 'posture|sitting long|desk|computer neck|text neck', 'Long static positions strain the neck and back.', 'Aches that build through the day.', 'Screen at eye level, supported back, move every 30 to 45 minutes, strengthen upper back and core.', 'there is numbness or weakness.', 'back-pain-guide.html']
  ];

  /* words that make a question orthopaedic */
  const ORTHO = /bone|joint|muscle|fracture|spine|spinal|ligament|tendon|nerve|cartilage|disc|disk|knee|hip|shoulder|elbow|wrist|hand|finger|thumb|ankle|foot|feet|heel|toe|neck|back|leg|arm|thigh|shin|calf|femur|tibia|fibula|humerus|radius|ulna|clavicle|scapula|pelvis|vertebra|skull|rib|arthr|osteo|ortho|sprain|strain|dislocat|deformity|splint|cast|plaster|traction|implant|prosthe|amput|scoliosis|kyphos|palsy|syndrome|bursitis|tendin|fasci|menisc|cruciate|rotator|carpal|tarsal|meta|phalan|epiphys|metaphys|physio|arthroscop|replacement|nail|plate|screw|wire|graft/;
  const RED = /(cant|cannot|unable to|not able to|lost) (to )?(control|hold|pass) (my |the )?(bladder|bowel|urine|stool|motion)|(leaking|leak) (urine|stool)|incontinen|numb(ness)? (in |around )?(my )?(groin|buttocks|private)|(cant|cannot|unable to) (move|feel) (my )?(leg|legs|arm|arms)|loss of (bladder|bowel)|(bladder|bowel) control|saddle|open fracture|bone (is )?(coming|sticking) out|heavy bleeding|chest pain|cant breathe|cannot breathe|breathless|unconscious|head injury|no pulse|(cold|blue|white|pale) (hand|foot|fingers|toes)|road accident|fell from/;

  /* ── data loaded on demand ── */
  let bank = null, atlas = null;
  const getBank = () => bank || (bank = Promise.all(['curated-mcq', 'extra-mcq'].map(f => fetch('quiz/data/' + f + '.json').then(r => r.ok ? r.json() : []).catch(() => []))).then(a => a.flat()));
  const getAtlas = () => atlas || (atlas = fetch('models/atlas/learn.json').then(r => r.ok ? r.json() : { structures: {} }).then(j => Object.values(j.structures)).catch(() => []));

  const STOP = new Set('a an the is are was were be of in on to for and or with what which who why how when where does do did can could should would i my me you your it its this that these those about tell explain define meaning treat treatment cure symptoms symptom cause causes sign signs type types most common commonest please give best after before from have has having get'.split(' '));
  const words = s => norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w));
  const note = '<div class="hmr-src">General information, not a diagnosis. For your own problem, see a doctor.</div>';
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const after = ['Quiz me', 'Topics', 'First aid', 'Contact Dr. Singh'];

  function findTopic(q) {
    let n = norm(q);
    if (/\b(hurt|hurts|hurting|ache|aches|aching|paining|sore|dard)\b/.test(n)) n += ' ' + (n.match(/\b(knee|hip|shoulder|elbow|wrist|hand|finger|thumb|ankle|foot|heel|toe|neck|back|leg)\b/g) || []).map(p => p + ' pain').join(' ');
    const t = ' ' + n + ' '; let best = null, score = 0;
    for (const x of T) { let s = 0; for (const k of x[1].split('|')) if (t.includes(' ' + k + ' ') || t.includes(' ' + k + 's ')) s += k.length + 2; if (s > score) { score = s; best = x; } }
    return best && { t: best, score };
  }
  function topicHtml(x, q) {
    const [title, , what, sym, rx, red, page] = x, n = norm(q);
    const row = (h, v) => `<p><strong>${h}</strong><br>${esc(v)}</p>`;
    let body = row('What it is', what);
    if (/symptom|sign|feel/.test(n)) body = row('Symptoms', sym) + row('What it is', what) + row('Usual treatment', rx);
    else if (/treat|cure|manage|relief|exercise|surgery|ilaj/.test(n)) body = row('Usual treatment', rx) + row('What it is', what) + row('Symptoms', sym);
    else body += row('Symptoms', sym) + row('Usual treatment', rx);
    return `<h5>${esc(title)}</h5>${body}<p class="hmr-red"><strong>See a doctor if</strong> ${esc(red)}</p>${page ? '<p>' + link(page, 'Read more on this site →') + '</p>' : ''}${note}`;
  }

  /* exam-style question: answer from the question bank when the wording matches closely */
  async function fromBank(q) {
    const w = words(q); if (w.length < 2) return null;
    let best = null, score = 0;
    for (const m of await getBank()) { const mw = new Set(words(m.q)); const hit = w.filter(x => mw.has(x)).length; const s = hit / Math.max(w.length, mw.size); if (hit >= 2 && s > score) { score = s; best = m; } }
    return score >= .5 ? `<p><em>${esc(best.q)}</em></p><p><strong>${esc(best.a)}</strong></p><p>${esc(best.e || '')}</p><div class="hmr-src">From the OrthoQuiz question bank. ${link('quiz/', 'Practise more →')}</div>` : null;
  }
  async function fromAtlas(q) {
    const n = ' ' + norm(q) + ' ', asks = /origin|insertion|nerve supply|supplied|action|function|anatomy|muscle|artery|vein|ligament|attach|where is/.test(n);
    let best = null, len = 0;
    for (const d of await getAtlas()) { const name = norm(d.name.replace(/\(.*?\)/g, '')); if (name.length > len && n.includes(' ' + name + ' ')) { best = d; len = name.length; } }
    if (!best || !(asks || words(q).length <= 3)) return null;
    const rows = best.detail ? Object.entries(best.detail).filter(([k]) => /Origin|Insertion|Nerve|Action|Blood/.test(k)).map(([k, v]) => `<li><strong>${esc(k.replace(/_/g, ' '))}:</strong> ${esc(v)}</li>`).join('') : '';
    return `<h5>${esc(best.name)}</h5>${rows ? '<ul>' + rows + '</ul>' : '<p>' + esc(best.overview || '') + '</p>'}<p>${link('anatomy.html', 'See it in HD Atlas Anatomy →')}</p>`;
  }
  async function fromWikipedia(q) {
    const term = words(q).join(' ') || norm(q); if (!term) return null;
    const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=6&prop=extracts&exintro=1&explaintext=1&exsentences=5&exlimit=6&gsrsearch=' + encodeURIComponent(term);
    const j = await fetch(u).then(r => r.json()); const pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
    const medical = /\b(bones?|joints?|muscles?|fractures?|orthop|surger|surgical|disease|disorder|syndrome|nerves?|ligaments?|tendons?|spine|spinal|deformit|injur|medical|cartilage|anatom|arthritis)/i;
    const w = words(q);
    const p = pages.find(x => x.extract && medical.test(x.extract) && w.some(k => norm(x.title + ' ' + x.extract).includes(k.slice(0, 5))));
    if (!p) return null;
    const url = 'https://en.wikipedia.org/?curid=' + p.pageid;
    return `<h5>${esc(p.title)}</h5><p>${esc(p.extract.trim())}</p><div class="hmr-src">Source: ${link(url, 'Wikipedia')} (CC BY-SA). Not reviewed by Dr. Singh. ${link('https://pubmed.ncbi.nlm.nih.gov/?term=' + encodeURIComponent(term), 'Search research on PubMed')}</div>`;
  }

  /* ── extras ── */
  async function quizQuestion(ui) {
    const all = await getBank(); if (!all.length) return ui.addBot('The quiz could not load. ' + link('quiz/', 'Open OrthoQuiz'), after, 100);
    const m = all[Math.random() * all.length | 0], opts = [m.a, ...m.o].sort(() => Math.random() - .5);
    ui.addBot(`<p><strong>${esc(m.q)}</strong></p>` + opts.map(o => `<button class="hmr-opt" data-ok="${o === m.a ? 1 : 0}">${esc(o)}</button>`).join('') + `<p class="hmr-why" hidden><strong>Answer:</strong> ${esc(m.a)}. ${esc(m.e || '')}</p>`, ['Quiz me', 'Topics'], 300);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.hmr-opt'); if (!b) return; const box = b.closest('.hmr-bubble');
    box.querySelectorAll('.hmr-opt').forEach(o => { o.disabled = true; if (o.dataset.ok === '1') o.classList.add('ok'); });
    if (b.dataset.ok !== '1') b.classList.add('no'); box.querySelector('.hmr-why').hidden = false;
  });
  const FIRST_AID = '<h5>First aid for a suspected fracture</h5><ul><li>Call 108 (India) or your emergency number for major injuries.</li><li>Do not straighten or push back a deformed limb or protruding bone.</li><li>Cover wounds with a clean cloth and press to stop bleeding.</li><li>Splint the limb as it lies, above and below the injury.</li><li>Do not move someone with possible neck or back injury unless in danger.</li><li>Nothing to eat or drink if surgery may be needed.</li></ul>';
  const EMERGENCY = '<p class="hmr-red"><strong>This may be an emergency.</strong> Call <a href="tel:108">108</a> (or your local emergency number) or go to the nearest casualty department now. Do not wait for an online answer.</p>';

  window.HammerPlus = {
    warm() { getBank(); getAtlas(); },
    /* returns true when it has taken charge of the reply; false lets the site-navigation answers handle it */
    handle(text, ui) {
      const n = norm(text);
      if (RED.test(n)) { ui.addBot(EMERGENCY + FIRST_AID, ['Contact Dr. Singh', 'Topics'], 200); return true; }
      if (/^(quiz|quiz me|ask me|test me|mcq)( .*)?$/.test(n)) { quizQuestion(ui); return true; }
      if (/^first aid/.test(n)) { ui.addBot(FIRST_AID + note, after, 250); return true; }
      if (/^(topics|list topics|what can you answer)$/.test(n)) { ui.addBot('<h5>Topics I know well</h5><p>Tap one:</p>' + T.map(x => `<button class="hmr-chip" data-ask="${esc(x[0])}">${esc(x[0])}</button>`).join('') + '<p>You can also ask anything else about bones, joints, muscles and nerves.</p>', after, 250); return true; }
      if (/\b(anatomy|x ?ray|mri|ct|atlas|slides?|presentation|contact|appointment|whatsapp|submit|article|blog|video|youtube|calorie|website|dr singh|doctor singh)\b/.test(n) && ui.navScore > 0 && !/origin|insertion|nerve|treat|symptom|cause/.test(n)) return false;
      const topic = findTopic(n), exam = /\b(commonest|most common|classification|which|test for|sign of|eponym)\b/.test(n);
      if (topic && !exam) { ui.addBot(topicHtml(topic.t, n), after, 450); return true; }
      if (!ORTHO.test(n) && ui.navScore > 0) return false;
      const typing = ui.addTyping();
      (async () => {
        let html = null;
        try { html = await fromBank(n) || await fromAtlas(n); } catch (e) { }
        if (!html && topic) html = topicHtml(topic.t, n);
        if (!html) try { html = await fromWikipedia(n); } catch (e) { html = null; }
        typing.remove();
        ui.addBot(html || `<p>I couldn't find a reliable answer to that. Try naming the condition or body part, or ask Dr. Singh on ${link('https://wa.me/919779212479', 'WhatsApp')}.</p><p>${link('https://pubmed.ncbi.nlm.nih.gov/?term=' + encodeURIComponent(text), 'Search PubMed for this')}</p>`, after, 50);
      })();
      return true;
    }
  };
  document.addEventListener('click', e => {
    const c = e.target.closest('.hmr-chip'); if (!c) return; const i = document.getElementById('hmrInput'); i.value = c.dataset.ask; document.getElementById('hmrSend').click();
  });
})();
