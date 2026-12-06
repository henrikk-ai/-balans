/* Balans 6.4 – layout: kompakt rubrik, hälsning på startsidan, färre dubbletter och ny ordning i Profil.
   Flyttar befintliga element med append()/after(). Inga fält, lyssnare eller data återskapas. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const STYLE_ID='b64-layout-style';
if(!$(STYLE_ID)){
 const style=document.createElement('style');style.id=STYLE_ID;
 style.textContent=`
  /* Kompakt rubrik: bara appens namn, ingen version eller slogan. */
  header{padding:14px 20px 14px!important;border-radius:0 0 20px 20px!important}
  header h1{font-size:20px!important;letter-spacing:.2px}
  header p{display:none!important}

  /* Startsidan: hälsning och datum i stället för två rubriker. */
  #home>h2.b64-greeting{margin:18px 0 2px}
  #home>.b64-date{margin:0 0 14px;color:#536d5e;font-size:14px}
  #home>.b34-kicker{display:none!important}

  /* Måltidskortet: samla AI-delen i en egen ruta. */
  .b64-ai{margin:14px 0 4px;padding:12px 14px;border-radius:14px;background:#f2f6f1;border:1px solid #dce6dd}
  .b64-ai-title{font-weight:800;font-size:14px;color:#173d32;margin-bottom:4px}
  .b64-ai .b64-ai-badge{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:20px;background:#26654f;color:#fff;font-size:11px;font-weight:700;vertical-align:1px}
  .b64-ai p{margin:4px 0}
  .b64-ai label{display:flex;gap:8px;align-items:flex-start;font-weight:600;font-size:14px;margin:10px 0 4px}
  .b64-ai label input{width:auto!important;margin-top:2px}
  .b64-ai .actions{margin-top:8px}

  /* Mat: dölj det äldre statistikkortet, Kalorier och näring visar samma sak. */
  #food #b34-food{display:none!important}
  .b64-version{margin:22px 0 8px;text-align:center;color:#6d8175;font-size:12px}
 `;
 document.head.append(style);
}

const DAY=new Intl.DateTimeFormat('sv-SE',{weekday:'long',day:'numeric',month:'long'});
function greeting(){
 const home=$('home');if(!home)return;
 const h2=home.querySelector(':scope>h2');if(!h2)return;
 h2.classList.add('b64-greeting');
 const name=String($('profileName')?.value||'').trim().split(/\s+/)[0];
 h2.textContent=name?`Hej ${name}!`:'Hej!';
 let date=home.querySelector(':scope>.b64-date');
 if(!date){date=document.createElement('p');date.className='b64-date';h2.after(date);}
 const text=DAY.format(new Date());
 date.textContent=text.charAt(0).toUpperCase()+text.slice(1);
}

function mealCard(){
 const status=$('aiPhotoStatus60'),analyze=$('analyzePhoto60'),consent=$('aiConsent60');
 const premium=$('b62-photo-premium');
 if(!status||!analyze||!consent||$('b64-ai'))return;
 const box=document.createElement('div');box.className='b64-ai';box.id='b64-ai';
 const title=document.createElement('div');title.className='b64-ai-title';
 title.textContent='Analysera fotot med AI';
 const badge=document.createElement('span');badge.className='b64-ai-badge';badge.textContent='Premium';title.append(badge);
 // Ta bort den ensamma etiketten "Foto", som inte hör till något fält.
 const card=analyze.closest('.card');
 for(const label of card?card.querySelectorAll('label'):[])if(!label.control&&!label.querySelector('input')&&label.textContent.trim()==='Foto')label.remove();
 const anchor=premium||consent.closest('label')||analyze;
 anchor.before(box);
 box.append(title);
 if(premium)box.append(premium);
 const consentLabel=consent.closest('label');if(consentLabel)box.append(consentLabel);
 const actions=analyze.closest('.actions');box.append(actions||analyze);
 box.append(status);
 const nameLabel=$('mealName')?.previousElementSibling;
 if(nameLabel&&nameLabel.tagName==='LABEL')nameLabel.textContent='Vad åt du?';
}

function profileOrder(){
 const profile=$('profile');if(!profile)return;
 const h2=profile.querySelector(':scope>h2');if(h2)h2.textContent='Profil';
 const premium=$('b62-premium');
 const goals=$('profileName')?.closest('.card');
 const backup=$('backupFile')?.closest('.card');
 // append() flyttar korten: Premium, Mina mål och sist Säkerhetskopia.
 for(const card of [premium,goals,backup])if(card&&card.parentElement===profile)profile.append(card);
}

function versionFooter(){
 const profile=$('profile');if(!profile||$('b64-version'))return;
 const v=window.BALANS_VERSION||{};
 if(!v.version)return;
 const p=document.createElement('p');p.className='b64-version';p.id='b64-version';
 p.textContent='Balans version '+v.version+(v.build?' (bygge '+v.build+')':'');
 profile.append(p);
}
function init(){
 try{mealCard();}catch(e){console.warn('Balans 6.4 måltidskort',e);}
 try{profileOrder();}catch(e){console.warn('Balans 6.4 profil',e);}
 try{versionFooter();}catch(e){console.warn('Balans 6.4 version',e);}
 greeting();
 // Uppdatera hälsningen när namnet sparas eller när man byter flik.
 document.addEventListener('click',e=>{if(e.target.closest?.('#saveProfile,[data-go]'))setTimeout(greeting,0);});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)greeting();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
