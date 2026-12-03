/* Balans 6.2 – StoreKit 2 Premium. Endast AI-foto kräver köp. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const ENDPOINT='https://balans-ai.henrik-kusing.workers.dev';
let entitlement=null, busy=false, generation=0;
function plugin(){return window.Capacitor?.Plugins?.BalansPremium || null;}
function message(text){const e=$('b62-premium-status');if(e)e.textContent=text;const active=!!entitlement && Number(entitlement.expiresAt)>Date.now();const photo=$('b62-photo-premium');if(photo)photo.textContent=active?'Balans Premium är aktivt – AI-fotoanalys ingår.':'AI-fotoanalys ingår i Balans Premium. Starta eller återställ abonnemang under Profil.';const buy=$('b62-buy');if(buy)buy.hidden=active;}
function errorText(e){return e?.message || String(e);}
function apply(result, fallback){
 entitlement=result?.active && Number(result.expiresAt)>Date.now() && (result.originalTransactionId || result.transactionId) ? result : null;
 message(entitlement?'Premium aktivt – AI-fotoanalys är tillgänglig.':fallback);
 return entitlement;
}
async function refresh(){
 if(busy)return entitlement;
 const seq=++generation, api=plugin();
 if(!api){entitlement=null;message('Premiumköp fungerar endast i iPhone-appen.');return null;}
 try {const result=await api.status();if(seq!==generation)return entitlement;
 return apply(result,'Inget aktivt Premium-abonnemang hittades.');
 }catch(e){if(seq===generation){entitlement=null;message('Kunde inte kontrollera Premium: '+errorText(e));}return null;}
}
function actionMessage(text){const e=$('b62-action-status');if(e)e.textContent=text;}
async function action(method){
 const api=plugin();if(!api)return message('Öppna Balans i iPhone-appen.');
 if(busy)return;busy=true;++generation;
 $('b62-buy').disabled=$('b62-restore').disabled=true;
 actionMessage(method==='restore'?'Kontrollerar tidigare köp…':'Kontaktar App Store …');
 try{const result=await api[method]();
 if(result?.pending){actionMessage('Köpet väntar på godkännande.');return;}
 if(result?.cancelled){actionMessage('Köpet avbröts.');return;}
 const verified=apply(result,method==='restore'?'Inget aktivt köp hittades för Apple-kontot.':'Apple returnerade inget aktivt abonnemang. Försök återställa köp.');
 if(method==='restore')actionMessage(verified?'Återställning slutförd. Ditt Premium-abonnemang har verifierats och är aktivt.':'Inga giltiga Premium-köp hittades.');
 else actionMessage(verified?'Premium har aktiverats.':'Inget aktivt abonnemang hittades.');
 }catch(e){console.error('Balans Premium '+method+' misslyckades:',errorText(e));actionMessage((method==='restore'?'Kunde inte återställa köp. ':'Kunde inte slutföra köpet. ')+errorText(e));}
 finally{busy=false;$('b62-buy').disabled=$('b62-restore').disabled=false;}
}
function init(){
 const target=$('profile');if(!target||$('b62-premium'))return;
 const card=document.createElement('div');card.className='card';card.id='b62-premium';
 card.innerHTML='<div class="title">Balans Premium</div><p class="muted">Endast AI-analys av måltidsbilder kostar. Alla andra funktioner är gratis.</p><p><strong>1 månad gratis, därefter 49 kr/månad.</strong></p><p class="muted">Erbjudandet gäller berättigade nya abonnenter. Abonnemanget förnyas automatiskt om det inte sägs upp minst 24 timmar före periodens slut.</p><p id="b62-premium-status" class="muted" aria-live="polite"></p><div class="actions"><button class="btn" id="b62-buy" type="button">Starta Premium</button><button class="btn secondary" id="b62-restore" type="button">Återställ köp</button></div><p id="b62-action-status" class="muted" role="status" aria-live="polite"></p><p class="muted"><a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener">Användarvillkor</a> · <a href="https://kusing.wordpress.com/integritetspolicy-balans/" target="_blank" rel="noopener">Integritetspolicy</a></p>';
 target.append(card);$('b62-buy').onclick=()=>action('purchase');$('b62-restore').onclick=()=>action('restore');
 refresh();setInterval(()=>{if(!document.hidden&&!busy)refresh();},60000);const api=plugin();if(api?.addListener)Promise.resolve(api.addListener('premiumChanged',()=>{if(!busy)refresh();})).catch(()=>{});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
}
window.balans62Premium={refresh,async authorization(){
 if(busy)throw Error('Vänta tills köpet är klart.');const active=await refresh();if(!(active?.originalTransactionId || active?.transactionId))throw Error('Premium krävs för AI-fotoanalys. Öppna Profil för att starta provperioden.');
 return {transactionId:active.originalTransactionId || active.transactionId};
},endpoint:ENDPOINT};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
