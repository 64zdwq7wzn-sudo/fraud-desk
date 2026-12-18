// The default review policy stays fixed when a window is selected.
let lo,hi,mode,visible;
const policy=()=>O.validation_metrics[O.chosen].k;
const full=()=>lo===0&&hi===O.dates.length-1;
const interval=()=>date(O.dates[lo])+(lo===hi?'':' – '+date(O.dates[hi]));
const swatch=k=>'<span class="line"><i class="sample '+k+'"></i>'+names[k]+'</span>';
function overview(){
 const k=O.chosen,cap=policy(),m=at(k,cap);
 const series=!!M[k].by_day, q=params();
 lo=O.dates.indexOf(q.get('from'));hi=O.dates.indexOf(q.get('to'));
 if(!series||lo<0||hi<lo){lo=0;hi=O.dates.length-1}
 visible=new Set(ids.filter(id=>!(q.get('hide')||'').split(',').includes(id)));
 title('Fraud overview','', '<button id="tourStart">'+I('circle-help')+'Take tour</button>'+exp);
 const controls=ids.map(id=>'<button data-method="'+id+'" aria-pressed="'+visible.has(id)+'">'+swatch(id)+'</button>').join('');
 const brush=series?'<div class="brush"><svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 50"></svg><div class="selection"></div>'+
 ['fromDay','untilDay'].map((id,i)=>'<div id="'+id+'" tabindex="0" role="slider" aria-label="'+(i?'End':'Start')+' date"><i></i></div>').join('')+'</div>'+
 row('<span id="rangeLabel"></span><button id="rangeReset">'+I('rotate-ccw')+'Reset</button>'):'';
 const gap=O.days_without_fraud||[];
 const bandNote=gap.length?'<p class="gap-note"><b>'+date(gap[0])+' – '+date(gap.at(-1))+'</b> · Payments continued with no labelled fraud. The simulator clusters fraud in bursts, leaving a thin tail at the end.</p>':'';
 main.insertAdjacentHTML('beforeend','<div class="kpis"></div>'+
 el('div',card(row('<h2>Fraud value over time</h2>'+seg(['Daily','Cumulative']))+
 '<div class="legend">'+controls+'</div><div class="plot" tabindex="0" role="group" aria-label="Flagged value by date. Use left and right arrows, Home or End to inspect. Enter opens the daily review summary."></div>'+
 brush+'<small class="hint">Select a day to open its review summary.'+(series?' Drag below the chart to narrow the dates.':'')+'</small>'+bandNote,'timeline')+
 card('<h2>Value by method</h2><small id="methodPeriod"></small><div class="bars" id="values"></div>'+
 '<p class="caption">All methods use the same daily review limit. Flagged value does not measure recovered money.</p>'+jump('threshold','Explore review capacity'),'compare'),'grid')+
 card(row('<h2>Model performance</h2>'+jump('models','Compare models'))+'<small>Full period · '+period+' · '+cap+' daily slots</small>'+comparison(cap))+
 '<p class="note">'+names[k]+' was selected on validation data. The simulator can make fraud unusually easy to spot. Flagged value is not a measure of money recovered.'+
 (gap.length?' Filling all '+cap+' slots on the '+gap.length+' days without labelled fraud accounts for '+N(cap*gap.length)+' of '+N(m.false_alarms)+' false alarms across the full period.':'')+'</p>');
 $('#tourStart').onclick=()=>tour(0);
 $$('[data-method]').forEach(btn=>btn.onclick=()=>{
   const id=btn.dataset.method;
   if(visible.has(id))visible.delete(id);else visible.add(id);
   btn.setAttribute('aria-pressed',String(visible.has(id)));
   $('[data-series="'+id+'"]').classList.toggle('off',!visible.has(id));
   remember({hide:ids.filter(key=>!visible.has(key)).join(',')})
 });
 if(series)setupBrush();
 metrics(false);
 selectGroup(s=>{mode=s;chart()})
}
function metrics(change){
 const chosen=O.chosen,cap=policy(),m=at(chosen,cap);
 const totals={};
 for(const k of ids){
   const base=at(k,cap);
   totals[k]=full()?[base.alerts,base.frauds_flagged,base.false_alarms,base.flagged_cents]:
     M[k].by_day[cap].slice(lo,hi+1).reduce((sum,r)=>sum.map((s,i)=>s+r[i]),[0,0,0,0])
 }
 const [reviews,flagged,falseAlarms,value]=totals[chosen];
 const diff=value-totals.rules[3];
 $('.intro p').textContent=(full()?'':interval()+' · ')+'At '+cap+' reviews a day, '+names[chosen]+' flagged '+
   (diff?D(Math.abs(diff),2)+(diff>0?' more':' less')+' in fraud than rules.':'the same fraud value as rules.');
 const old=$$('.kpi .big,#values [data-value]').map(el=>Number(el.textContent.replace(/[$,]/g,'')));
 $('.kpis').innerHTML=(full()?kpi('Transactions',N(O.rows),'All months · '+P(O.frauds/O.events,2)+' '+('Q'+Math.ceil(+O.dates[0].slice(5,7)/3))+' fraud rate','database'):
   kpi('Reviews',N(reviews),interval(),'list-checks'))+
   kpi('Fraud value flagged',D(value,2),full()?P(m.value_recall)+' of '+D(O.total,2)+' in fraud':names[chosen]+' · '+interval(),'circle-dollar-sign')+
   kpi('Frauds flagged',N(flagged),full()?P(m.recall)+' of '+N(O.frauds)+' frauds':N(reviews)+' reviews','shield-check')+
   kpi('False alarms',N(falseAlarms),(full()?N(reviews)+' reviews · ':'')+P(flagged/reviews)+' precision','list-checks');
 $('#methodPeriod').textContent=interval()+' · '+(full()?'Share of fraud value flagged':'Relative to highest flagged value');
 const max=full()?O.total:Math.max(...ids.map(j=>totals[j][3]));
 $('#values').innerHTML=ids.map(j=>{
   const amt=totals[j][3],portion=max?amt/max:0;
   return row(swatch(j)+(full()?'<b>'+P(portion)+'</b>':''))+
     '<strong data-value="'+j+'">'+D(amt,2)+'</strong>'+meter(portion,colors[j])
 }).join('');
 if(change){
   $$('.kpi .big,#values [data-value]').forEach((el,i)=>countUp(el,old[i]));
   if(!reduced.matches)$$('.kpi .big,#values strong').forEach(el=>el.classList.add('updated'))
 }
}
function setupBrush(){
 const box=$('.brush'),last=O.dates.length-1;
 const handles=[$('#fromDay'),$('#untilDay')];
 const points=M[O.chosen].daily,max=Math.max(1,...points);
 box.querySelector('svg').innerHTML='<path d="M0 50 '+points.map((v,i)=>'L'+(1000*i/last)+' '+(47-v*42/max)).join(' ')+' L1000 50Z"/>';
 function refresh(){
   const pct=i=>100*i/(last+1)+'%';
   const windowEl=$('.selection');
   windowEl.style.left=pct(lo);windowEl.style.right=pct(last-hi);
   handles.forEach((h,i)=>{
     const index=i?hi:lo;
     h.style.left=pct(index+i);
     h.setAttribute('aria-valuemin',i?lo:0);
     h.setAttribute('aria-valuemax',i?last:hi);
     h.setAttribute('aria-valuenow',index);
     h.setAttribute('aria-valuetext',date(O.dates[index]));
   });
   $('#rangeLabel').textContent=interval()+' · '+(hi-lo+1)+(lo===hi?' day':' days');
   $('#rangeReset').disabled=full()
 }
 function update(a,b){
   if(a===lo&&b===hi)return;
   lo=a;hi=b;refresh();metrics(true);chart();
   remember({from:full()?null:O.dates[lo],to:full()?null:O.dates[hi]})
 }
 handles.forEach((h,i)=>h.onkeydown=e=>{
   const cur=i?hi:lo,min=i?lo:0,max=i?last:hi;
   const next={Home:min,End:max,ArrowLeft:cur-1,ArrowRight:cur+1,ArrowDown:cur-1,ArrowUp:cur+1,PageDown:cur-7,PageUp:cur+7}[e.key];
   if(typeof next!=='number')return;
   e.preventDefault();
   const n=Math.max(min,Math.min(max,next));
   if(i)update(lo,n);else update(n,hi)
 });
 let anchor,handle,origin,initial;
 function index(e){
   const r=box.getBoundingClientRect();
   return Math.min(last,Math.max(0,Math.floor((e.clientX-r.left)*(last+1)/r.width)))
 }
 box.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return;
   box.setPointerCapture(e.pointerId);anchor=index(e);
   handle=handles.indexOf(e.target.closest('[role=slider]'));
   origin=e.clientX;initial=handle===0?lo:hi;
   if(handle<0)update(anchor,anchor);else handles[handle].focus({preventScroll:true})
 };
 box.onpointermove=e=>{
   if(!box.hasPointerCapture(e.pointerId))return;
   const idx=index(e),n=Math.max(0,Math.min(last,initial+Math.round((e.clientX-origin)*(last+1)/box.clientWidth)));
   if(handle===0)update(Math.min(n,hi),hi);
   else if(handle===1)update(lo,Math.max(lo,n));
   else update(Math.min(anchor,idx),Math.max(anchor,idx))
 };
 $('#rangeReset').onclick=()=>{update(0,last);handles[0].focus({preventScroll:true})};
 refresh()
}

function chart(){
 const box=$('.plot');if(!box)return;
 const w=box.clientWidth,h=box.querySelector('svg')?.clientHeight||227;
 const left=w<360?44:54,right=w-9,bot=h-27,top=10,last=hi-lo;
 const lines=ids.map(k=>{
   let sum=0;
   return M[k].daily.slice(lo,hi+1).map(v=>mode==='Daily'?v:(sum+=v))
 });
 const raw=Math.max(...lines.flat())/4,unit=raw?10**Math.floor(Math.log10(raw)):1;
 const step=Math.max(1,Math.ceil(raw/unit))*unit;
 const dx=(right-left)/(last||1);
 const x=i=>last?left+i*dx:(left+right)/2,y=v=>bot-v*(bot-top)/(4*step);
 const days=O.dates.slice(lo,hi+1);
 let svg='<svg role="img" aria-label="'+mode+' fraud value flagged, '+interval()+'. Use the arrow keys on the chart to hear amounts." viewBox="0 0 '+w+' '+h+'">';
 const gaps=days.map((d,i)=>O.days_without_fraud?.includes(d)?i:-1).filter(i=>i>=0);
 if(gaps.length){
   const start=Math.max(left,x(gaps[0])-dx/2);
   svg+='<rect class="gap-band" x="'+start+'" y="'+top+'" width="'+(Math.min(right,x(gaps.at(-1))+dx/2)-start)+'" height="'+(bot-top)+'"/>'
 }
 for(let j=0;j<=(raw?4:0);j++){
   const v=j*step,yy=y(v);
   svg+='<path stroke="#dde5e8" stroke-dasharray="4 4" d="M'+left+' '+yy+' H'+right+'"/><text text-anchor="end" x="'+(left-8)+'" y="'+(yy+4)+'" font-size="11">'+(v>=1e8?'$'+v/1e8+'M':v>=1e5?'$'+v/1e5+'k':D(v,v%100?2:0))+'</text>'
 }
 const ticks=Math.min(last,w<420?3:6);
 for(let j=0;j<=ticks;j++){
   const i=Math.round(last*j/(ticks||1));
   svg+='<text x="'+x(i)+'" y="'+(h-4)+'" text-anchor="'+(!last?'middle':i===last?'end':i===0?'start':'middle')+'" font-size="11">'+date(days[i])+'</text>'
 }
 svg+='<defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".16"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".01"/></linearGradient><clipPath id="revealLines"><rect width="'+w+'" height="'+h+'"/></clipPath></defs><g clip-path="url(#revealLines)">';
 for(const j of [2,1,0]){
   const k=ids[j],path=lines[j].map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
   svg+='<g data-series="'+k+'" class="'+(visible.has(k)?'':'off')+'">';
   if(!j)svg+='<path d="'+path+' L'+right+' '+bot+' H'+left+'Z" fill="url(#shade)"/>';
   svg+=last?'<path d="'+path+'" fill="none" stroke-linejoin="round" stroke-width="'+(j?1.9:2.5)+'" stroke-dasharray="'+['none','6 3','2 2'][j]+'" stroke="'+colors[k]+'"/>':
     '<circle cx="'+x(0)+'" cy="'+y(lines[j][0])+'" r="'+(4+j*2)+'" fill="'+colors[k]+'"/>';
   svg+='</g>'
 }
 box.innerHTML=svg+'</g><g id="marker"></g></svg><div class="tip" role="status" hidden></div>';
 let idx=0;
 function show(i){
   idx=i;box.dataset.day=days[i];
   const focus=ids.findIndex(k=>visible.has(k));
   $('#marker').innerHTML='<path d="M'+x(i)+' 5 V'+bot+(focus<0?'':' M'+left+' '+y(lines[focus][i])+' H'+right)+'" stroke="#52646b" stroke-dasharray="3 3"/>'+
     lines.map((a,j)=>visible.has(ids[j])?'<circle cx="'+x(i)+'" cy="'+y(a[i])+'" r="4" fill="'+colors[ids[j]]+'" stroke="white"/>':'').join('');
   const t=$('.tip');t.hidden=false;
   t.innerHTML='<b>'+date(days[i])+' · '+mode+'</b>'+ids.map((k,j)=>row(mark(k)+D(lines[j][i],2))).join('');
   t.style.left=Math.max(0,Math.min(w-t.offsetWidth,x(i)+(x(i)>w/2?-t.offsetWidth-10:10)))+'px'
 }
 const locate=e=>Math.min(last,Math.max(0,Math.round((e.clientX-box.getBoundingClientRect().left-left)/dx)));
 const openDay=i=>{location.hash='alerts?day='+days[i]};
 box.onpointermove=e=>show(locate(e));box.onfocus=()=>show(idx);
 box.onpointerleave=box.onblur=()=>{$('.tip').hidden=true;$('#marker').innerHTML=''};
 box.onclick=e=>openDay(e.detail?locate(e):idx);
 box.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();openDay(idx);return}
   const i={ArrowLeft:idx-1,ArrowRight:idx+1,Home:0,End:last}[e.key];
   if(typeof i==='number'){e.preventDefault();show(Math.max(0,Math.min(last,i)))}
 }
}
const guide=$('#guide');
const steps=[
 ['overview','.brush','Explore the timeline','Drag across the small chart to compare a shorter period. Select a day on the main chart to see the review summary.'],
 ['threshold','#budget','Set a review limit','Move the daily limit to see how workload changes the fraud value flagged. Recovery is unknown.'],
 ['alerts','[data-alert]','Investigate an alert','Open a sampled payment to inspect the factors that shaped its score. Reveal the synthetic outcome when you’re ready.'],
 ['method','details summary','Check the evidence','Read how the daily ranking works, review the simulator’s limitations and download the study summaries.']
];
function positionTour(){
 if(!guide.open)return;
 const target=$(steps[+guide.dataset.step][1])||$('main h1');
 target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 const r=target.getBoundingClientRect(),pad=6;
 const mask=$('#spot'),side=target.matches('.brush')?22:pad;
 Object.assign(mask.style,{left:r.left-side+'px',top:r.top-pad+'px',width:r.width+2*side+'px',height:r.height+2*pad+'px'});
 const card=$('#guideBody');
 const left=Math.max(12,Math.min(innerWidth-card.offsetWidth-12,r.left+(r.width-card.offsetWidth)/2));
 const y=r.bottom+20+card.offsetHeight<=innerHeight?r.bottom+18:r.top-18-card.offsetHeight;
 card.style.left=left+'px';card.style.top=Math.max(8,y)+'px'
}
function endTour(){
 guide.close();persist('fd-tour-v1','done');
 render('overview');
 if(!reduced.matches)$$('.meter i,#revealLines rect').forEach(el=>el.classList.add('draw'));
 $$('.kpi .big').forEach(el=>countUp(el));
 $('#tourStart').focus({preventScroll:true})
}
function tour(i){
 guide.dataset.step=i;
 const [view,,heading,copy]=steps[i];
 if(!guide.open)guide.showModal();
 main.classList.remove('view-enter');render(view);
 guide.innerHTML='<div id="spot"></div><section id="guideBody"><small>Synthetic data · '+(i+1)+' of '+steps.length+'</small><h2 id="stepTitle">'+heading+'</h2><p id="stepText">'+copy+'</p>'+
 row('<button id="skipTour">Skip tour</button><div class="row">'+(i?'<button id="previousStep" aria-label="Previous step">'+I('chevron-left')+'</button>':'')+'<button class="primary" id="guideNext">'+(i===steps.length-1?'Finish':'Next '+I('arrow-right'))+'</button></div>')+'</section>';
 $('#skipTour').onclick=endTour;
 if(i)$('#previousStep').onclick=()=>tour(i-1);
 $('#guideNext').onclick=()=>i===steps.length-1?endTour():tour(i+1);
 $('#guideNext').focus({preventScroll:true});positionTour()
}
guide.oncancel=e=>{e.preventDefault();endTour()};
window.addEventListener('resize',positionTour);
