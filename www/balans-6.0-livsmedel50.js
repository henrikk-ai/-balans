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
#b50-search .b50-item{padding:11px 0;border-bottom:1px solid #e8eee9}
#b50-search .b50-item strong{display:block;font-size:13px}#b50-search .b50-item small{display:block;color:#627a6a;line-height:1.4;margin:4px 0}
#b50-search .b50-item button{padding:8px 11px;font-size:12px}
#b50-search .b50-note{font-size:12px;color:#687c70;line-height:1.45;margin:7px 0}
`;document.head.append(style);
const panel=document.createElement('details');panel.id='b50-search';
panel.innerHTML=`<summary>⌕ Sök livsmedel och ange mängd</summary><div class="b50-body"><p class="b50-note">Sök näringsvärden hos Livsmedelsverket eller använd snabbval offline. Kontrollera mängden innan du lägger till.</p><div class="b50-row"><div><label for="b50-query">Livsmedel</label><input id="b50-query" placeholder="T.ex. potatis kokt" autocomplete="off"></div><div><label for="b50-grams">Gram</label><input id="b50-grams" type="number" min="1" max="3000" value="100" step="1"></div></div><div class="b50-buttons"><button type="button" id="b50-official">Sök hos Livsmedelsverket</button><button type="button" class="secondary" id="b50-offline">Sök offline</button></div><p id="b50-status" class="b50-note" role="status" aria-live="polite"></p><div id="b50-results"></div><p class="b50-note">Officiella värden hämtas från Livsmedelsverkets databas. Offline-värden är ungefärliga och inte officiella.</p></div>`;
const save=$('addMeal');save.parentNode.insertBefore(panel,save);
const status=$('b50-status'),results=$('b50-results');
const offline=[['Ägg kokt',137,12.6,.7,9.5],['Havregryn',370,13,60,7],['Mjölk 1,5 %',47,3.5,4.8,1.5],['Kvarg naturell',67,12,4,.2],['Banan',90,1.1,20,.3],['Äpple',52,.3,12,.2],['Potatis kokt',83,1.8,18,.1],['Ris kokt',130,2.7,28,.3],['Pasta kokt',150,5.5,30,1],['Kycklingfilé tillagad',165,31,0,3.6],['Lax tillagad',208,20,0,13],['Broccoli',34,2.8,4,.4],['Morot',41,.9,10,.2],['Keso',95,12,3,4],['Blåbär',51,.7,11,.5]];
function grams(){const n=Number($('b50-grams').value);if(!Number.isFinite(n)||n<1||n>3000)throw Error('Ange 1–3000 gram.');return n}
function numeric(v){if(v===null||v===undefined||v==='')return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null}
function round(v){return Math.round(v*10)/10}
function apply(name,v){try{const g=grams();const keys=['calories','protein','carbs','fat'];if(keys.some(k=>numeric(v[k])===null))throw Error('Näringsvärden saknas för detta livsmedel.');const values=Object.fromEntries(keys.map(k=>[k,round(numeric(v[k])*g/100)]));const nameEl=$('mealName'),calEl=$('mealCalories');nameEl.value=(nameEl.value.trim()?nameEl.value.trim()+' + ':'')+name+' '+g+' g';calEl.value=round((numeric(calEl.value)||0)+values.calories);const old=window.balans60FoodDraft50||{protein:0,carbs:0,fat:0};const updated={protein:round(old.protein+values.protein),carbs:round(old.carbs+values.carbs),fat:round(old.fat+values.fat)};window.balans60FoodDraft50=updated;window.balans60SetNutritionFromFood?.(updated);status.textContent='Tillagt: '+name+' ('+g+' g). Granska måltiden och tryck Spara måltid.';panel.open=false;nameEl.scrollIntoView({behavior:'smooth',block:'nearest'});}catch(e){status.textContent=e.message}}
function clear(){results.replaceChildren()}
function row(name,detail,buttonLabel,onClick){const d=document.createElement('div');d.className='b50-item';const strong=document.createElement('strong');strong.textContent=name;const small=document.createElement('small');small.textContent=detail;const b=document.createElement('button');b.type='button';b.textContent=buttonLabel;b.addEventListener('click',onClick);d.append(strong,small,b);results.append(d);return {b,small}}
$('b50-offline').addEventListener('click',()=>{clear();const q=$('b50-query').value.trim().toLocaleLowerCase('sv');const rows=offline.filter(f=>f[0].toLocaleLowerCase('sv').includes(q));status.textContent=rows.length?rows.length+' ungefärliga offline-träffar.':'Inga träffar offline.';rows.forEach(f=>row(f[0],`Per 100 g: ${f[1]} kcal · protein ${f[2]} g · kolhydrater ${f[3]} g · fett ${f[4]} g`,'Lägg till',()=>apply(f[0],{calories:f[1],protein:f[2],carbs:f[3],fat:f[4]})))});
const SLV_WORKER='https://balans-ai.henrik-kusing.workers.dev';
async function api(path){const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),20000);try{const r=await fetch(SLV_WORKER+path,{signal:ctrl.signal});const j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.error||'HTTP '+r.status);return j}finally{clearTimeout(timer)}}
$('b50-official').addEventListener('click',async()=>{const q=$('b50-query').value.trim();if(q.length<2){status.textContent='Skriv minst två tecken.';return}clear();const b=$('b50-official');b.disabled=true;status.textContent='Söker hos Livsmedelsverket…';try{const foods=await api('/api/slv/search?q='+encodeURIComponent(q));if(!Array.isArray(foods))throw Error('Oväntat svar från servern.');status.textContent=foods.length?foods.length+' träffar. Välj rätt livsmedel.':'Inga träffar.';for(const food of foods.slice(0,30)){if(!food||!food.name||food.id===undefined)continue;const r=row(food.name,'Hämta officiella värden per 100 g','Visa näring',async()=>{r.b.disabled=true;r.small.textContent='Hämtar näringsvärden…';try{const v=await api('/api/slv/nutrients/'+encodeURIComponent(food.id));if(['calories','protein','carbs','fat'].some(k=>numeric(v?.[k])===null))throw Error('Kompletta näringsvärden saknas.');r.small.textContent=`Per 100 g: ${v.calories} kcal · protein ${v.protein} g · kolhydrater ${v.carbs} g · fett ${v.fat} g`;r.b.textContent='Lägg till '+grams()+' g';r.b.disabled=false;const replacement=r.b.cloneNode(true);r.b.replaceWith(replacement);replacement.addEventListener('click',()=>apply(food.name,v));}catch(e){r.small.textContent='Kunde inte hämta värden: '+e.message;r.b.disabled=false}});}}catch(e){status.textContent='Sökningen misslyckades: '+e.message+' Du kan använda Sök offline.'}finally{b.disabled=false}});
save.addEventListener('click',()=>{if($('mealName').value.trim()){window.balans60FoodDraft50=null}}, {capture:false});
})();
