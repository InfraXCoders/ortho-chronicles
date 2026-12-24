// Drives the Calorie Tracker through its screens (in English) and records every piece of text it shows.  node tools/i18n/harvest.js
const fs = require('fs'), path = require('path'); const { launch, sleep } = require('../../../book-reader/tools/cdp-lib');
const STEPS = [
 ['wizard', `openWizard(); for(let i=0;i<10;i++){ await w(80); if(WZ[wz.i]&&WZ[wz.i].k==='name') wz.d.name='Asha'; try{ ACT.wzNext(); }catch(e){} await w(120);} `],
 ['home', `go('home'); await w(400); toast('x');`],
 ['seed', `state.name='Asha'; state.diet='veg'; const t=today(); [0,1,2,3,4,5,6].forEach(i=>{const d=addDays(t,-i); const f=FOODS.slice(i*7,i*7+4); f.forEach((x,j)=>addFoodToLog(foodItem(x,100+j*20),['breakfast','lunch','snacks','dinner'][j%4],d)); addWater(300,d);}); state.weights=[{date:addDays(t,-20),w:72},{date:addDays(t,-10),w:71},{date:t,w:70.4}]; saveState(); renderAll();`],
 ['home2', `go('home'); await w(500); selDate=addDays(today(),-1); renderAll(); await w(300); selDate=today(); renderAll(); await w(200);`],
 ['homewater', `try{ACT.water({dataset:{ml:'200'}});}catch(e){} try{ACT.waterUndo();}catch(e){} await w(200)`],
 ['diary', `go('diary'); await w(500); selDate=addDays(today(),-2); renderAll(); await w(300); selDate=today();renderAll();`],
 ['progress', `go('progress'); await w(400); for(const r of [7,14,30,90]){ try{ACT.progRange({dataset:{v:String(r)}});}catch(e){} await w(250);} `],
 ['more', `moreSheet(); await w(300); closeAllSheets(); window.ctUser={displayName:'Asha Kaur',email:'asha@example.com'}; moreSheet(); await w(300); closeAllSheets(); window.ctUser=null;`],
 ['goal', `goalSheet(); await w(300); closeAllSheets();`],
 ['fotd', `fotdSheet(); await w(300); closeAllSheets(); FOTD.forEach((f,i)=>{ openSheet('<div class="sb"><div class="card fotd"><h4>'+f.n+'</h4><div class="sub">'+f.s+'</div><p>'+f.b+'</p></div></div>'); }); await w(300); closeAllSheets();`],
 ['weight', `weightSheet(); await w(300); closeAllSheets();`],
 ['custom', `addCustomFoodSheet({name:'Test'}); await w(300); closeAllSheets();`],
 ['picker', `logWithPicker('breakfast'); await w(400); pk.q='zzzzqq'; renderPickerList(); await w(300); pk.q=''; for(const c of CATS){ pk.cat=c; renderPickerCats(); renderPickerList(); await w(60);} pk.q='a'; pk.cat='all'; renderPickerList(); await w(200); closeAllSheets();`],
 ['qty', `openQty(FOODS[0],()=>{}); await w(300); closeAllSheets(); for(const id of Object.keys(COUNTABLE_UNITS).slice(0,200)){ const f=FOODS.find(x=>x.id===id); if(f){ openQty(f,()=>{}); await w(15); closeAllSheets(); } } openQty(FOODS.find(x=>x.cat==='beverage'),()=>{}); await w(200); closeAllSheets();`],
 ['plan', `go('plan'); await w(400); createPlan(5); await w(500); planTab='sched'; renderPlan(); await w(300); planTab='cur'; renderPlan(); await w(400); planTab='rem'; renderPlan(); await w(400); planTab='sched'; renderPlan();`],
 ['plan2', `try{ACT.planRange({dataset:{v:'14'}});}catch(e){} await w(300); try{ACT.smart();}catch(e){} await w(400); closeAllSheets(); try{ACT.customizeDay();}catch(e){} await w(400); closeAllSheets(); const s=slotsFor(today())[0]; if(s){ openSlotEdit(s.id); await w(400); closeAllSheets(); showReminder('meal',s); await w(300); closeAllSheets(); } showReminder('water'); await w(300); closeAllSheets();`],
 ['plan3', `for(const g of ['lose','maintain','gain']) for(const d of ['veg','nonveg','vegan']){ try{ACT.cpGoal({dataset:{v:g}});}catch(e){} try{ACT.cpDiet({dataset:{v:d}});}catch(e){} renderPlan(); await w(60);} `],
 ['homeplan', `createPlan(5); go('home'); await w(700); const sl=slotsFor(today()); if(sl[0]){ markSlot(today(),sl[0].id,'ate'); } if(sl[1]){ markSlot(today(),sl[1].id,'later'); } if(sl[2]){ markSlot(today(),sl[2].id,'skip'); } renderAll(); await w(500); curatedMeal='lunch'; renderHome(); await w(300); go('progress'); await w(500); go('plan'); planTab='sched'; renderPlan(); await w(300); selDate=addDays(today(),1); renderAll(); await w(300); selDate=today(); go('home');`],
 ['curated', `planTab='cur'; go('plan'); renderPlan(); await w(300); curatedCredits(); await w(300); closeAllSheets(); try{showWhatsNew();}catch(e){} await w(300); closeAllSheets(); try{updSheet('Update ready','Version 5','<i>x</i>','<button class="btn">x</button>');}catch(e){} closeAllSheets(); CURATED.forEach(c=>{}); `],
 ['scan', `openScanner('barcode'); await w(400); for(const n of ['NotAllowedError','NotFoundError','NotReadableError','unsupported','x']){ camFail(n); await w(100);} setScanMode('photo',true); await w(200); setScanMode('barcode',true); for(const s of ['loading','scanning','error']){ setScanStatus(s,'Looking up'); } showNotFound('8901234567890'); await w(300); showBarcodeResult({name:'Test Biscuit',cal:0,prot:1,carb:2,fat:3,brand:'ABC',per:'100 g'}); await w(300); showAIResults([{id:FOODS[0].id,p:.6}]); await w(300); showAIResults([]); await w(300); closeScanner(); `],
 ['reset', `toast('Link copied — paste it to friends 📋'); toast('Notifications are not supported in this browser'); await w(300);`]
];
(async () => {
  const LANG = process.argv[2] || 'en';
  const h = await launch(9371, 'http://localhost:3456/calorie-tracker.html?harvest=1');
  await h.send('Page.enable');
  await h.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__ctH=new Set();localStorage.setItem('ct_lang','"+LANG+"');localStorage.removeItem('ct_state');" });
  await h.send('Page.reload'); await sleep(5000);
  const log = [];
  for (const [name, code] of STEPS) {
    const r = await h.ev(`(async()=>{const w=m=>new Promise(r=>setTimeout(r,m));try{${code}}catch(e){return 'ERR '+(e&&e.message)}return 'ok'})()`, 60000);
    log.push(name + ': ' + (typeof r === 'string' ? r : JSON.stringify(r)));
  }
  const all = await h.ev(LANG==='en'?'JSON.stringify([...window.__ctH])':'JSON.stringify(CT_I18N.missing)', 30000);
  fs.writeFileSync(path.join(__dirname, LANG==='en'?'harvest.json':'missing-'+LANG+'.json'), all);
  console.log(log.join('\n')); console.log('strings', JSON.parse(all).length, h.logs.slice(0, 6));
  await h.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
