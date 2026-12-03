/* Balans 6.3 – finish: enhetliga periodknappar, statistikrader och knapp för import av säkerhetskopia. */
(()=>{'use strict';
const STYLE_ID='b63-finish-style';
if(!document.getElementById(STYLE_ID)){
 const style=document.createElement('style');style.id=STYLE_ID;
 style.textContent=`
  /* Periodknappar (7/30/90 dagar) i alla statistikkort – samma stil som under Kalorier och näring. */
  .b34-range{display:flex!important;gap:8px!important;flex-wrap:wrap;margin:10px 0 14px!important}
  .b34-range button{appearance:none;-webkit-appearance:none;font:inherit;font-size:14px;font-weight:700;
   border:1px solid #cbded0;background:#fff;color:#215a45;padding:9px 13px;border-radius:30px;cursor:pointer;
   min-height:40px;box-shadow:none}
  .b34-range button[aria-pressed=true]{background:#26654f;border-color:#26654f;color:#fff}
  .b34-range button:focus-visible{outline:3px solid #9cc7ad;outline-offset:2px}

  /* Statistikrader: etikett till vänster, värde till höger, med luft emellan. */
  .b34-stat{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:8px!important;margin:14px 0 16px!important}
  .b34-stat>div{display:flex!important;align-items:baseline!important;justify-content:space-between!important;gap:16px!important;
   min-width:0;padding:8px 12px!important;border-radius:10px;background:#f2f6f1}
  .b34-stat small{display:block!important;flex:1 1 auto;min-width:0;font-size:13px!important;line-height:1.35;color:#536d5e}
  .b34-stat strong{display:block!important;flex:0 0 auto;font-size:18px!important;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
  .b37-period{font-size:13px;color:#536d5e}
 `;
 document.head.append(style);
}
function setupBackupButton(){
 const input=document.getElementById('backupFile');
 if(!input||document.getElementById('b63-import'))return;
 input.hidden=true;
 const button=document.createElement('button');
 button.type='button';button.className='btn secondary';button.id='b63-import';
 button.textContent='Importera säkerhetskopia';
 button.addEventListener('click',()=>input.click());
 const exportButton=document.getElementById('exportBackup60');
 const actions=exportButton?.parentElement;
 if(actions)actions.prepend(button);else input.after(button);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setupBackupButton);else setupBackupButton();
})();
