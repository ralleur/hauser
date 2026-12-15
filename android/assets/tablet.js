// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
const $=s=>document.querySelector(s), send=(action,data={})=>Tablet.command(action,JSON.stringify(data));
const native=(action,data={})=>['close','navigate','app','reload'].includes(action)?window.closeTablet(action,data):send(action,data);
let state={},panel='device',query='',pendingAdmin=null,noticeTimer,dragging=false,settingsParent='device',motionVersion=0,closing=false,panelMarkup='',navigationMarkup='';
const motions=new Map();
const t=(de,en)=>state.de===false?en:de;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',tablet:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 19h2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',volume:'<path d="m11 4-6 5H2v6h3l6 5zM15 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',wifi:'<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1"/>',bluetooth:'<path d="m7 6 10 12-5 4V2l5 4L7 18"/>',moon:'<path d="M20 15A9 9 0 0 1 9 4 9 9 0 1 0 20 15Z"/>',rotation:'<path d="M3 9a9 9 0 0 1 17-2m1-4v5h-5M21 15a9 9 0 0 1-17 2m-1 4v-5h5"/><rect x="9" y="8" width="6" height="9" rx="1"/>',apps:'<circle cx="5" cy="5" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="19" r="1"/><circle cx="12" cy="19" r="1"/><circle cx="19" cy="19" r="1"/>',store:'<rect x="3" y="6" width="18" height="16" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M9 2h6l1 4 4 1 2 5-3 3v5l-5 2-3-3-5 1-3-5 3-3-1-5 4-2z"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',chevron:'<path d="m9 5 7 7-7 7"/>',search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',home:'<path d="m2 11 10-9 10 9M5 9v13h14V9M9 22v-8h6v8"/>',keyboard:'<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M4 9h1m3 0h1m3 0h1m3 0h1m3 0h1M4 12h1m3 0h1m3 0h1m3 0h1m3 0h1M6 16h12"/>',shield:'<path d="m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6Z"/>',play:'<path d="m8 4 13 8-13 8z"/>',calendar:'<rect x="3" y="5" width="18" height="17" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',photo:'<rect x="2" y="2" width="20" height="20" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m2 18 6-6 5 5 4-4 5 5"/>',chat:'<path d="M3 3h18v14H9l-6 5z"/>',music:'<path d="M9 18V4l12-2v14M9 7l12-2"/><ellipse cx="5" cy="18" rx="4" ry="3"/><ellipse cx="17" cy="16" rx="4" ry="3"/>'};
const icon=(name,small=false)=>`<svg class="icon${small?' small':''}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.apps}</svg>`;
const appIcon=(app,fallback)=>app?.icon?`<img src="${esc(app.icon)}" alt="">`:icon(fallback);
function header(name,subtitle,symbol,close='close',actions=''){return `<header><span class="iconbox">${icon(symbol)}</span><div><h1>${esc(name)}</h1>${subtitle?`<p class="secondary">${esc(subtitle)}</p>`:''}</div>${actions}<button class="close" data-action="${close}" aria-label="${t('Schließen','Close')}">${icon('close',true)}</button></header>`;}
function regulator(kind,name,value,symbol,footer){return `<section class="regulator"><h2>${icon(symbol,true)}${name}</h2><div class="segments"><div class="bars" aria-hidden="true">${Array.from({length:20},(_,i)=>`<i class="${i<Math.round(value/5)?'on':''}"></i>`).join('')}</div><input type="range" min="${kind==='brightness'?3:0}" max="100" value="${value}" aria-label="${name}" data-control="${kind}" aria-valuetext="${value} Prozent"></div><output>${value} %</output>${footer}</section>`;}
function device(){return `<section class="panel" id="device" aria-label="${t('Dieses Tablet','This tablet')}">${header(t('Dieses Tablet','This tablet'),`${state.battery<0?'—':state.battery+' %'}${state.charging?t(' · Lädt',' · Charging'):''}`,'tablet','deviceClose')}<div class="regulators">${regulator('brightness',t('Helligkeit','Brightness'),state.brightness||3,'sun',`<button data-action="auto" class="${state.auto?'active':''}" aria-pressed="${!!state.auto}">${state.auto?t('Auto','Auto'):t('Manuell','Manual')}</button>`)}${regulator('volume',t('Lautstärke','Volume'),state.volume||0,'volume',`<span>${icon('volume',true)}Tablet</span>`)}</div><div class="connections">${connection('wifi','WLAN',state.wifi?state.wifiName:t('Nicht verbunden','Disconnected'),'wifi',state.wifi)}${connection('bluetooth','Bluetooth',state.bluetooth?t('An','On'):t('Aus','Off'),'bluetooth',state.bluetooth)}${connection('quiet',t('Ruhemodus','Quiet mode'),state.quiet?t('An','On'):t('Aus','Off'),'moon',state.quiet)}${connection('rotation',t('Drehung','Rotation'),state.rotationLocked?t('Gesperrt','Locked'):t('Automatisch','Automatic'),'rotation',state.rotationLocked)}</div><button class="wide" data-action="settings">${t('Geräteeinstellungen','Device settings')}${icon('chevron',true)}</button></section>`;}
function connection(action,name,value,symbol,on){return `<button class="connection" data-action="${action}">${icon(symbol)}<span><strong>${name}</strong><small>${esc(value)}</small></span>${on?'<i class="dot"></i>':''}</button>`;}
function search(){return `<label class="search">${icon('search',true)}<input id="search" type="search" enterkeyhint="search" placeholder="${t('Suchen','Search')}" aria-label="${t('Apps suchen','Search apps')}" value="${esc(query)}" autocomplete="off"></label>`;}
function drawer(){const matches=[...(state.apps||[])].sort((a,b)=>{const ids=['de.WDR.DerElefant','com.openai.chatgpt','com.google.android.youtube','com.spotify.music','com.android.chrome','com.android.camera','com.google.android.apps.photos','com.xiaomi.calendar','org.chromium.webapk.a0a0df10c402a3109_v2'];return (ids.indexOf(a.package)<0?99:ids.indexOf(a.package))-(ids.indexOf(b.package)<0?99:ids.indexOf(b.package));}).filter(a=>a.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));return `<div class="drawer-toolbar">${search()}<button class="header-store" data-action="store">${icon('store',true)}Store</button><button class="close" data-action="contentClose" aria-label="${t('Schließen','Close')}">${icon('close',true)}</button></div><div id="results" class="app-grid">${matches.map(a=>`<button class="app-tile" data-package="${esc(a.package)}">${appIcon(a,'apps')}<span>${esc(a.name)}</span></button>`).join('')}${!query||'hauser'.includes(query.toLocaleLowerCase())?'<button class="app-tile" data-screen="home"><img src="brand.svg" alt=""><span>Hauser</span></button>':''}${!query||t('einstellungen','settings').includes(query.toLocaleLowerCase())?`<button class="app-tile" data-action="settings">${icon('settings')}<span>${t('Einstellungen','Settings')}</span></button>`:''}${!matches.length&&query&&!('hauser '+t('einstellungen','settings')).includes(query.toLocaleLowerCase())?`<p class="hint">${t('Keine passende App gefunden.','No matching apps found.')}</p>`:''}</div>${matches.length?'':`<p class="hint">${t('Keine passende App gefunden.','No matching apps found.')}</p>`}`;}
function store(){const list=(state.apps||[]).filter(a=>a.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));return `${header('Store',t('Apps entdecken','Discover apps'),'store','contentClose',`<button class="header-store" data-action="apps">${icon('apps',true)}Apps</button>`)}<form id="storeSearch">${search()}<button class="primary wide" type="submit">${query?t('Im Play Store suchen','Search Google Play'):t('Play Store öffnen','Open Google Play')}${icon('search',true)}</button></form><p class="hint">${t('Suche im vollständigen App-Angebot von Google Play.','Search the full Google Play app catalog.')}</p><div class="store-grid" id="results">${list.map(a=>`<article class="store-row">${appIcon(a,'apps')}<div><strong>${esc(a.name)}</strong><small>${t('Installiert','Installed')}</small></div><button class="accent" data-package="${esc(a.package)}">${t('Öffnen','Open')}</button></article>`).join('')}</div><section class="updates"><h2>Updates</h2><article class="store-row">${icon('home')}<div><strong>Hauser</strong><small>${esc(state.version)}</small></div><button data-action="hauserUpdate" class="accent">${state.prototype?'Info':t('Prüfen','Check')}</button></article></section>`;}

function timeoutLabel(ms){return ms>=2147483647?t('Nie','Never'):ms<60000?'30 s':ms/60000+' min';}
function settings(){return `${header(t('Geräteeinstellungen','Device settings'),`${state.deviceModel||t('Dieses Tablet','This tablet')} · Hauser`,'settings','contentClose')}<div class="settings-list"><button data-action="timeoutMenu"><span>${t('Bildschirmruhe','Screen timeout')}</span><span class="secondary">${timeoutLabel(state.timeout)} ${icon('chevron',true)}</span></button><button class="night-toggle" data-action="nightMode" aria-pressed="${state.nightMode!==false}"><span>${icon('moon',true)} Night Mode</span><span>${state.nightMode!==false?t('An','On'):t('Aus','Off')}</span></button><button data-action="rotation"><span>${t('Drehung','Rotation')}</span><span class="secondary">${state.rotationLocked?t('Gesperrt','Locked'):t('Automatisch','Automatic')}</span></button><button data-action="keyboardInfo"><span>${t('Hauser-Tastatur','Hauser keyboard')}</span><span class="secondary">${state.keyboard?t('Aktiv','Active'):t('Einrichten','Set up')}</span></button><button data-action="homeInfo"><span>${t('Hauser als Startoberfläche','Hauser as home')}</span><span class="secondary">${state.home?t('Aktiv','Active'):t('Einrichten','Set up')}</span></button><button data-action="admin"><span>${icon('shield',true)} Admin</span>${icon('chevron',true)}</button>${state.admin?`<button data-admin="wirelessDebugging"><span>${t('WLAN-Debugging','Wireless debugging')}</span><span class="secondary">${t('Entwickleroptionen','Developer options')} ${icon('chevron',true)}</span></button>`:''}${state.managed?`<button data-admin="kiosk">${t('Hausgerät sperren','Lock dedicated device')}</button><button data-admin="leaveKiosk">${t('Hausgerät entsperren','Unlock dedicated device')}</button>`:''}</div><p class="hint">${state.canWrite?t('Helligkeit, Lautstärke und Bildschirmruhe steuern dieses Tablet. Die Drehsperre gilt für Hauser.','Brightness, volume and screen timeout control this tablet. Rotation lock applies to Hauser.'):t('Helligkeit und Drehung gelten für Hauser. Die Gerätefreigabe erweitert die Helligkeitssteuerung auf andere Apps.','Brightness and rotation apply to Hauser. Grant device access to control brightness in other apps too.')}</p>`;}
function paint(){if(dragging)return;const focus=$('#search')===document.activeElement,selection=focus?$('#search').selectionStart:null;document.body.dataset.panel=panel;const markup=`${panel!=='device'&&panel!=='notifications'?`<section class="panel" id="content" aria-label="${panel==='apps'?'Apps':panel==='store'?'Store':t('Geräteeinstellungen','Device settings')}">${panel==='apps'?drawer():panel==='store'?store():settings()}</section>`:''}${panel==='device'?device():''}`;if(markup!==panelMarkup){const template=document.createElement('template');template.innerHTML=markup;const existing=$('#panels>.panel'),next=template.content.firstElementChild;if(existing&&next&&existing.id===next.id){existing.innerHTML=next.innerHTML;existing.setAttribute('aria-label',next.getAttribute('aria-label'));}else $('#panels').replaceChildren(template.content);panelMarkup=markup;}if(focus){$('#search')?.focus();if(selection!==null)try{$('#search').setSelectionRange(selection,selection);}catch{}}}
window.render=s=>{const {apps:oldApps,...previous}=state,{apps:newApps=oldApps,...next}=s;state={...next,apps:newApps||[]};window.tabletNotificationAccess=state.notificationAccess;document.documentElement.lang=state.de===false?'en':'de';const fields=panel==='apps'?['appsVersion','de']:panel==='store'?['appsVersion','de','version','prototype']:null;const changed=fields?fields.some(key=>previous[key]!==next[key]):JSON.stringify(previous)!==JSON.stringify(next);if(newApps!==oldApps||changed)paint();};
// Use the lamp overlay's keyframes and timings, on the sheet itself.
const overlayFrames=Object.fromEntries([...document.querySelector('link[href="overlay-motion.css"]').sheet.cssRules].map(rule=>[rule.name,[...rule.cssRules].map(frame=>({opacity:frame.style.opacity,...(frame.style.transform?{transform:frame.style.transform}:{})}))]));
function motion(node,enter,modal=true){
  if(!node)return Promise.resolve();
  const current=getComputedStyle(node), start={opacity:current.opacity,...(modal?{transform:current.transform}:{})};
  motions.get(node)?.cancel();
  const tokens=getComputedStyle(document.documentElement), time=parseFloat(tokens.getPropertyValue(enter?'--duration-enter':'--duration-fast'));
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!time)return Promise.resolve();
  const frames=overlayFrames[modal?(enter?'modal-enter':'modal-exit'):(enter?'overlay-scrim-in':'overlay-scrim-out')];
  const animation=node.animate(enter?frames:[start,frames[frames.length-1]],{duration:time,easing:tokens.getPropertyValue(enter?(modal?'--ease-spring':'--ease-out'):'--ease-in').trim(),fill:'both'});
  motions.set(node,animation);
  return animation.finished.catch(()=>{}).then(()=>{if(motions.get(node)===animation){motions.delete(node);animation.cancel();}});
}
function cancelMotions(){for(const animation of motions.values())animation.cancel();motions.clear();}
window.openPanel=async(name,prepare=false)=>{
  const version=++motionVersion, previous=panel;
  closing=false;document.body.inert=false;cancelMotions();
  if(!prepare&&previous!==name)await motion($('#panels>.panel'),false);
  if(version!==motionVersion)return;
  if(name==='settings'&&previous!=='settings')settingsParent=previous==='notifications'?'device':previous;
  panel=name;query='';dragging=false;pendingAdmin=null;
  $('#search')?.blur();$('#dialog').innerHTML='';
  window.hauserTabletNotifications?.reset();
  document.body.dataset.phase=prepare?'prepared':'open';paint();send('panel',{name});
  if(!prepare)motion($('#panels>.panel'),true);
};
window.enterTablet=()=>{
  document.body.dataset.phase='open';
  motion($('#panels>.panel'),true);motion($('#scrim'),true,false);
  if(panel==='notifications')window.hauserTabletNotifications.open();
};
window.closeTablet=async(action='close',data={})=>{
  if(closing)return;
  const version=++motionVersion;closing=true;document.body.inert=true;
  await Promise.all([motion($('#panels>.panel'),false),motion($('#scrim'),false,false),motion($('#dialog'),false,false),motion($('#dialog>.dialog'),false),motion($('.htn-center[open]'),false)]);
  if(version!==motionVersion)return;
  document.body.dataset.phase='prepared';send(action,data);
};
window.resetTablet=()=>{
  ++motionVersion;closing=false;document.body.inert=false;cancelMotions();
  document.body.dataset.phase='prepared';pendingAdmin=null;$('#dialog').innerHTML='';window.hauserTabletNotifications?.reset();
};
async function closeDialog(){pendingAdmin=null;const dialog=$('#dialog'),content=dialog.firstElementChild;await Promise.all([motion(dialog,false,false),motion(content,false)]);if(dialog.firstElementChild===content)dialog.innerHTML='';}

window.notice=text=>{$('#notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').textContent='',6000);};
function pinField(id,label,create){const length=create?6:(state.pinLength||6);return `<label for="${id}">${label}</label><div class="pin-field" data-slots="${length}"><div class="pin-digits" aria-hidden="true">${Array.from({length},()=>'<span></span>').join('')}</div><input id="${id}" type="password" inputmode="none" minlength="6" maxlength="12" pattern="[0-9]{6,12}" autocomplete="off" required></div>`;}
function paintPin(input){const digits=input.value.replace(/[^0-9]/g,'').slice(0,12);if(digits!==input.value)input.value=digits;const field=input.closest('.pin-field'),length=Math.min(12,Math.max(Number(field.dataset.slots),input.value.length));field.querySelector('.pin-digits').innerHTML=Array.from({length},(_,i)=>`<span>${i<input.value.length?'●':''}</span>`).join('');}
window.askAdmin=(name,pkg)=>{
  const create=!state.hasPin;
  pendingAdmin={name,package:pkg};
  $('#dialog').innerHTML=`<form class="dialog" id="pinForm" role="dialog" aria-modal="true" aria-labelledby="pinTitle">
    <h1 id="pinTitle">${create?t('Admin-PIN festlegen','Create admin PIN'):t('Adminzugang','Admin access')}</h1>
    <p>${create?t('Schütze die Verwaltung mit 6 bis 12 Ziffern.','Protect administration with 6 to 12 digits.'):t('Gib deine Admin-PIN ein (6 bis 12 Ziffern).','Enter your admin PIN (6 to 12 digits).')}</p>
    ${pinField('pin','PIN',create)}${create?pinField('repeatPin',t('PIN wiederholen','Repeat PIN'),true):''}
    <div class="pin-keypad" role="group" aria-label="${t('Zifferntasten','Number pad')}">
      ${[1,2,3,4,5,6,7,8,9,0].map(key=>`<button type="button" data-pin-key="${key}">${key}</button>`).join('')}
      <button type="button" data-pin-key="delete" aria-label="${t('Ziffer löschen','Delete digit')}">⌫</button>
    </div>
    <div class="pin-actions">
      <button data-action="cancelDialog" type="button">${t('Abbrechen','Cancel')}</button>
      <button class="primary" type="submit">${create?t('PIN speichern','Save PIN'):t('Entsperren','Unlock')}</button>
    </div>
  </form>`;
  const form=$('#pinForm'), submit=form.querySelector('[type=submit]');
  let input=$('#pin');
  form.addEventListener('focusin',event=>{
    if(!event.target.matches('.pin-field input'))return;
    input=event.target;
    form.querySelector('.pin-field.active')?.classList.remove('active');
    input.closest('.pin-field').classList.add('active');
  });
  form.querySelector('.pin-keypad').addEventListener('click',event=>{
    const key=event.target.closest('button')?.dataset.pinKey;
    if(!key||submit.disabled)return;
    if(key==='delete')input.value=input.value.slice(0,-1);
    else if(input.value.length<input.maxLength)input.value+=key;
    paintPin(input);
  });
  input.focus();
};

window.connectionError=text=>{
  document.body.dataset.offline='true';$('#connection-status').textContent=text;
  $('#dock').innerHTML=`<button data-action="reload">${icon('home',true)}Hauser</button><button data-action="apps">${icon('apps',true)}Apps</button><button data-action="device">${icon('tablet',true)}Tablet</button>`;
};
window.connectionRestored=()=>{delete document.body.dataset.offline;$('#connection-status').textContent='';$('#dock').innerHTML='';};
window.pinRejected=()=>{const pin=$('#pin');if(!pin)return;$('#pinForm button[type=submit]').disabled=false;pin.value='';paintPin(pin);pin.focus();};
window.adminAccepted=()=>{const action=pendingAdmin;if(action)closeDialog().then(()=>native('adminAction',action));};
window.openConnection=kind=>{$('#dialog').innerHTML=`<section class="dialog" role="dialog" aria-modal="true"><h1>${kind==='wifi'?'WLAN':'Bluetooth'}</h1><p>${kind==='wifi'?(state.wifi?`${t('Verbunden:','Connected:')} ${esc(state.wifiName)}`:t('Keine WLAN-Verbindung.','No Wi-Fi connection.')):(state.bluetooth?t('Bluetooth ist eingeschaltet.','Bluetooth is on.'):t('Bluetooth ist ausgeschaltet oder noch nicht freigegeben.','Bluetooth is off or has not been allowed yet.'))}</p><p class="hint">${t('Verbindungen werden im geschützten Adminbereich eingerichtet.','Connections are configured in protected admin settings.')}</p><button data-admin="${kind}" class="primary">${t('Als Admin verwalten','Manage as admin')}</button><button data-action="cancelDialog">${t('Zurück','Back')}</button></section>`;};
function admin(name){if(state.admin)$('#dialog').innerHTML='';native('adminAction',{name});}
document.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;if(el.dataset.screen){native('navigate',{screen:el.dataset.screen});return;}if(el.dataset.package){native('app',{package:el.dataset.package});return;}if(el.dataset.admin){admin(el.dataset.admin);return;}switch(el.dataset.action){case 'timeoutMenu':showTimeout();break;case 'timeoutChoice':native('timeout',{milliseconds:Number(el.dataset.value)});closeDialog();break;case 'apps':case 'store':case 'settings':case 'device':window.openPanel(el.dataset.action);break;case 'deviceClose':case 'contentClose':native('close');break;case 'cancelDialog':closeDialog();break;case 'admin':admin('android');break;case 'keyboardInfo':admin('keyboard');break;case 'homeInfo':admin('home');break;case 'hauserUpdate':admin('update');break;default:if(el.dataset.action)native(el.dataset.action);}});
document.addEventListener('input',e=>{if(e.target.closest('.pin-field')){paintPin(e.target);return;}if(e.target.id==='search'){query=e.target.value;const results=$('#results');if(panel==='apps'){const box=document.createElement('div');box.innerHTML=drawer();results.replaceWith(box.querySelector('#results'));}else{const box=document.createElement('div');box.innerHTML=store();results.replaceWith(box.querySelector('#results'));}return;}const kind=e.target.dataset.control;if(kind){const value=Number(e.target.value),reg=e.target.closest('.regulator');reg.querySelector('output').textContent=value+' %';reg.querySelectorAll('.bars i').forEach((b,i)=>b.classList.toggle('on',i<Math.round(value/5)));e.target.setAttribute('aria-valuetext',value+' Prozent');native(kind,{value});}});
document.addEventListener('pointerdown',e=>{if(e.target.matches('input[type=range]'))dragging=true;});document.addEventListener('pointerup',()=>{if(dragging){dragging=false;setTimeout(paint,150);}});document.addEventListener('pointercancel',()=>{dragging=false;paint();});
document.addEventListener('change',e=>{if(e.target.id==='timeout')native('timeout',{milliseconds:Number(e.target.value)});});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='storeSearch'){native('storeSearch',{query:query.trim()||'apps'});return;}if(e.target.id!=='pinForm')return;const pin=$('#pin').value;if($('#repeatPin')&&pin!==$('#repeatPin').value){window.notice(t('Die PINs stimmen nicht überein.','The PINs do not match.'));return;}e.target.querySelector('[type=submit]').disabled=true;native('pin',{pin,create:!state.hasPin});});
document.addEventListener('click',e=>{if(e.target===document.body||e.target.id==='panels')native('close');});
window.visualViewport?.addEventListener('resize',()=>{document.body.classList.toggle('keyboard',window.visualViewport.height<window.innerHeight-80);});

function showTimeout(){ $('#dialog').innerHTML=`<section class="dialog" role="dialog" aria-modal="true" aria-label="${t('Bildschirmruhe','Screen timeout')}"><h1>${t('Bildschirmruhe','Screen timeout')}</h1><div class="timeout-options" role="radiogroup">${[30000,60000,120000,300000,600000,2147483647].map(value=>`<button role="radio" aria-checked="${state.timeout===value}" data-action="timeoutChoice" data-value="${value}">${timeoutLabel(value)}</button>`).join('')}</div><button data-action="cancelDialog">${t('Zurück','Back')}</button></section>`; }
window.tabletBack=()=>{if(window.hauserTabletNotifications?.back())return;if($('#dialog').innerHTML){closeDialog();return;}if(panel==='settings'){window.openPanel(settingsParent);return;}if(panel==='store'){window.openPanel('apps');return;}native('close');};
window.setScene=image=>{document.body.style.setProperty('--tablet-scene',`url("${image}")`);document.body.style.setProperty('--tablet-scene-height','auto');};

Tablet.ready();
