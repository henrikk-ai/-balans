/* Balans 6.5 – tomma lägen: Kom igång-kort på startsidan och tydligare texter när mål eller värden saknas. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const DATA_KEY='balans60_beta_personal_v1';
const HIDE_KEY='balans65_kom_igang_dold';

const style=document.createElement('style');
style.textContent=`
 .b65-start{border:1px solid #cfe0d4;background:linear-gradient(180deg,#fff,#f6faf5)}
 .b65-start .b65-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
 .b65-start .b65-progress{font-size:13px;color:#536d5e;white-space:nowrap}
 .b65-start p.b65-lead{margin:4px 0 10px;color:#536d5e;font-size:14px}
 .b65-step{display:flex;align-items:center;gap:12px;width:100%;padding:12px 4px;border:0;border-top:1px solid #e3ece5;background:none;
  font:inherit;text-align:left;color:#173d32;cursor:pointer}
 .b65-step:first-of-type{border-top:0}
 .b65-dot{flex:0 0 26px;height:26px;border-radius:50%;border:2px solid #9fbfac;display:grid;place-items:center;font-size:14px;font-weight:800;color:#fff}
 .b65-step.done .b65-dot{background:#26654f;border-color:#26654f}
 .b65-step.done .b65-text strong{text-decoration:line-through;color:#6d8175}
 .b65-text{flex:1 1 auto;min-width:0}
 .b65-text strong{display:block;font-size:15px}
 .b65-text small{display:block;color:#6d8175;font-size:13px;margin-top:2px}
 .b65-arrow{color:#26654f;font-size:20px;font-weight:700}
 .b65-step.done .b65-arrow{visibility:hidden}
 .b65-hide{margin-top:6px;border:0;background:none;color:#536d5e;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer;padding:6px 0}
 .b65-muted{font-size:15px!important;font-weight:600!important;color:#6d8175!important}
`;
document.head.append(style);

function read(){try{return JSON.parse(localStorage.getItem(DATA_KEY)||'null')||{};}catch{return {};}}
function hidden(){try{return localStorage.getItem(HIDE_KEY)==='1';}catch{return false;}}
function navigate(view,focusId){
 if(typeof window.go==='function')window.go(view);else document.querySelector(`[data-go="${view}"]`)?.click();
 if(focusId)setTimeout(()=>{const el=$(focusId);if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.focus({preventScroll:true});}},150);
}
function status(){
 const d=read(),p=d.profile||{};
 const goals=[p.goal,p.calories,p.steps].some(v=>Number(v)>0);
 const weight=Array.isArray(d.weights)&&d.weights.length>0;
 const meal=Array.isArray(d.meals)&&d.meals.length>0;
 return [
  {done:goals,title:'Sätt dina mål',text:'Målvikt, kalorier per dag och steg.',go:()=>navigate('profile','goalWeight')},
  {done:weight,title:'Registrera din vikt',text:'Så kan Balans visa din utveckling.',go:()=>navigate('weight','newWeight')},
  {done:meal,title:'Registrera din första måltid',text:'Skriv vad du åt eller ta ett foto.',go:()=>navigate('home','mealName')}
 ];
}
function renderStart(){
 const home=$('home');if(!home)return;
 let card=$('b65-start');
 const steps=status(),done=steps.filter(s=>s.done).length;
 if(hidden()||done===steps.length){card?.remove();return;}
 if(!card){
  card=document.createElement('div');card.className='card b65-start';card.id='b65-start';
  const anchor=home.querySelector(':scope>.b64-date')||home.querySelector(':scope>h2');
  if(anchor)anchor.after(card);else home.prepend(card);
 }
 card.replaceChildren();
 const head=document.createElement('div');head.className='b65-head';
 const title=document.createElement('div');title.className='title';title.textContent='Kom igång';
 const progress=document.createElement('span');progress.className='b65-progress';progress.textContent=`${done} av ${steps.length} klara`;
 head.append(title,progress);
 const lead=document.createElement('p');lead.className='b65-lead';lead.textContent='Tre snabba steg så får du ut mest av Balans.';
 card.append(head,lead);
 for(const s of steps){
  const b=document.createElement('button');b.type='button';b.className='b65-step'+(s.done?' done':'');
  b.setAttribute('aria-label',s.title+(s.done?', klart':''));
  const dot=document.createElement('span');dot.className='b65-dot';dot.textContent=s.done?'✓':'';dot.setAttribute('aria-hidden','true');
  const text=document.createElement('span');text.className='b65-text';
  const strong=document.createElement('strong');strong.textContent=s.title;const small=document.createElement('small');small.textContent=s.text;
  text.append(strong,small);
  const arrow=document.createElement('span');arrow.className='b65-arrow';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');
  b.append(dot,text,arrow);
  if(!s.done)b.addEventListener('click',s.go);else b.disabled=true;
  card.append(b);
 }
 const hide=document.createElement('button');hide.type='button';hide.className='b65-hide';hide.textContent='Dölj guiden';
 hide.addEventListener('click',()=>{try{localStorage.setItem(HIDE_KEY,'1');}catch{}card.remove();});
 card.append(hide);
}

/* Texter när mål saknas. Skriver bara över de tomma standardtexterna, så riktiga värden lämnas orörda. */
const EMPTY_GOAL=/^Mål:\s*(0|–)(\s*steg)?$/;
function fixTexts(){
 for(const id of ['stepGoalLabel','b38-today-goal']){
  const el=$(id);if(el&&EMPTY_GOAL.test(el.textContent.trim()))el.textContent='Inget stegmål satt';
 }
 const cal=$('calGoal');if(cal&&/^Dagsmål:\s*(0|–)(\s*kcal)?$/.test(cal.textContent.trim()))cal.textContent='Inget dagsmål satt';
 const wg=$('weightGoal');if(wg){const t=wg.textContent.trim(),empty=t==='– kg'||t==='Ej satt';wg.classList.toggle('b65-muted',empty);if(empty)wg.textContent='Ej satt';}
 for(const strong of document.querySelectorAll('#b40-summary-card strong')){
  const t=strong.textContent.trim();strong.classList.toggle('b65-muted',t==='Ej registrerat');
 }
}

let queued=false;
function update(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;try{fixTexts();renderStart();}catch(e){console.warn('Balans 6.5',e);}});}
function init(){
 update();
 // Appens egna render() skriver om texterna; följ ändringarna och uppdatera efteråt.
 const main=document.querySelector('main');
 if(main)new MutationObserver(muts=>{if(muts.some(m=>!m.target.closest?.('#b65-start')))update();}).observe(main,{subtree:true,childList:true,characterData:true});
 document.addEventListener('click',e=>{if(e.target.closest?.('#saveProfile,#addWeight,#addMeal,[data-go]'))setTimeout(update,50);});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
