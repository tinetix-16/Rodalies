/* Iconos propios (trazo, 24x24): sustituyen a los emojis en toda la interfaz. */
(function(){
var S='stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" fill="none" stroke="#000"';
var I={
logout:'<path d="M14 4.500H7A2.500 2.500 0 004.500 7v10A2.500 2.500 0 007 19.500h7M10 12h10M16.500 8.500L20 12l-3.500 3.500"/>',
menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
close:'<path d="M6 6l12 12M18 6L6 18"/>',
refresh:'<path d="M20 11a8 8 0 00-14.5-4M4 5v3.500h3.500M4 13a8 8 0 0014.500 4M20 19v-3.500h-3.500"/>',
cal:'<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.700h.01"/>',
star:'<path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
bell:'<path d="M6 9.5a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z"/><path d="M10 20.5a2 2 0 004 0"/>',
bellx:'<path d="M6 9.5a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z"/><path d="M10 20.5a2 2 0 004 0M4 3.5l16 17"/>',
ticket:'<path d="M3.5 7.5h17V10a2 2 0 000 4v2.5h-17V14a2 2 0 000-4z"/><path d="M14.5 8v1.4M14.5 11.3v1.4M14.5 14.6V16"/>',
train:'<path d="M7.5 3h9A3.5 3.5 0 0120 6.5v8a3.5 3.5 0 01-3.5 3.5h-9A3.5 3.5 0 014 14.5v-8A3.5 3.5 0 017.5 3z"/><path d="M4 11h16M8 21l2-3M16 21l-2-3M8.5 14.6h.01M15.5 14.6h.01"/>',
alert:'<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4h.01"/>',
pin:'<path d="M12 21s7-6.2 7-11.5a7 7 0 00-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
map:'<path d="M3 6.5l6-2.5 6 2.5 6-2.500v13.500l-6 2.5-6-2.5-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>',
access:'<circle cx="11" cy="4.5" r="1.5"/><path d="M11 8v6h5l2.5 5.500M8 11.500a5.5 5.5 0 107.5 6.8"/>',
receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
lock:'<rect x="5.5" y="11" width="13" height="9.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 017 0v3"/>',
share:'<path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7"/>',
gps:'<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
gpsoff:'<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M4 3.5l16 17"/>',
phonedl:'<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 8v6M9.5 11.5L12 14l2.5-2.5M10.5 18.5h3"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.500v4l2.5 1.500M9.5 2.500h5"/>',
rails:'<path d="M7.5 3L4 21M16.5 3L20 21M5.8 8h12.400M4.9 14h14.200M4.3 18.500h15.4"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.5 2"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.900l.1.100a2 2 0 11-2.8 2.800l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.500V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.9.3l-.1.100a2 2 0 11-2.8-2.800l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.900l-.1-.1a2 2 0 112.8-2.800l.1.100a1.7 1.7 0 001.9.3 1.7 1.7 0 001-1.500V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.800l-.1.100a1.7 1.7 0 00-.3 1.9 1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
repeat:'<path d="M17 2.500l4 4-4 4M3 11V9.500a3 3 0 013-3h15M7 21.500l-4-4 4-4M21 13v1.500a3 3 0 01-3 3H3"/>',
pause:'<path d="M8.5 5v14M15.5 5v14"/>',
inf:'<path d="M12 12c-2-3-3.5-4-5.5-4a4 4 0 100 8c2 0 3.5-1 5.5-4zm0 0c2 3 3.5 4 5.5 4a4 4 0 100-8c-2 0-3.5 1-5.5 4z"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
home:'<path d="M3.5 11.500L12 4l8.5 7.500M6 10v10h12V10M10 20v-6h4v6"/>',
refresh:'<path d="M20 11a8 8 0 00-14.5-3.500L4 9M4 4v5h5M4 13a8 8 0 0014.5 3.500L20 15M20 20v-5h-5"/>',
works:'<path d="M3.5 8h17v5h-17zM6 13v8M18 13v8M3.5 13l5-5M10 13l5-5M15.5 13l5-5"/>',
key:'<circle cx="7.5" cy="15.5" r="4"/><path d="M10.5 12.500L20 3M16 7l3 3M13 10l2 2"/>',
wifix:'<path d="M2.5 9a15 15 0 019.5-3.500M5.5 12.500A10 10 0 019 10.300M8.5 16a5 5 0 013.5-1.500M12 19.500h.01M3 3l18 18"/>',
ban:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.600l12.8 12.8"/>',
euro:'<path d="M17.5 6.500A6.5 6.5 0 006 12a6.5 6.5 0 0011.5 5.500M4 10h9M4 14h9"/>',
moon:'<path d="M20 14.500A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.500z"/>',
clip:'<path d="M9 4h6v3H9z"/><path d="M7 5.500H6a1 1 0 00-1 1V20a1 1 0 001 1h12a1 1 0 001-1V6.500a1 1 0 00-1-1h-1M9 12h6M9 16h4"/>',
ok:'<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
glass:'<path d="M6 3h12M6 21h12M7 3v3c0 3 5 4 5 6s-5 3-5 6v3M17 3v3c0 3-5 4-5 6s5 3 5 6v3"/>',
chart:'<path d="M5 20V11M12 20V4M19 20v-6"/>',
tool:'<path d="M14.7 6.300a1 1 0 000 1.400l1.6 1.600a1 1 0 001.4 0l3.770-3.770a6 6 0 01-7.940 7.940l-6.910 6.910a2.120 2.120 0 01-3-3l6.910-6.910a6 6 0 017.940-7.940l-3.760 3.760z"/>',
mega:'<path d="M4 9.500v5h3l8 5V4.500l-8 5z"/><path d="M19 9a4 4 0 010 6"/>',
users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c0-3.500 3-5.500 6.500-5.500s6.500 2 6.500 5.500M16 4.800a3.500 3.500 0 010 6.400M18 14.800c2.200.700 3.500 2.300 3.500 5.200"/>',
search:'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
chevr:'<path d="M9 5l7 7-7 7"/>',
radio:'<circle cx="12" cy="12" r="1.8"/><path d="M8 8a5.7 5.7 0 000 8M16 8a5.7 5.7 0 010 8M5 5a10 10 0 000 14M19 5a10 10 0 010 14"/>'
};
var M={'🚪':'logout','☰':'menu','✕':'close','↻':'refresh','📅':'cal','←':'back','ℹ':'info','🎯':'gps','🛰':'gpsoff','📲':'phonedl','⭐':'star','🔔':'bell','🔕':'bellx','🎫':'ticket','🚆':'train','⚠':'alert','📍':'pin','🗺':'map','♿':'access','🧾':'receipt','🔒':'lock','📤':'share','👤':'user','⏱':'timer','🛤':'rails','🕘':'clock','⚙':'gear','🔁':'repeat','⏸':'pause','♾':'inf','➕':'plus','🏠':'home','🔄':'refresh','🚧':'works','🔑':'key','📴':'wifix','🚫':'ban','💶':'euro','🌙':'moon','📋':'clip','✅':'ok','⏳':'glass','📊':'chart','🛠':'tool','📣':'mega','📡':'radio','👥':'users','🔍':'search','❯':'chevr'};
var keys=Object.keys(M),RX=new RegExp('('+keys.join('|')+')\\uFE0F?','g'),RT=new RegExp('('+keys.join('|')+')');
var URI={};
function uri(n){return URI[n]||(URI[n]='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '+S+'>'+I[n]+'</svg>')+'")')}
function mk(n){var e=document.createElement('i');e.className='ic ic-'+n;e.setAttribute('aria-hidden','true');e.style.setProperty('--m',uri(n));return e}
var SKIP=/^(SCRIPT|STYLE|OPTION|TEXTAREA|TITLE|NOSCRIPT)$/;
function conv(root){
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(t){
    var p=t.parentNode;if(!p||SKIP.test(p.nodeName)||(p.closest&&p.closest('svg')))return NodeFilter.FILTER_REJECT;
    return RT.test(t.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT}}),list=[],n;
  while((n=w.nextNode()))list.push(n);
  list.forEach(function(t){
    var s=t.nodeValue,f=document.createDocumentFragment(),last=0,m;RX.lastIndex=0;
    while((m=RX.exec(s))){if(m.index>last)f.appendChild(document.createTextNode(s.slice(last,m.index)));f.appendChild(mk(M[m[1]]));last=RX.lastIndex}
    if(last<s.length)f.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(f,t);
  });
}
var Q=[],q=false;
function go(r){r.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1||n.nodeType===3)Q.push(n)});if(m.type==='characterData')Q.push(m.target)})}
function flush(){q=false;var L=Q;Q=[];L.forEach(function(n){if(!n.isConnected)return;try{if(n.nodeType===3){if(RT.test(n.nodeValue))conv1(n)}else conv(n)}catch(e){}})}
function conv1(t){var p=t.parentNode;if(!p||SKIP.test(p.nodeName)||(p.closest&&p.closest('svg')))return;var d=document.createElement('span'),w=document.createDocumentFragment();d.textContent=t.nodeValue;conv(d);while(d.firstChild)w.appendChild(d.firstChild);p.replaceChild(w,t)}
function start(){conv(document.body);new MutationObserver(function(r){go(r);if(!q){q=true;requestAnimationFrame(flush)}}).observe(document.body,{childList:true,subtree:true,characterData:true})}
window.RIcons={conv:conv};
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();
