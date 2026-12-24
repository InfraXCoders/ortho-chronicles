// Lists the user-visible text pieces in the Calorie Tracker code (string literals split at HTML tags).
const fs=require('fs'),path=require('path');
const files=['ct-app.js','ct-core.js','ct-plan.js','ct-charts.js','ct-scan.js','ct-scan-ai.js','ct-meals.js','ct-fotd.js','ct-curated.js'];
const out=new Map();
const add=(s,f)=>{s=s.replace(/\\n/g,' ').replace(/\\'/g,"'").replace(/\s+/g,' ').trim();if(!/[A-Za-z]{2}/.test(s))return;if(/^[a-z][a-zA-Z0-9_-]*$/.test(s)&&!/ /.test(s)&&s.length<14&&s===s.toLowerCase())return;if(!out.has(s))out.set(s,f)};
for(const f of files){const src=fs.readFileSync(f,'utf8');
 const re=/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;let m;
 while((m=re.exec(src))){const lit=m[1]??m[2]??m[3];
  for(const piece of lit.split(/<[^>]*>|\$\{[^}]*\}/)){add(piece,f)}}}
const html=fs.readFileSync('calorie-tracker.html','utf8').split('<div class="seo-wrap">')[0].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'');
for(const m of html.matchAll(/>([^<>]+)</g))add(m[1],'html');
for(const m of html.matchAll(/(?:aria-label|placeholder|title)="([^"]+)"/g))add(m[1],'html');
const list=[...out].filter(([s])=>!/^(https?:|[#.\w-]+\s*[:{])/.test(s)&&!/;\s*$/.test(s)&&!/^[\w-]+(:[^ ]+;?\s*)+$/.test(s));
fs.writeFileSync('tools/i18n/strings.json',JSON.stringify(list.map(([s,f])=>s),null,0));
console.log(list.length);const by={};list.forEach(([s,f])=>by[f]=(by[f]||0)+1);console.log(by);
