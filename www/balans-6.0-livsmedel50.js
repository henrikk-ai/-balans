/* Balans 6.0 v5.0: Livsmedelsverket search and offline fallback. No storage migration. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const meal=$('mealName')?.closest('.card');if(!meal||$('b50-search'))return;
const style=document.createElement('style');style.textContent=`
#b50-search{margin:13px 0;border:1px solid #dce7de;border-radius:16px;overflow:hidden;background:#fff}
#b50-search>summary{list-style:none;padding:13px 14px;color:#1b553e;font-weight:800;cursor:pointer;display:flex;justify-content:space-between;gap:8px}
#b50-search>summary::-webkit-details-marker{display:none}
#b50-search>summary:after{content:'⌄'}#b50-search[open]>summary:after{content:'⌃'}
#b50-search .b50-body{padding:0 13px 13px}#b50-search label{font-size:12px;font-weight:700;display:block;margin:9px 0 4px}
#b50-search input{width:100%;box-sizing:border-box;padding:11px;border:1px solid #ccdcd0;border-radius:10px;background:#fff;font-size:16px}
#b50-search .b50-row{display:grid;grid-template-columns:minmax(0,1fr) 100px;gap:9px}
#b50-search .b50-buttons{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}
#b50-search button{background:#26654f;border:0;color:#fff;border-radius:11px;padding:10px 12px;font-weight:750;cursor:pointer}
#b50-search button.secondary{background:#e6efe8;color:#1b553e}#b50-search button:disabled{opacity:.55}
#b50-search .b50-item{padding:7px 0;border-bottom:1px solid #e8eee9}
#b50-search .b50-item strong{display:block;font-size:13px}#b50-search .b50-item small{display:block;color:#627a6a;line-height:1.4;margin:4px 0}
#b50-search .b50-item button{padding:7px 10px;font-size:12px}
#b50-search .b50-note{font-size:12px;color:#687c70;line-height:1.45;margin:7px 0}
#b50-draft{margin:12px 0;padding:12px;border:1px solid #dce7de;border-radius:12px}
.b50-draft-row{display:grid;grid-template-columns:minmax(0,1fr) 75px auto;gap:6px;align-items:center;margin:8px 0}.b50-draft-row input{min-width:0;width:100%}.b50-draft-row button{font-size:12px;padding:8px}
`;document.head.append(style);
const panel=document.createElement('details');panel.id='b50-search';
panel.innerHTML=`<summary>⌕ Sök livsmedel och ange mängd</summary><div class="b50-body"><p class="b50-note">Sök näringsvärden hos Livsmedelsverket eller använd snabbval offline. Kontrollera mängden innan du lägger till.</p><div class="b50-row"><div><label for="b50-query">Livsmedel</label><input id="b50-query" placeholder="T.ex. potatis kokt" autocomplete="off"></div><div><label for="b50-grams">Gram</label><input id="b50-grams" type="number" min="1" max="3000" value="100" step="1"></div></div><div class="b50-buttons"><button type="button" id="b50-official">Sök hos Livsmedelsverket</button><button type="button" class="secondary" id="b50-offline">Sök offline</button></div><p id="b50-status" class="b50-note" role="status" aria-live="polite"></p><div id="b50-results"></div><p class="b50-note">Officiella värden hämtas från Livsmedelsverkets databas. Offline-värden är ungefärliga och inte officiella.</p></div>`;
const save=$('addMeal');save.parentNode.insertBefore(panel,save);
const status=$('b50-status'),results=$('b50-results');
const feedback=document.createElement('p');feedback.className='b50-note';feedback.setAttribute('role','status');panel.after(feedback);
const fmt=n=>Number(n).toLocaleString('sv-SE',{maximumFractionDigits:1});
const norm=s=>String(s).trim().toLocaleLowerCase('sv-SE');
function rank(name,q){const n=norm(name),t=norm(q);return n===t?0:n.startsWith(t+' ')?1:n.startsWith(t)?2:3}
function sortRows(rows,q){return rows.sort((a,b)=>rank(a.name,q)-rank(b.name,q)||a.name.length-b.name.length||a.name.localeCompare(b.name,'sv'));}

const offline=[['Ägg kokt',137,12.6,.7,9.5],['Havregryn',370,13,60,7],['Mjölk 1,5 %',47,3.5,4.8,1.5],['Kvarg naturell',67,12,4,.2],['Banan',90,1.1,20,.3],['Äpple',52,.3,12,.2],['Potatis kokt',83,1.8,18,.1],['Ris kokt',130,2.7,28,.3],['Pasta kokt',150,5.5,30,1],['Kycklingfilé tillagad',165,31,0,3.6],['Lax tillagad',208,20,0,13],['Broccoli',34,2.8,4,.4],['Morot',41,.9,10,.2],['Keso',95,12,3,4],['Blåbär',51,.7,11,.5]];
function grams(){const n=Number($('b50-grams').value);if(!Number.isFinite(n)||n<1||n>3000)throw Error('Ange 1–3000 gram.');return n}
function numeric(v){if(v===null||v===undefined||v==='')return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null}
function round(v){return Math.round(v*10)/10}
function scaled(v){const g=grams(),keys=['calories','protein','carbs','fat'];if(keys.some(k=>numeric(v?.[k])===null))throw Error('Näringsvärden saknas.');return Object.fromEntries(keys.map(k=>[k,round(numeric(v[k])*g/100)]))}
const ingredients=[];
const draft=document.createElement('div');draft.id='b50-draft';draft.hidden=true;panel.before(draft);
const keys=['calories','protein','carbs','fat'];
const nameEl=$('mealName'),calEl=$('mealCalories');let generatedName='';
function totals(){return Object.fromEntries(keys.map(k=>[k,round(ingredients.reduce((sum,i)=>sum+numeric(i.v[k])*i.g/100,0))]));}
function renderDraft(){
 const t=totals(),nextName=ingredients.map(i=>i.name+' '+fmt(i.g)+' g').join(' + ');
 if(!nameEl.value.trim()||nameEl.value===generatedName)nameEl.value=nextName;
 generatedName=nextName;calEl.value=ingredients.length?String(t.calories):'';calEl.readOnly=ingredients.length>0;
 window.balans60SetNutritionFromFood(ingredients.length?t:{protein:null,carbs:null,fat:null});
 draft.replaceChildren();draft.hidden=!ingredients.length;
 if(!ingredients.length){feedback.textContent='';return;}
 const heading=document.createElement('strong');heading.textContent='Ingredienser';draft.append(heading);
 ingredients.forEach((i,index)=>{const line=document.createElement('div');line.className='b50-draft-row';const label=document.createElement('label');label.textContent=i.name+' · '+fmt(i.v.calories*i.g/100)+' kcal';const weight=document.createElement('input');weight.type='number';weight.min='1';weight.max='3000';weight.value=i.g;weight.setAttribute('aria-label','Gram '+i.name);weight.addEventListener('change',()=>{const n=Number(weight.value);if(!Number.isFinite(n)||n<1||n>3000){weight.value=i.g;return;}i.g=n;renderDraft();});const remove=document.createElement('button');remove.type='button';remove.textContent='Ta bort';remove.className='btn secondary';remove.addEventListener('click',()=>{ingredients.splice(index,1);renderDraft();});line.append(label,weight,remove);draft.append(line);});
 feedback.textContent='Totalt: '+fmt(t.calories)+' kcal · protein '+fmt(t.protein)+' g · kolhydrater '+fmt(t.carbs)+' g · fett '+fmt(t.fat)+' g. Spara måltiden när du är klar.';
}
window.balansFoodHasDraft=()=>ingredients.length>0;
window.balansFoodReset=()=>{ingredients.length=0;generatedName='';draft.replaceChildren();draft.hidden=true;calEl.readOnly=false;feedback.textContent='';};
function apply(name,v){try{const g=grams();scaled(v);if(typeof window.balans60SetNutritionFromFood!=='function')throw Error('Måltidskopplingen saknas.');if(save.disabled||$('analyzePhoto60').disabled)throw Error('Vänta tills pågående åtgärd är klar.');if(!ingredients.length&&(calEl.value!==''||!$('photoPreview').hidden))throw Error('Spara eller rensa den pågående måltiden innan du bygger en ny med ingredienser.');ingredients.push({name,g,v});renderDraft();panel.open=false;draft.scrollIntoView({block:'nearest'});}catch(e){status.textContent=e.message;feedback.textContent=e.message;}}
let generation=0,refreshers=[];
function clear(){generation++;refreshers=[];results.replaceChildren()}
function row(food){const d=document.createElement('div');d.className='b50-item';const strong=document.createElement('strong');strong.textContent=food.name;const small=document.createElement('small');const b=document.createElement('button');b.type='button';let v=food.values||null;const gen=generation;
function update(){if(!v){small.textContent='Hämta officiella näringsvärden';b.textContent='Visa näring';return}try{const g=grams(),x=scaled(v);small.textContent=`${fmt(g)} g: ${fmt(x.calories)} kcal · protein ${fmt(x.protein)} g · kolhydrater ${fmt(x.carbs)} g · fett ${fmt(x.fat)} g`;b.textContent='Lägg till '+fmt(g)+' g';}catch(e){small.textContent=e.message;b.textContent='Lägg till';}}
b.addEventListener('click',async e=>{e.preventDefault();if(v){apply(food.name,v);return}b.disabled=true;small.textContent='Hämtar näringsvärden…';try{const data=await api('/api/slv/nutrients/'+encodeURIComponent(food.id));if(gen!==generation)return;if(['calories','protein','carbs','fat'].some(k=>numeric(data?.[k])===null))throw Error('Kompletta näringsvärden saknas.');v=data;update()}catch(e){small.textContent='Kunde inte hämta värden: '+e.message}finally{b.disabled=false}});refreshers.push(update);update();d.append(strong,small,b);results.append(d);}
$('b50-grams').addEventListener('input',()=>refreshers.forEach(fn=>fn()));
function show(rows,q,offlineMode=false){clear();sortRows(rows,q);let count=0;const more=document.createElement('button');more.type='button';more.className='secondary';function next(){more.remove();rows.slice(count,count+5).forEach(row);count=Math.min(count+5,rows.length);status.textContent=rows.length?`Visar ${count} av ${rows.length} ${offlineMode?'offline-':''}träffar.`:'Inga träffar.';if(count<rows.length){more.textContent='Visa fler ('+(rows.length-count)+')';results.append(more)}}more.addEventListener('click',next);next()}
$('b50-offline').addEventListener('click',()=>{const q=norm($('b50-query').value);show(offline.filter(f=>norm(f[0]).includes(q)).map(f=>({name:f[0],values:{calories:f[1],protein:f[2],carbs:f[3],fat:f[4]}})),q,true)});
const SLV_WORKER='https://balans-ai.henrik-kusing.workers.dev';
async function api(path){const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),20000);try{const r=await fetch(SLV_WORKER+path,{signal:ctrl.signal});const j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.error||'HTTP '+r.status);return j}finally{clearTimeout(timer)}}
$('b50-official').addEventListener('click',async()=>{const q=$('b50-query').value.trim();if(q.length<2){status.textContent='Skriv minst två tecken.';return}clear();const gen=generation,b=$('b50-official');b.disabled=true;status.textContent='Söker hos Livsmedelsverket…';try{const foods=await api('/api/slv/search?q='+encodeURIComponent(q));if(gen!==generation)return;if(!Array.isArray(foods))throw Error('Oväntat svar från servern.');show(foods.filter(f=>f&&f.name&&f.id!==undefined),q)}catch(e){if(gen===generation)status.textContent='Sökningen misslyckades: '+e.message+' Du kan använda Sök offline.'}finally{b.disabled=false}});
const observer=new MutationObserver(()=>{if(!$('mealName').value.trim()&&!$('mealCalories').value)feedback.textContent=''});observer.observe($('aiPhotoStatus60'),{childList:true,subtree:true});
})();
