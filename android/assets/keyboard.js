// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
let shift=false,caps=false,mode='letters',numeric=false,password=false,action=0,repeat,shiftTime=0;
const keys=document.getElementById('keys'),suggestions=document.getElementById('suggestions');
const words=['Hauser','Zuhause','Wohnzimmer','Kinderzimmer','Schlafzimmer','Küche','Kalender','Jellyfin','ChatGPT','Musik','Licht','morgen','heute','gemütlich','Familie','Hallo','Danke','Bitte','Termin','Einkaufen'];
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function button(text,key=text,cls=''){return `<button type="button" data-key="${esc(key)}" class="${cls}" aria-label="${esc(({backspace:'Löschen',shift:'Umschalten',hide:'Tastatur ausblenden',space:'Leertaste',enter:'Eingabe'})[key]||text)}">${esc(text)}</button>`;}
function reportBounds(){const box=document.querySelector('main').getBoundingClientRect();Keyboard.bounds(JSON.stringify({left:box.left,top:box.top,right:box.right,bottom:box.bottom,width:innerWidth}));}
function paint(){requestAnimationFrame(reportBounds);if(numeric){keys.innerHTML=['123','456','789'].map(row=>`<div class="row">${[...row].map(n=>button(n)).join('')}</div>`).join('')+`<div class="row">${button('⌄','hide')}${button('0')}${button('⌫','backspace')}</div><div class="row">${button(action===5?'Weiter':'Fertig','enter','action')}</div>`;return;}const rows=mode==='letters'?['1234567890ß','qwertzuiopü','asdfghjklöä','yxcvbnm,.']:mode==='symbols'?['1234567890','@#€%&*()[]','+-=/:;!?_','„“\'"\\<>']:['😀😊🙂😍👍❤️🎉🏠💡','☀️🌙⭐☕🎵📅✅❌'];keys.innerHTML=rows.map((r,i)=>`<div class="row">${i===3?button('⇧','shift',`wide ${shift||caps?'active':''}`):''}${Array.from(mode==='emoji'?new Intl.Segmenter('de',{granularity:'grapheme'}).segment(r):r).map(k=>{const letter=typeof k==='string'?k:k.segment;return button(shift||caps?letter.toUpperCase():letter);}).join('')}${i===rows.length-1?button('⌫','backspace','wide'):''}</div>`).join('')+`<div class="row">${button(mode==='symbols'?'ABC':'123','symbols','wide')}${button(mode==='emoji'?'ABC':'☺','emoji')}${button('⌄','hide')}${button('Leertaste','space','space')}${button(',')}${button(action===3?'⌕':action===2?'Los':action===5?'Weiter':action===6?'Fertig':'↵','enter','action')}</div>`;}
window.configure=config=>{password=config.password;numeric=config.type===2||config.type===3;document.body.classList.toggle('numeric',numeric);action=config.action;shift=false;caps=false;mode=config.type===2||config.type===3?'symbols':'letters';paint();window.suggest('');};
window.suggest=prefix=>{if(password||numeric){suggestions.innerHTML='<small>Hauser · Geschützte Eingabe</small>';return;}const matches=prefix?words.filter(w=>w.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase())&&w.toLocaleLowerCase()!==prefix.toLocaleLowerCase()).slice(0,3):[];suggestions.innerHTML=matches.length?matches.map(w=>`<button data-word="${esc(w)}">${esc(w)}</button>`).join(''):'<small>Hauser · QWERTZ</small>';};
window.clearInput=()=>{suggestions.replaceChildren();shift=false;caps=false;mode='letters';numeric=false;};
function press(key){if(key==='shift'){const now=Date.now();if(now-shiftTime<350){caps=!caps;shift=false;}else{shift=!shift;caps=false;}shiftTime=now;paint();return;}if(key==='symbols'){mode=mode==='symbols'?'letters':'symbols';paint();return;}if(key==='emoji'){mode=mode==='emoji'?'letters':'emoji';paint();return;}if(key==='hide'||key==='enter'){Keyboard.key(key,'');return;}if(key==='backspace'){Keyboard.key('delete','');return;}Keyboard.key('text',key==='space'?' ':key);if(shift){shift=false;paint();}}
document.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b)return;e.preventDefault();b.classList.add('pressed');b.setPointerCapture(e.pointerId);if(b.dataset.word){Keyboard.key('suggest',b.dataset.word);return;}press(b.dataset.key);if(b.dataset.key==='backspace')repeat=setTimeout(()=>{repeat=setInterval(()=>Keyboard.key('delete',''),65);},420);});
function release(){clearTimeout(repeat);clearInterval(repeat);document.querySelectorAll('.pressed').forEach(b=>b.classList.remove('pressed'));}
document.addEventListener('pointerup',release);document.addEventListener('pointercancel',release);window.addEventListener('blur',release);
// Physical taps are handled on pointerdown, even if WebView gives their click a detail of zero.
document.addEventListener('click',e=>{
  if(e.detail!==0||e.pointerType)return;
  const b=e.target.closest('button');
  if(b?.dataset.word)Keyboard.key('suggest',b.dataset.word);
  else if(b?.dataset.key)press(b.dataset.key);
});
new ResizeObserver(()=>requestAnimationFrame(reportBounds)).observe(document.querySelector('main'));
paint();Keyboard.ready();
