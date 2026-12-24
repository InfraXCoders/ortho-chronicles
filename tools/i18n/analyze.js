const fs=require('fs'),vm=require('vm');
const src=['ct-data.js','ct-curated.js','ct-fotd.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
const ctx={setTimeout:()=>0,window:{},document:{addEventListener(){}},localStorage:{getItem(){return null}},navigator:{},console};vm.createContext(ctx);try{vm.runInContext(src.replace(/\bconst /g,'var ').replace(/\blet /g,'var '),ctx);}catch(e){console.log('note',e.message)}
const foodNames=new Set(ctx.FOODS.map(f=>f.name));
const dataStr=new Set();
(ctx.FOTD||[]).forEach(f=>[f.n,f.s,f.b].forEach(x=>dataStr.add(x)));
(ctx.CURATED||[]).forEach(c=>[c[0],c[3]].forEach(x=>dataStr.add(x)));
for(const k in ctx.CAT_LABELS)dataStr.add(ctx.CAT_LABELS[k]);
const norm=s=>s.replace(/\d+(?:[.,]\d+)?/g,'{n}');
const h=JSON.parse(fs.readFileSync('tools/i18n/harvest.json','utf8'));
const planFoods=new Set();
for(const g in ctx.PLANS)for(const d in ctx.PLANS[g]){const p=ctx.PLANS[g][d];dataStr.add(p.title);p.meals.forEach(m=>{dataStr.add(m.time);m.foods.forEach(x=>planFoods.add(x))})}
const units=new Set(Object.values(ctx.COUNTABLE_UNITS).map(u=>u.label));
const ui=new Map();
for(const s of h){ if(foodNames.has(s)||dataStr.has(s)||planFoods.has(s))continue; if(!/[A-Za-z]{2}/.test(s))continue;
  const n=norm(s); if(!ui.has(n))ui.set(n,s);}
fs.writeFileSync('tools/i18n/ui-harvest.json',JSON.stringify([...ui.keys()]));
fs.writeFileSync('tools/i18n/data-sets.json',JSON.stringify({foods:ctx.FOODS.map(f=>[f.id,f.name]),fotd:ctx.FOTD.map(f=>[f.n,f.s,f.b]),curated:ctx.CURATED.map(c=>[c[0],c[3]]),cat:ctx.CAT_LABELS,planFoods:[...planFoods],planMeta:Object.values(ctx.PLANS).flatMap(g=>Object.values(g).flatMap(p=>[p.title,...p.meals.map(m=>m.time)])),units:[...units]}));
console.log('harvested',h.length,'foods',ctx.FOODS.length,'ui templates',ui.size,'planFoods',planFoods.size,'units',units.size);
