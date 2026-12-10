/* OrthoChronicles Calorie Tracker — meal plan on the home page, meal editor, food photos & food types
   (loaded last: extends ACT / CHG from ct-app.js and overrides the picker renderers from ct-core.js) */

/* ── food types (Veg / Egg / Non-veg / Plant-based) ── */
const FOOD_TYPES=[['all','All'],['veg','🟢 Veg'],['egg','🥚 Egg'],['nonveg','🔴 Non-veg'],['plant','🌱 Plant-based']];
const _NV=/chicken|mutton|lamb|fish|prawn|shrimp|crab|keema|pork|bacon|beef|turkey|salmon|tuna|sardine|rohu|pomfret|hilsa|bombay duck|squid|lobster|oyster|\bmeat|kebab|seekh|pepperoni|salami|sausage|\bham\b|anchov|mackerel|catfish|tilapia|basa|surmai|bangda|\bkofta(?! veg)(?=.*(chicken|mutton))/i;
const _EGG=/\begg|omelet|omelette|\banda\b|scrambled|egg bhurji/i;
const _DAIRY=/milk|paneer|curd|dahi|yogurt|yoghurt|ghee|butter|cheese|cream|lassi|chaas|chaach|buttermilk|raita|kheer|khoa|mawa|whey|ice cream|malai|rasgulla|gulab jamun|rabri|kulfi|peda|burfi|barfi|halwa|makhani|shahi|korma|pizza|latte|cappuccino|mocha|custard|shrikhand|rasmalai|mishti|sandesh|payasam|chai\b|masala tea|milk tea/i;
function foodType(f){
  if(!f) return 'veg'; if(f._ft) return f._ft;
  const n=String(f.name||''); let t;
  if(f.cat==='seafood'||(_NV.test(n)&&!/paneer|soya|mushroom|jackfruit|veg\b|vegetable|vegan/i.test(n))) t='nonveg';
  else if(_EGG.test(n)&&!/eggplant/i.test(n)) t='egg';
  else if(f.cat==='dairy'||_DAIRY.test(n)) t='veg';
  else t='plant';
  return f._ft=t;
}
let pkType=lsGet('ct_ftype')||'all';
function typeOK(f){const t=foodType(f);return pkType==='all'||(pkType==='veg'?(t==='veg'||t==='plant'):t===pkType);}
function vtDot(f){const t=foodType(f);return '<i class="vt '+(t==='nonveg'?'nv':t==='egg'?'eg':'vg')+'" title="'+(t==='nonveg'?'Non-vegetarian':t==='egg'?'Contains egg':'Vegetarian')+'"></i>';}

/* ── food photos (Wikimedia Commons, see foodimg/credits.json) ── */
const _FI=(typeof FOODIMG!=='undefined')?FOODIMG:new Set();
function foodPhoto(f){return f&&f.id&&_FI.has(f.id)?'foodimg/'+f.id+'.jpg':'';}
function foodThumb(f,cls){
  const src=foodPhoto(f), e=f&&f.id?foodEmoji(f):'🍽️';
  return '<div class="ft '+(cls||'')+'"><b>'+e+'</b>'+(src?'<img loading="lazy" decoding="async" alt="" src="'+src+'" onerror="this.remove()">':'')+'</div>';
}

/* ── map free-text plan foods ("2 wheat roti", "1 small orange") onto real foods so they get photos + editable amounts ── */
const _MSTOP=new Set(['with','and','the','small','large','medium','bowl','cup','glass','piece','pieces','plain','fresh','low','fat','sugar','soaked','roasted','boiled','handful','tsp','tbsp','slice','slices','half','full','any','one','two','three']);
function _mtk(s){return String(s).toLowerCase().replace(/\(.*?\)/g,' ').replace(/[^a-z\s]/g,' ').split(/\s+/).filter(w=>w.length>2&&!_MSTOP.has(w));}
const _mf={};
const _GENERIC=new Set(['sabzi','salad','curry','mixed','vegetable','vegetables','chutney','sauce']);
function matchPlanFood(text){
  const key=String(text).toLowerCase(); if(key in _mf) return _mf[key];
  const alt=String(text).match(/\(([^)]*)\)/);
  if(alt&&/[\/]|\bor\b/.test(alt[1])){ for(const a of alt[1].split(/\/|\bor\b/)){ const r=matchPlanFood(String(text).replace(/\(.*?\)/,' ').trim()+' '+a.trim()); if(r) return _mf[key]=r; } }
  let tt=_mtk(text); if(tt.length===1&&tt[0]==='salad') return _mf[key]=(FOODS.find(f=>f.id==='vs01')||null);
  if(tt.length&&tt.every(w=>_GENERIC.has(w))) return _mf[key]=null;
  let best=null,bs=0;
  if(tt.length){
    for(const f of FOODS){
      const ft=_mtk(f.name); if(!ft.length) continue; let hit=0;
      for(const w of tt) if(ft.some(x=>x===w||x+'s'===w||w+'s'===x||x+'es'===w||w+'es'===x)) hit++;
      if(!hit) continue; const sc=hit/tt.length*0.7+hit/ft.length*0.3; if(sc>bs){bs=sc;best=f;}
    }
  }
  return _mf[key]=(best&&bs>=0.6)?best:null;
}
function planQty(text,food){
  const u=COUNTABLE_UNITS[food.id]; const m=String(text).match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|l)?\b/i);
  const n=m?parseFloat(m[1]):0, unit=m&&m[2]?m[2].toLowerCase():'';
  if(unit==='g'||unit==='gm') return Math.round(n);
  if(unit==='ml') return Math.round(n);
  if(u) return Math.round((n&&!unit?n:1)*u.g);
  const NUT={almond:1.2,badam:1.2,walnut:5,akhrot:5,cashew:1.8,pista:0.8,pistachio:0.8,raisin:0.5,kishmish:0.5,date:8,dates:8,khajoor:8,peanut:0.6,fig:40,anjeer:40}; const nk=Object.keys(NUT).find(k=>new RegExp('\\b'+k,'i').test(text)+''==='true'); if(nk&&n&&!unit&&n<=30) return Math.round(n*NUT[nk]);
  if(/bowl/i.test(text)) return isLiquid(food)?200:150;
  if(/glass/i.test(text)) return 200;
  if(/cup/i.test(text)) return isLiquid(food)?150:120;
  return defQty(food);
}
function planFoodItems(text,fallbackFor){ const parts=String(text).split(/\s*\+\s*/).filter(Boolean); return parts.map(p=>planFoodItem(p,fallbackFor(p,parts.length))); }
function planFoodItem(text,fallback){
  const f=matchPlanFood(text); if(!f) return fallback;
  return foodItem(f,planQty(text,f),{plan:1});
}
function itemFood(it){return it&&it.id?(allFoods().find(f=>f.id===it.id)||null):(it?matchPlanFood(it.name):null);}
function itemThumb(it,cls){const f=itemFood(it);return foodThumb(f||{id:'',cat:'',name:it?it.name:''},cls);}
function shortName(n){return String(n||'').replace(/\s*\(.*?\)/g,'').trim();}

/* ── picker: photos, veg/non-veg marks and a food-type filter ── */
renderPickerCats=function(){
  const cats=['all','recent'].concat(CATS.filter(c=>c!=='all'));if(state.custom.length)cats.splice(2,0,'custom');
  const lab=Object.assign({},CAT_LABELS,{recent:'🕘 Recent',custom:'⭐ My foods'});
  $('pkc').innerHTML=cats.map(c=>'<button class="cat'+(pk.cat===c?' on':'')+'" data-act="pkcat" data-c="'+c+'">'+(lab[c]||c)+'</button>').join('');
  let t=$('pkt');if(!t){t=document.createElement('div');t.id='pkt';t.className='cats ftypes';$('pkc').parentNode.insertBefore(t,$('pkc'));}
  t.innerHTML=FOOD_TYPES.map(([k,l])=>'<button class="cat ftp'+(pkType===k?' on':'')+'" data-act="pkType" data-v="'+k+'">'+l+'</button>').join('');
};
renderPickerList=function(){
  let list=allFoods();
  if(pk.cat==='recent') list=state.recent.map(id=>list.find(f=>f.id===id)).filter(Boolean);
  else if(pk.cat==='custom') list=state.custom;
  else if(pk.cat!=='all') list=list.filter(f=>f.cat===pk.cat);
  if(pkType!=='all') list=list.filter(typeOK);
  if(pk.q){
    const w=pk.q.split(/\s+/);list=list.filter(f=>{const n=f.name.toLowerCase();return w.every(x=>n.includes(x));});
    const rank=f=>{const n=f.name.toLowerCase(),i=n.indexOf(pk.q);const wb=new RegExp('(^|[^a-z])'+pk.q.replace(/[^a-z0-9 ]/g,'')).test(n);return (wb?(i<=0?0:3):20)+n.length/100-(foodPhoto(f)?0.4:0);};
    list=list.slice().sort((a,b)=>rank(a)-rank(b));
  } else if(pk.cat==='all'&&pkType==='all'){
    list=list.slice().sort((a,b)=>(foodPhoto(b)?1:0)-(foodPhoto(a)?1:0));   // foods with photos first when browsing
  }
  const box=$('pkl');
  if(!list.length){box.innerHTML='<div class="empty"><i>🔎</i>No match. <br><button class="btn sm" style="margin-top:10px" data-act="customFood">＋ Create custom food</button></div>';return;}
  box.innerHTML=list.slice(0,80).map(f=>'<div class="fitem" data-act="pickFood" data-id="'+f.id+'">'+foodThumb(f)+'<div style="min-width:0"><b>'+vtDot(f)+esc(f.name)+'</b><span>P '+f.prot+' · C '+f.carb+' · F '+f.fat+' per 100 '+uOf(f)+'</span></div><div class="fa num">'+f.cal+'<br><span style="color:var(--mut);font-weight:500">kcal/100'+uOf(f)+'</span></div></div>').join('')+
    (list.length>80?'<div class="empty">Showing 80 of '+list.length+' — refine your search</div>':'')+
    '<div style="text-align:center;padding:12px"><button class="btn ghost sm" data-act="customFood">＋ Can\'t find it? Add custom food</button></div>';
};

/* ── HOME: today's meal plan ── */
function slotById(id){return state.plan&&state.plan.slots.find(x=>x.id===id);}
function skind(s){return s.kind||slotKind(s.time);}
function homePlanHTML(d){
  const p=state.plan; if(!p||!p.slots||!p.slots.length) return null;
  const t=today(), end=planEnd();
  const head=(sub)=>'<div class="ph"><div><span class="ptag">🥗 MY MEAL PLAN</span><h3>'+esc(p.name||'My daily schedule')+'</h3><div class="psub">'+sub+'</div></div><button class="pgear" data-act="tab" data-tab="plan" aria-label="Open plan">⚙</button></div>';
  if(d>end) return '<div class="card pcard">'+head('Your plan finished on '+parseD(end).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'<button class="btn sm" style="margin-top:12px" data-act="planRenew">🔁 Run it again</button> <button class="btn sec sm" data-act="planChange">Choose another plan</button></div>';
  if(d<p.start) return '<div class="card pcard">'+head('Your plan starts on '+parseD(p.start).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'</div>';
  const sl=slotsFor(d); const adh=(state.adh&&state.adh[d])||{}; const nx=(d===t&&typeof nextSlotInfo==='function')?nextSlotInfo():null;
  const on=sl.filter(s=>s.on), done=on.filter(s=>(adh[s.id]||{}).s==='ate').length;
  const plan=on.reduce((a,s)=>a+slotKcal(s),0), eaten=on.filter(s=>(adh[s.id]||{}).s==='ate').reduce((a,s)=>a+slotKcal(s),0), g=targets();
  const dayNo=Math.floor((parseD(d)-parseD(p.start))/864e5)+1;
  let h='<div class="card pcard">'+head('Day '+dayNo+' of '+p.range+' · '+plan+' kcal planned'+(g.cal?' of '+g.cal+' goal':''))+
    '<div class="pbar"><i style="width:'+(on.length?Math.round(done/on.length*100):0)+'%"></i></div><div class="pmeta"><b>'+done+'/'+on.length+'</b> meals done'+(eaten?' · <b>'+eaten+'</b> kcal eaten':'')+'</div>';
  sl.forEach(s=>{
    const st=(adh[s.id]||{}).s||'', isNext=nx&&nx.s.id===s.id, due=isNext&&nx.due, foods=s.foods||[], kc=slotKcal(s);
    const th=foods.slice(0,4).map(f=>itemThumb(f,'sm')).join('')+(foods.length>4?'<div class="ft sm more">+'+(foods.length-4)+'</div>':'');
    const badge=st==='ate'?'<span class="badge ate">✅ Ate</span>':st==='later'?'<span class="badge later">⏳ Will eat</span>':st==='skip'?'<span class="badge skip">⏭ Skipped</span>':isNext?'<span class="badge up">'+(due?'⏰ Now':'Up next')+'</span>':'';
    let act='';
    if(s.on&&!st&&d<=t) act='<button class="pok" data-act="'+(d===t?'slot':'slotD')+'" data-s="'+s.id+'" data-d="'+d+'" data-a="ate" aria-label="Mark as eaten">✓</button>';
    h+='<div class="prow '+(st||'')+(isNext?' next':'')+(s.on?'':' off')+'">'+
      '<div class="ptime" data-act="slotEdit" data-s="'+s.id+'"><b>'+fmtTime(s.time).replace(/\s?(AM|PM)/i,'')+'</b><span>'+(/PM/i.test(fmtTime(s.time))?'PM':'AM')+'</span></div>'+
      '<div class="pbody" data-act="slotEdit" data-s="'+s.id+'"><div class="pt"><span class="pk">'+(KIND_EMO[skind(s)]||'🍽️')+'</span><b>'+esc(s.name)+'</b>'+badge+'</div>'+
      (foods.length?'<div class="pth">'+th+'</div><div class="pf">'+esc(foods.map(f=>shortName(f.name)).join(', '))+'</div>':'<div class="pf" style="color:#B45309">No foods yet — tap to add</div>')+'</div>'+
      '<div class="prt"><div class="pkc num">'+(kc||'')+(kc?'<small>kcal</small>':'')+'</div>'+act+'</div>'+
      (due?'<div class="acts pacts"><button class="act ate" data-act="slot" data-s="'+s.id+'" data-a="ate">✅ I ate it</button><button class="act later" data-act="slot" data-s="'+s.id+'" data-a="later">⏳ Will eat</button><button class="act skip" data-act="slot" data-s="'+s.id+'" data-a="skip">⏭ Skip</button></div>':'')+'</div>';
  });
  h+='<div class="pfoot"><button class="btn sec sm" data-act="tab" data-tab="plan">✏️ Edit plan</button><button class="btn sec sm" data-act="planChange">🔄 Change plan</button></div></div>';
  return h;
}

/* ── MEAL EDITOR (rename, retime, set meal type, change amounts, swap/remove/add foods) ── */
let _seId=null;
function openSlotEdit(sid){
  const s=slotById(sid); if(!s) return; _seId=sid;
  openSheet(sheetHead('✏️ Edit meal')+'<div class="sb" id="sebody"></div>',{full:true}); renderSlotEdit();
}
function seRow(s,it,i){
  const food=itemFood(it), u=food&&COUNTABLE_UNITS[food.id]; let qty;
  if(food&&it.id){
    const val=u?Math.max(1,Math.round((it.qty||u.g)/u.g)):Math.round(it.qty||defQty(food));
    qty='<div class="sq"><button data-act="seQty" data-i="'+i+'" data-d="-1" aria-label="Less">−</button><input type="number" inputmode="decimal" min="1" value="'+val+'" data-chg="seQtyIn" data-i="'+i+'"><button data-act="seQty" data-i="'+i+'" data-d="1" aria-label="More">＋</button></div><div class="sqx">'+esc(u?u.label:(isLiquid(food)?'ml':'grams'))+'</div>';
  } else qty='<div class="sqx">Fixed item — swap it to set the amount</div>';
  return '<div class="serow">'+itemThumb(it)+'<div class="sei"><b>'+(food?vtDot(food):'')+esc(shortName(it.name))+'</b><span>'+(it.cal||0)+' kcal · P '+(it.prot||0)+' · C '+(it.carb||0)+' · F '+(it.fat||0)+'</span>'+qty+'</div>'+
    '<div class="sea"><button data-act="seSwap" data-i="'+i+'" aria-label="Swap food">🔄</button><button data-act="seDel" data-i="'+i+'" aria-label="Remove food">🗑</button></div></div>';
}
function renderSlotEdit(){
  const s=slotById(_seId), box=$('sebody'); if(!s||!box) return;
  const kind=skind(s), kc=slotKcal(s), tot=(s.foods||[]).reduce((a,f)=>({p:a.p+(f.prot||0),c:a.c+(f.carb||0),f:a.f+(f.fat||0)}),{p:0,c:0,f:0});
  box.innerHTML=
    '<div class="serow2"><input class="si" id="seName" value="'+esc(s.name)+'" maxlength="24" data-chg="slotName" data-s="'+s.id+'" aria-label="Meal name"><input class="st" type="time" value="'+s.time+'" data-chg="seTime" data-s="'+s.id+'" aria-label="Meal time"></div>'+
    '<div class="lbl">Meal type</div><div class="kinds">'+Object.keys(KIND_NAME).map(k=>'<button class="kd'+(kind===k?' on':'')+'" data-act="seKind" data-k="'+k+'"><i>'+KIND_EMO[k]+'</i>'+KIND_NAME[k]+'</button>').join('')+'</div>'+
    '<div class="lbl">Food type shown when adding</div><div class="cats ftypes">'+FOOD_TYPES.map(([k,l])=>'<button class="cat ftp'+(pkType===k?' on':'')+'" data-act="seType" data-v="'+k+'">'+l+'</button>').join('')+'</div>'+
    '<div class="lbl">Foods in this meal <span class="num">'+(s.foods||[]).length+'</span></div>'+
    ((s.foods||[]).length?(s.foods||[]).map((it,i)=>seRow(s,it,i)).join(''):'<div class="empty" style="padding:18px"><i>🍽️</i>No foods yet — add some below.</div>')+
    '<button class="btn sec" style="margin-top:10px" data-act="seAdd">＋ Add food</button>'+
    '<div class="setot"><b class="num">'+kc+'</b> kcal <span>· P '+r1(tot.p)+'g · C '+r1(tot.c)+'g · F '+r1(tot.f)+'g</span></div>'+
    '<div class="sub" style="margin:2px 0 12px;text-align:center">Changes apply to this meal on every day of your plan.</div>'+
    '<button class="btn" data-act="seDone">Done</button><button class="btn red" style="margin-top:9px" data-act="seRemove">🗑 Remove this meal</button>';
}
function seSave(){saveState();syncReminders();renderSlotEdit();renderAll();}
function seSetQty(i,val){
  const s=slotById(_seId),it=s&&s.foods[i],food=itemFood(it); if(!it||!food||!it.id) return;
  const u=COUNTABLE_UNITS[food.id],grams=u?val*u.g:val; if(!(grams>0)) return;
  Object.assign(it,foodItem(food,grams),{t:it.t||Date.now()});
}
Object.assign(ACT,{
  slotEdit(el){openSlotEdit(el.dataset.s);},
  seKind(el){const s=slotById(_seId);if(!s)return;const old=skind(s),nk=el.dataset.k;if(s.name===KIND_NAME[old]||/^Meal \d+$/.test(s.name))s.name=KIND_NAME[nk];s.kind=nk;seSave();},
  seType(el){pkType=el.dataset.v;lsSet('ct_ftype',pkType);renderSlotEdit();},
  pkType(el){pkType=el.dataset.v;lsSet('ct_ftype',pkType);renderPickerCats();renderPickerList();},
  seQty(el){const s=slotById(_seId),i=+el.dataset.i,it=s&&s.foods[i],food=itemFood(it);if(!food)return;const u=COUNTABLE_UNITS[food.id];
    const cur=u?Math.round((it.qty||u.g)/u.g):Math.round(it.qty||defQty(food));const step=u?1:(isLiquid(food)?25:10);
    seSetQty(i,Math.max(u?1:step,cur+step*parseInt(el.dataset.d,10)));seSave();},
  seDel(el){const s=slotById(_seId);if(!s)return;s.foods.splice(+el.dataset.i,1);seSave();},
  seSwap(el){const s=slotById(_seId),i=+el.dataset.i;if(!s)return;
    openPicker('Swap '+shortName(s.foods[i].name),food=>openQty(food,g=>{s.foods[i]=foodItem(food,g);closeSheet();closeSheet();seSave();toast('Swapped to '+shortName(food.name));}));},
  seAdd(){const s=slotById(_seId);if(!s)return;
    openPicker('Add to '+s.name,food=>openQty(food,g=>{s.foods.push(foodItem(food,g));closeSheet();closeSheet();seSave();toast('Added '+shortName(food.name));}));},
  seDone(){closeAllSheets();renderAll();},
  seRemove(){if(!confirm('Remove this meal from your plan?'))return;const p=state.plan;p.slots=p.slots.filter(x=>x.id!==_seId);saveState();syncReminders();closeAllSheets();renderAll();toast('Meal removed');},
  planChange(){planTab='cur';closeAllSheets();go('plan');},
  planRenew(){const p=ensurePlan();p.start=today();saveState();syncReminders();renderAll();toast('Plan restarted from today');}
});
Object.assign(CHG,{
  seQtyIn(el){const v=parseFloat(el.value);if(!(v>0))return;seSetQty(+el.dataset.i,v);saveState();syncReminders();renderAll();
    const s=slotById(_seId),it=s&&s.foods[+el.dataset.i];const row=el.closest('.serow');if(row&&it){const sp=row.querySelector('.sei span');if(sp)sp.textContent=(it.cal||0)+' kcal · P '+(it.prot||0)+' · C '+(it.carb||0)+' · F '+(it.fat||0);}
    const tot=$('sebody')&&$('sebody').querySelector('.setot b');if(tot&&s)tot.textContent=slotKcal(s);},
  seTime(el){const s=slotById(el.dataset.s);if(s&&el.value){s.time=el.value;if(!s.kind){/* meal type follows the time unless chosen */}saveState();syncReminders();renderAll();}}
});

/* ── photo credits: curated photos + the food-photo library ── */
curatedCredits=function(){
  const first=Object.keys(typeof CURATED_CREDITS!=='undefined'?CURATED_CREDITS:{}).map(k=>{const c=CURATED_CREDITS[k];return {t:c.title,a:c.artist||'Wikimedia Commons',l:c.lic};});
  const show=list=>{
    const rows=list.map(c=>'<div class="foodrow"><div class="fi"><b>'+esc(c.t)+'</b><span>'+esc(c.a)+' · '+esc(c.l)+'</span></div></div>').join('');
    openSheet(sheetHead('📷 Photo credits')+'<div class="sb"><div class="sub">Food photos are from Wikimedia Commons and used under their open licences (CC BY, CC BY-SA, CC0 or public domain). Thank you to the photographers.</div>'+rows+'</div>',{full:true});
  };
  fetch('foodimg/credits.json').then(r=>r.json()).then(j=>show(first.concat(Object.keys(j).map(k=>({t:j[k].food+' — '+j[k].file.replace(/\.[a-z]+$/i,''),a:j[k].author||'Wikimedia Commons',l:j[k].license}))))).catch(()=>show(first));
};
