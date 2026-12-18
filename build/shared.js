const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const systemDark=matchMedia('(prefers-color-scheme: dark)');
// Some file viewers isolate local storage during an immediate reload.
function stored(k){
 try{return localStorage.getItem(k)??sessionStorage.getItem(k)}catch{
   try{return sessionStorage.getItem(k)}catch{return null}
 }
}
function persist(k,v){
 try{localStorage.setItem(k,v)}catch{}
 if(location.protocol==='file:')try{sessionStorage.setItem(k,v)}catch{}
}
const params=()=>new URLSearchParams(location.hash.split('?')[1]);
function optionIndex(key,n){
 const v=Number(params().get(key));
 return Number.isInteger(v)&&v>=0&&v<n?v:0
}
function remember(values){
 if($('#guide[open]')||main.dataset.view!==location.hash.slice(1).split('?')[0])return;
 const q=params();
 for(const [k,v] of Object.entries(values)){
   if(v==null||v==='')q.delete(k);else q.set(k,v)
 }
 const hash='#'+main.dataset.view+(q.size?'?'+q:'');
 if(hash!==location.hash)history.replaceState(null,'',hash)
}
const shortcuts=$('#shortcuts');
$('#preferences').innerHTML='<button id="keys">'+I('keyboard')+'Shortcuts <kbd>?</kbd></button>'+
 '<div class="schemes" role="group" aria-label="Appearance">'+Object.entries({system:'monitor',light:'sun',dark:'moon'}).map(([s,icon])=>'<button data-scheme="'+s+'" title="'+pretty(s)+' theme" aria-label="'+pretty(s)+' theme">'+I(icon)+'</button>').join('')+'</div>';
function setScheme(s){
 document.documentElement.dataset.theme=s==='system'?(systemDark.matches?'dark':'light'):s;
 $$('[data-scheme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scheme===s)))
}
const preference=()=>['light','dark'].includes(stored('theme'))?stored('theme'):'system';
setScheme(preference());
systemDark.onchange=()=>setScheme(preference());
$$('[data-scheme]').forEach(b=>b.onclick=()=>{persist('theme',b.dataset.scheme);setScheme(b.dataset.scheme)});
shortcuts.innerHTML=row('<h2 id="keysTitle">Keyboard shortcuts</h2><button aria-label="Close shortcuts">'+I('x')+'</button>')+
 [...Object.values(tabs).map(([name],i)=>[name,i+1]),['Keyboard shortcuts','?'],['Move through alerts','J / K'],['Inspect alert','Enter'],['Flag or clear','F / C'],['Close dialog or menu','Esc']].map(([s,key])=>row(s+'<kbd>'+key+'</kbd>')).join('');
shortcuts.querySelector('button').onclick=()=>shortcuts.close();
$('#keys').onclick=()=>shortcuts.showModal();
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing||$('dialog[open]'))return;
 if(e.key==='Escape'&&$('#side.open')){
   $('#side').classList.remove('open');$('#menu').setAttribute('aria-expanded','false');$('#menu').focus();return
 }
 if(e.target.matches('input,textarea,select,[contenteditable]'))return;
 if(e.key==='?'){e.preventDefault();shortcuts.showModal()}
 if(/^[1-7]$/.test(e.key))location.hash=$$('nav a')[Number(e.key)-1].hash
});
$('.skip').onclick=e=>{e.preventDefault();main.focus()};
function countUp(el,from=0){
 const final=el.textContent;
 const value=Number(final.replace(/[$,]/g,''));
 cancelAnimationFrame(el.frame);
 el.dataset.counting='no';
 if(reduced.matches||!Number.isFinite(value)||from===value)return;
 const ms=parseFloat(getComputedStyle(el).getPropertyValue('--count'));
 const digits=final.split('.')[1]?.length||0;
 const fmt=new Intl.NumberFormat('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
 const start=performance.now();
 el.dataset.counting='yes';
 function frame(t){
   const f=Math.min(1,Math.max(0,(t-start)/ms));
   if(f===1||reduced.matches||!el.isConnected){
     el.textContent=final;el.dataset.counting='no';return
   }
   el.textContent=(final.startsWith('$')?'$':'')+fmt.format(from+(value-from)*(1-(1-f)**3));
   el.frame=requestAnimationFrame(frame)
 }
 frame(start)
}
let revision=0;
function openView(initial=false){
 const id=++revision;
 const firstVisit=initial&&!location.hash;
 const raw=location.hash.slice(1).split('?')[0];
 const view=Object.hasOwn(tabs,raw)?raw:'overview';
 if(!raw&&location.protocol!=='about:')history.replaceState(null,'','#overview');
 document.querySelectorAll('dialog[open]').forEach(d=>d.close());
 function mount(){
   if(id!==revision)return;
   main.classList.remove('view-enter');
   main.setAttribute('aria-busy','true');
   main.innerHTML='<div role="status" class="skeleton" aria-label="Loading view"><i></i><i></i><i></i></div>';
   const finish=()=>{
     if(id!==revision)return;
     render(view);
     main.removeAttribute('aria-busy');
     if(!initial)main.focus({preventScroll:true});
     if(!reduced.matches){
       if(initial||!document.startViewTransition)main.classList.add('view-enter');
       $$('.meter i,#revealLines rect').forEach(el=>el.classList.add('draw'));
     }
     $$('.kpi .big,#flagged,#cap').forEach(el=>countUp(el));
     if(firstVisit&&$('#tourStart')&&stored('fd-tour-v1')!=='done')tour(0);
   };
   if(reduced.matches||(!initial&&document.startViewTransition))finish();else requestAnimationFrame(()=>requestAnimationFrame(finish))
 }
 if(!initial&&!reduced.matches&&document.startViewTransition){
   document.startViewTransition(mount)
 }else mount()
}
window.addEventListener('hashchange',()=>openView());
window.addEventListener('resize',chart);
openView(true)
