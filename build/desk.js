// The operating point and its costs come from the frozen capacity curve.
const stops=()=>M.lgbm.curve.map(v=>v.k);
const defaultCost=()=>at('lgbm').review_cost_cents/at('lgbm').alerts;
const limit=()=>stops().includes(+params().get('capacity'))?+params().get('capacity'):policy();
const choices=(items,value)=>items.map(n=>'<option '+(n===value?'selected':'')+'>'+n+'</option>').join('');
function slider(id,value){
 const a=stops();
 return '<input type="range" id="'+id+'" min="'+a[0]+'" max="'+a.at(-1)+'" step="'+(a[1]-a[0])+'" value="'+value+'">'
}
function chartSVG(points,xLabel,yLabel,active,gain=false){
 const width=main.clientWidth<700?310:600,H=218,X=v=>40+v*(width-54),Y=v=>H-38-v*(H-55);
 const path=rows=>rows.map(([x,y])=>X(x)+','+Y(y)).join(' ');
 let svg='<svg class="axes" role="img" aria-label="'+yLabel+' by '+xLabel+'. Values for the selected point follow." viewBox="0 0 '+width+' '+H+'">';
 for(let n=0;n<=4;n++){
   const f=n/4;
   svg+='<path class="gridline" d="M40 '+Y(f)+'H'+X(1)+'"/><text x="34" y="'+(Y(f)+4)+'" text-anchor="end">'+P(f,0)+'</text>';
   const label=gain?stops()[Math.round(f*(stops().length-1))]:P(f,0);
   svg+='<text x="'+X(gain?label/stops().at(-1):f)+'" y="'+(H-22)+'" text-anchor="'+(n===4?'end':'middle')+'">'+label+'</text>'
 }
 svg+='<text x="'+X(.5)+'" y="'+(H-3)+'" text-anchor="middle">'+xLabel+'</text>';
 if(gain)svg+='<polygon points="'+path([...points.lgbm,...points.rules.slice().reverse()])+'" fill="var(--accent)" opacity=".12"/><path d="M'+X(active.lgbm[0])+' 12 V'+Y(0)+'" stroke="var(--sub)" stroke-dasharray="4 3"/>';
 for(const [i,k] of ids.entries()){
   svg+='<polyline fill="none" stroke="'+colors[k]+'" stroke-width="2.4" stroke-dasharray="'+['none','7 3','2 3'][i]+'" points="'+path(points[k])+'"/>'
 }
 for(const k of ids){
   const [x,y]=active[k];
   svg+='<circle data-point="'+k+'" cx="'+X(x)+'" cy="'+Y(y)+'" r="5" stroke="var(--surface)" stroke-width="2" fill="'+colors[k]+'"/>'
 }
 return svg+'</svg>'
}
function drawGain(b){
 const points={},active={};
 for(const k of ids){
   points[k]=M[k].curve.map(m=>[m.k/stops().at(-1),m.value_recall]);
   active[k]=points[k][stops().indexOf(b)]
 }
 const gap=at('lgbm',b).flagged_cents-at('rules',b).flagged_cents;
 $('#gain').dataset.limit=b;
 $('#gain').innerHTML=chartSVG(points,'Reviews per day','Share of fraud value flagged',active,true)+
 el('div',ids.map(k=>row(swatch(k)+'<b>'+P(active[k][1])+'</b>')).join(''),'chart-key')+
 '<p class="note">Shaded gap · LightGBM flagged '+D(Math.abs(gap),2)+(gap<0?' less':' more')+' than rules at this limit.</p>'
}
function threshold(){
 const sim=M.lgbm.threshold,caps=stops(),start=limit(),initial=policy(),unit=defaultCost();
 const other=+params().get('other'),compare=caps.includes(other)?other:(start===initial?caps.find(k=>k>=initial*2)||caps.at(-1):initial);
 title('Review capacity','Set a daily limit and compare the workload across '+O.dates.length+' days of synthetic payments.',exp);
 main.insertAdjacentHTML('beforeend','<div id="capacity-box" class="cols">'+
 card('<div class="stack"><label for="budget" class="between">Daily review limit <b id="cap" class="big"></b></label>'+slider('budget',start)+row('<small>'+caps[0]+'</small><small>'+caps.at(-1)+'</small>')+
 '<div class="row">'+caps.filter(n=>[initial/2,initial,initial*2].includes(n)).map(n=>'<button data-k="'+n+'">'+n+' / day</button>').join('')+'</div>'+
 (sim?'<label class="between" for="floor">Minimum LightGBM score <b id="floorLabel"></b></label><input type="range" id="floor" min="0" value="0" max="'+(sim.cuts.length-1)+'" step="1"><p class="caption">A higher score requirement can leave slots unused. Scores are raw model outputs, not probabilities.</p>':'')+
 '<div class="cols"><label>Cost per review ($)<input type="number" id="cost" value="'+unit/100+'" min="0" max="1000000" step=".01"></label><label>Hypothetical recovery (%)<input type="number" id="recovery" value="0" min="0" max="100" step=".01" placeholder="Optional"></label></div></div>')+
 card(row('<h2>LightGBM scenario</h2><button id="reset">Reset</button>')+'<div id="scenario" aria-live="polite"></div>')+'</div>'+
 el('div',card('<h2>Cumulative gain</h2><p class="caption">Share of fraud value flagged · No score floor</p><div id="gain"></div>')+
 card('<h2>Compare staffing levels</h2><p class="caption">LightGBM · Same cost and minimum score</p><label class="between space">Compare with daily limit<select id="other">'+choices(caps,compare)+'</select></label><div id="staff"></div>'),'cols')+
 card(row('<h2>Equal capacity comparison</h2>'+jump('models','Compare models'))+'<p class="caption">Same daily limit for all methods, with no minimum score. The CSV includes all limits at the original '+D(unit)+' cost.</p><div id="results"></div>'));
 const c=$('#cost'),r=$('#recovery'),otherField=$('#other');
 for(const f of [c,r,$('#floor')].filter(Boolean)){
   const v=params().get(f.id);
   if(v&&Number.isFinite(Number(v)))f.value=v;
   if(!f.validity.valid||!f.value)f.value=f.defaultValue
 }
 const line=(a,v)=>row('<span>'+a+'</span><b>'+v+'</b>');
 function update(){
   const b=+$('#budget').value,j=sim?+$('#floor').value:0,d=+otherField.value;
   const old=$('#flagged')?.textContent;
   cancelAnimationFrame($('#cap').frame);$('#cap').textContent=b;
   remember({capacity:b,cost:c.value,recovery:r.value,floor:j||null,other:d});
   syncCapacityLinks(b);
   $$('[data-k]').forEach(n=>n.setAttribute('aria-pressed',String(+n.dataset.k===b)));
   if(sim){$('#floorLabel').textContent=j?'≥ '+sim.cuts[j]:'Off';$('#floor').setAttribute('aria-valuetext',j?'At least '+sim.cuts[j]:'No minimum')}
   drawGain(b);
   if(!r.validity.valid||!c.validity.valid||!c.value){
     $('#scenario').textContent='Enter a valid review cost and a recovery percentage between 0 and 100.';
     $('#results').textContent=$('#staff').textContent='Check the inputs above.';return
   }
   const cost=Math.round(+c.value*100);
   function scenario(n){
     const m=at('lgbm',n);
     const [a,f,v]=sim?sim.grid[caps.indexOf(n)][j]:[m.alerts,m.frauds_flagged,m.flagged_cents];
     return {a,f,v,spent:a*cost,net:Math.round(v*Number(r.value)/100)-a*cost}
   }
   const {a,f,v,spent,net}=scenario(b);
   $('#scenario').innerHTML='<div class="big" id="flagged">'+D(v,2)+'</div><small>Fraud value flagged</small>'+
    '<div class="splitbar" aria-hidden="true"><i style="width:'+(a?100*f/a:0)+'%"></i><i style="width:'+(a?100*(a-f)/a:0)+'%"></i></div>'+
    line('Frauds flagged',N(f)+' of '+N(O.frauds))+line('False alarms',N(a-f))+line('Reviews',N(a))+
    line('Alerts per day (average)',(a/O.dates.length).toFixed(1))+line('Unused slots',N(b*O.dates.length-a))+
    line('Review cost',D(spent,2))+line('Break-even recovery','<span id="breakeven">'+(v?P(spent/v,2):'No flagged value')+'</span>')+
    '<div class="note">'+(r.value===''?'Enter a hypothetical recovery rate to estimate net savings.':line('Estimated net savings',D(net,2))+'<small>Assumed recovery less review costs. Actual savings are unknown.</small>')+'</div>';
   if(old&&old!==D(v,2)){countUp($('#flagged'),Number(old.replace(/[$,]/g,'')));$('#scenario').classList.toggle('updated',false);void $('#scenario').offsetWidth;$('#scenario').classList.add('updated')}
   $('#staff').innerHTML=[b,d].map((n,i)=>{
     const t=scenario(n);
     return '<section class="estimate"><h3>'+(i?'Comparison':'Current')+' · '+n+' per day</h3>'+line('Reviews',N(t.a))+line('Frauds flagged',N(t.f))+line('False alarms',N(t.a-t.f))+line('Value flagged',D(t.v,2))+line('Review cost',D(t.spent,2))+'</section>'
   }).join('');
   $('#results').innerHTML=comparison(b,cost);
   $('main a.jump').href='#models?capacity='+b
 }
 $$('main input,main select').forEach(a=>a.oninput=update);
 $$('[data-k]').forEach(a=>a.onclick=()=>{$('#budget').value=a.dataset.k;update()});
 $('#reset').onclick=()=>{$('#budget').value=initial;if(sim)$('#floor').value=0;c.value=unit/100;r.value=0;otherField.value=compare;update()};
 update()
}
window.addEventListener('resize',()=>{if($('#gain'))drawGain(+$('#budget').value)});
const reasonText={
 n_1h:'Earlier payments on this card in the past hour.',
 n_24h:'Earlier payments on this card in the past day.',
 n_7d:'Earlier payments on this card in the past week.',
 amt_7d:'Total spend on this card over the preceding week.',
 amt_vs_med30:'This amount divided by the median payment over the past 30 days.',
 amt_z30:'How far the amount sits from the 30-day mean, in standard deviations.',
 is_round:'Whether the amount is a whole number of dollars.',
 above_max30:'Whether this amount exceeds the highest payment in the previous 30 days.',
 hour_sin:'The model represents the UTC hour on a daily cycle.',
 hour_cos:'The model represents the UTC hour on a daily cycle.',
 is_night:'Whether the payment occurred before 06:00 UTC.',
 is_weekend:'Whether the UTC day was Saturday or Sunday.',
 secs_since_prev:'Time since the last earlier payment on this card.',
 km_home:'Straight-line distance between home and the merchant.',
 km_prev:'Straight-line distance from the previous merchant.',
 kmh_prev:'Distance divided by elapsed time between merchants. This is a proxy for travel.',
 first_at_merchant:'Whether this card has no earlier payment at this merchant.',
 n_merchant_30d:'Earlier payments at this merchant on this card over the past 30 days.',
 first_in_category:'Whether this card has no earlier payment in this category.',
 merchants_7d:'Different merchants visited with this card in the preceding week.',
 n_category_24h:'Earlier payments in this category on the same card during the previous day.',
 cat_share_30d:'The share of earlier payments on this card in this category over the previous 30 days.',
 amt_24h:'Total spend on this card during the previous day, excluding this payment.',
 amt_1h:'Total spend on this card in the hour immediately before this payment.',
 med_30d:'The middle payment amount for this card over the last 30 days.',
 log_amt:'The model uses the logarithm of one plus the payment amount in dollars.'
};
function alerts(){
 let day=O?.dates.includes(params().get('day'))?params().get('day'):null;
 let analyst=params().get('analyst')==='on',page=optionIndex('page',Math.ceil(A.length/10)),index=0;
 const decisions=new Map(),seen=new Set();
 const {budget,target}=data.alerts.sampling;
 const call=a=>a.flagged?'Flagged':'Below the cut';
 const counts=[true,false].flatMap(flag=>[1,0].map(y=>A.filter(a=>a.flagged===flag&&a.fraud===y).length));
 const mix=counts.every(n=>n===target)
   ?'This practice set is balanced on purpose: a quarter each of caught fraud, false alarms, missed fraud and correctly cleared payments. Real queues are not balanced; see Model comparison for real rates.'
   :'This practice set includes '+counts[0]+' caught frauds, '+counts[1]+' false alarms, '+counts[2]+' missed frauds and '+counts[3]+' correctly cleared payments. '+(counts[1]===0?'No validation payments flagged at this limit were legitimate. ':'')+'See Model comparison for full test rates.';
 const categories=[...new Set(A.map(a=>a.category))].sort();
 title('Alert queue','LightGBM · '+N(A.length)+' validation payments. The daily cut is fixed at rank '+budget+'.','<button id="analyst">'+I('scan-search')+'Analyst mode</button>');
 main.insertAdjacentHTML('beforeend',card('<div id="dayFilter"></div><div class="filters"><input id="search" type="search" placeholder="Find an alert or category" aria-label="Find alert or category"><select id="category" aria-label="Category"><option value="">All categories</option>'+categories.map(s=>'<option value="'+s+'">'+pretty(s)+'</option>').join('')+'</select><select id="order" aria-label="Sort alerts"><option>Practice order</option><option>Largest amount</option><option>Newest first</option><option>Highest score</option></select></div>'+
 '<div id="scorecard" role="status"></div><p class="caption space">J / K move · Enter opens · F flags · C clears · Esc closes</p><div id="list"></div><div class="space" id="pager"></div>')+
 '<p class="note">We sampled up to '+target+' examples per outcome from daily ranks 1–'+budget+' and '+(budget+1)+'–'+budget*3+'. Groups with fewer examples include every available payment. Fraud is overrepresented. Practice scores cannot estimate real-world performance.</p>');
 const search=$('#search'),order=$('#order'),category=$('#category');
 search.value=params().get('q')||'';
 order.selectedIndex=optionIndex('sort',order.length);
 if(categories.includes(params().get('category')))category.value=params().get('category');
 function score(){
   $('#analyst').setAttribute('aria-pressed',String(analyst));
   const cases=[...decisions.keys()].filter(i=>seen.has(i));
   const right=cases.filter(i=>decisions.get(i)===!!A[i].fraud).length;
   const model=cases.filter(i=>A[i].flagged===!!A[i].fraud).length;
   $('#scorecard').innerHTML=analyst?'<div class="note">'+row('<b>You '+right+' of '+cases.length+'</b><b>LightGBM '+model+' of '+cases.length+'</b>')+
     '<p>Decide before revealing. Only first attempts count during this visit. '+mix+'</p></div>':''
 }
 function inspect(i,action){
   const a=A[i],graded=analyst&&!seen.has(i);
   dialog.innerHTML=row('<h2>'+a.id+'</h2><button aria-label="Close" id="close">'+I('x')+'</button>')+
    '<div class="stack" tabindex="0" role="region" aria-label="Payment and score details"><div class="big">'+D(a.amount,2)+'</div><p>'+pretty(a.category)+' · '+a.ts+' UTC</p>'+
    row('Day rank <b>'+a.rank+' · '+call(a)+'</b>')+row('LightGBM raw score <b>'+a.score.toFixed(2)+'</b>')+
    '<h2>What shaped the score</h2>'+a.reasons.map(r=>'<div>'+row((reasonNames[r.feature]||pretty(r.feature))+'<b>'+explain(a,r)+'</b>')+
      meter(Math.abs(r.impact/a.reasons[0].impact),r.impact>0?colors.lgbm:'var(--violet)')+'<small>'+(r.impact>0?'Raises':'Lowers')+' the score by '+Math.abs(r.impact)+' raw units</small>'+
      (reasonText[r.feature]?'<p class="reason-note">'+reasonText[r.feature]+'</p>':'')+'</div>').join('')+
    '<p>TreeSHAP explains the model score. These factors do not prove fraud.</p>'+merchantBox(a.id)+
    '</div><div id="decision">'+(graded?'<div class="row"><button id="flag">Flag · F</button><button id="clear">Clear · C</button></div>':'')+
    '<button class="primary" id="reveal">'+I('eye')+'Reveal synthetic outcome</button></div>';
   $('#close').onclick=()=>dialog.close();
   const reveal=$('#reveal');
   const decide=v=>{
     if(!graded||seen.has(i))return;
     decisions.set(i,v);
     $('#flag').setAttribute('aria-pressed',String(v));$('#clear').setAttribute('aria-pressed',String(!v));
     reveal.disabled=false
   };
   if(graded){
     reveal.disabled=true;$('#flag').onclick=()=>decide(true);$('#clear').onclick=()=>decide(false);
     if(action||decisions.has(i))decide(action?action==='f':decisions.get(i))
   }
   reveal.onclick=()=>{
     if(graded&&!decisions.has(i))return;
     seen.add(i);score();
     const result=decisions.has(i)?' · You '+(decisions.get(i)?'flagged':'cleared'):'';
     $('#decision').innerHTML='<div class="outcome updated" role="status">'+(a.fraud?'Confirmed synthetic fraud':'Legitimate synthetic payment')+result+'</div>';
     $('[data-alert="'+i+'"] .state').textContent='Reviewed';
     $('#decision').scrollIntoView({block:'nearest'})
   };
   dialog.showModal();dialog.scrollTop=0;
   dialog.querySelectorAll('.meter i').forEach(n=>n.classList.add('draw'));
   dialog.onkeydown=e=>{
     const k=e.key.toLowerCase();
     if(e.ctrlKey||e.metaKey||e.altKey)return;
     if(graded&&['f','c'].includes(k)){e.preventDefault();decide(k==='f');reveal.focus()}
     if(['j','k'].includes(k)){e.preventDefault();dialog.close();move(k);cards()[index]?.click()}
   };
   if(action)reveal.focus()
 }
 function cards(){return $$('[data-alert]')}
 function move(k){
   let next=index+(k==='j'?1:-1);
   if(next<0&&page){page--;draw();next=cards().length-1}
   if(next>=cards().length&&!$('#next').disabled){page++;draw();next=0}
   index=Math.min(cards().length-1,Math.max(0,next));cards()[index]?.focus()
 }
 function draw(){
   const before=new Map(cards().map(b=>[b.dataset.alert,b.getBoundingClientRect()]));
   index=0;score();
   $('#dayFilter').innerHTML=day?row('<b id="queueDay" data-date="'+day+'">'+I('calendar-days')+' '+date(day)+' · UTC</b><button id="clearDay">Clear date '+I('x')+'</button>'):'';
   if(day&&isTest){
     const totals=M?.lgbm.by_day?.[budget]?.[O.dates.indexOf(day)];
     if(totals)$('#dayFilter').insertAdjacentHTML('beforeend','<p class="note">Final test · LightGBM · '+N(totals[0])+' reviews · '+N(totals[1])+' frauds flagged · '+N(totals[2])+' false alarms · '+D(totals[3],2)+' fraud value flagged</p>');
   }
   if(day)$('#clearDay').onclick=()=>{day=null;page=0;draw();search.focus()};
   const q=search.value.toLowerCase(),o=order.selectedIndex;
   const found=A.map((a,i)=>({...a,i})).filter(a=>(!day||a.ts.startsWith(day))&&(!category.value||category.value===a.category)&&(a.id+' '+pretty(a.category)).toLowerCase().includes(q)).sort((a,b)=>o===1?b.amount-a.amount:o===2?b.ts.localeCompare(a.ts):o===3?b.score-a.score:a.i-b.i);
   page=Math.min(page,Math.max(0,Math.ceil(found.length/10)-1));
   remember({day,q:search.value,sort:o||null,page:page||null,category:category.value,analyst:analyst?'on':null});
   $('#list').innerHTML=found.length?found.slice(page*10,page*10+10).map(a=>
     '<button class="case-card" data-alert="'+a.i+'"><span><b>'+a.id+'</b><small>'+date(a.ts)+' · '+a.ts.slice(11,16)+' UTC</small></span>'+
     '<span>'+pretty(a.category)+'<small>'+N(a.km)+' km from home</small></span><b>'+D(a.amount,2)+'</b><span>'+call(a)+'<small>Rank '+a.rank+' · Score '+a.score.toFixed(2)+'</small></span><span class="state">'+(seen.has(a.i)?'Reviewed':'Inspect')+'</span>'+I('chevron-right')+'</button>').join(''):
     '<p class="space">'+(day&&!q&&!category.value?'No sampled alerts on this date. Clear the date to browse the validation practice set.':'No matching alerts. Try a different ID or category.')+'</p>';
   $('#pager').innerHTML=row('<span>'+found.length+' examples · Page '+(page+1)+'</span><div class="row"><button aria-label="Previous page" id="prev" '+(!page?'disabled':'')+'>'+I('chevron-left')+'</button><button aria-label="Next page" id="next" '+((page+1)*10>=found.length?'disabled':'')+'>'+I('chevron-right')+'</button></div>');
   $('#next').onclick=()=>{page++;draw();cards()[0].focus()};$('#prev').onclick=()=>{page--;draw();cards()[0].focus()};
   cards().forEach((b,n)=>{
     b.onfocus=()=>index=n;
     b.onclick=()=>inspect(+b.dataset.alert);
     if(before.size&&!reduced.matches){
       const prev=before.get(b.dataset.alert),rect=b.getBoundingClientRect();
       b.animate([{transform:'translateY('+(prev?prev.top-rect.top:10)+'px)',opacity:prev?1:0},{transform:'translateY(0)',opacity:1}],{duration:230,easing:'ease-out'})
     }
   })
 }
 $('#analyst').onclick=()=>{analyst=!analyst;score();remember({analyst:analyst?'on':null})};
 search.oninput=order.onchange=category.onchange=()=>{page=0;draw()};
 document.onkeydown=e=>{
   if(!$('#analyst')||$('dialog[open]')||e.target.matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
   const k=e.key.toLowerCase();
   if(k==='j'||k==='k'){move(k);return}
   const b=cards()[index];if(!b)return;
   if(k==='f'||k==='c'){
     e.preventDefault();analyst=true;score();remember({analyst:'on'});b.focus();inspect(+b.dataset.alert,k)
   }else if(k==='enter'&&e.target===main)b.click()
 };
 draw()
}

function linkedPatterns(){
 const x=T.linked,groups=['amount','distance','weekday'];
 const rates=x.cells.flat().map(r=>r[1]);
 const peak=Math.max(...rates);
 const hour=h=>String(h).padStart(2,'0');
 let selected=params().get('cell');
 const entry=id=>{const [h,c]=id.split(':');return x.cells[h][c]};
 if(!/^\d+:\d+$/.test(selected)||!x.cells[selected.split(':')[0]]?.[selected.split(':')[1]])selected=null;
 let offset=selected?+selected.split(':')[0]:0;
 const rate=([n,f])=>!n?'—':f&&f/n<.001?'<0.1%':P(f/n);
 const summary=([n,f])=>N(f)+' frauds in '+N(n)+' payments';
 const label=id=>pretty(x.category[+id.split(':')[1]])+' · '+hour(+id.split(':')[0])+':00 UTC';
 main.insertAdjacentHTML('beforeend',card(row('<h2>Frauds by category and hour</h2>'+chip(period))+
 '<p class="caption">Select a cell to filter the charts. Stronger shading shows more frauds. A dash means no payments.</p>'+
 row('<b id="hours"></b><div class="row"><button id="prevHours" aria-label="Earlier hours">'+I('chevron-left')+'</button><button id="nextHours" aria-label="Later hours">'+I('chevron-right')+'</button></div>')+
 '<div id="heat"></div><p role="status" class="note" id="cellInfo"></p>','heat-card')+
 row('<div id="slice" aria-live="polite"></div><button id="clearSlice">All payments</button>')+
 '<div class="linked-grid">'+groups.map((k,i)=>card('<h2>'+['Amount band','Distance from home','Day of week'][i]+'</h2><div id="linked-'+k+'"></div>')).join('')+'</div>'+
 '<div class="linked-grid" id="findings"></div><p class="note">Synthetic data · The simulator groups fraud into bursts and can suppress ordinary activity. High rates in small groups may be unstable. These patterns cannot establish real customer behaviour.</p><h2 class="space">Training activity</h2><p class="caption training">Separate training population · '+N(O.train)+' payments. Test filters do not apply.</p>');
 function paint(){
   const per=Math.min(12,Math.max(1,Math.floor(($('#heat').clientWidth-110)/53)));
   offset=Math.floor(offset/per)*per;
   const hours=x.cells.map((_,i)=>i).slice(offset,offset+per);
   $('#hours').textContent=hour(offset)+':00 – '+hour(hours.at(-1))+':59 UTC';
   $('#prevHours').disabled=!offset;$('#nextHours').disabled=offset+per>=x.cells.length;
   $('#prevHours').onclick=()=>{offset-=per;paint();if(!offset)$('#nextHours').focus()};
   $('#nextHours').onclick=()=>{offset+=per;paint();if($('#nextHours').disabled)$('#prevHours').focus()};
   const box=$('#heat');
   box.style.gridTemplateColumns='minmax(92px,1.9fr) repeat('+hours.length+',minmax(44px,1fr))';
   box.innerHTML='<strong>UTC hour</strong>'+hours.map(h=>'<strong>'+hour(h)+'</strong>').join('')+
    x.category.map((k,c)=>'<span>'+pretty(k)+'</span>'+hours.map(h=>{
      const id=h+':'+c,r=entry(id),pct=r[0]?r[1]/r[0]:0;
      const intensity=peak?Math.sqrt(r[1]/peak):0;
      const display=r[0]?N(r[1]):'—';
      return '<button class="tile" style="--heat:'+Math.round(intensity*100)+'%" data-cell="'+id+'" aria-pressed="'+(selected===id)+'" aria-label="'+display+' · '+label(id)+', '+summary(r)+'">'+display+'</button>'
    }).join('')).join('');
   $$('[data-cell]').forEach((btn,i)=>{
     btn.tabIndex=i?-1:0;
     const id=btn.dataset.cell;
     btn.onpointerenter=()=>$('#cellInfo').textContent=label(id)+' · '+summary(entry(id))+' · '+rate(entry(id));
     btn.onfocus=()=>{
       $$('[data-cell]').forEach(n=>n.tabIndex=n===btn?0:-1);
       btn.onpointerenter()
     };
     btn.onclick=()=>{selected=id===selected?null:id;link()};
     btn.onkeydown=e=>{
       const keys={ArrowDown:per,ArrowUp:-per,ArrowRight:1,ArrowLeft:-1};
       if(!Object.hasOwn(keys,e.key))return;
       e.preventDefault();const buttons=$$('[data-cell]');
       buttons[buttons.indexOf(btn)+keys[e.key]]?.focus()
     }
   })
 }
 function link(){
   remember({cell:selected});
   $$('[data-cell]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cell===selected)));
   const cells=selected?[entry(selected)]:x.cells.flat();
   const totals=[0,1].map(i=>cells.reduce((s,r)=>s+r[i],0));
   $('#slice').innerHTML='<h2>'+(selected?label(selected):'All hours and categories')+'</h2><small>'+summary(totals)+'</small>';
   $('#cellInfo').textContent=selected?label(selected)+' · '+summary(totals):'Hover or use arrow keys to inspect a tile. Select to filter.';
   $('#clearSlice').disabled=!selected;
   $('#findings').innerHTML='';
   groups.forEach((k,g)=>{
     const list=x[k].map((name,i)=>[...([0,1].map(j=>cells.reduce((s,r)=>s+r[3+g][i][j],0))),name]);
     const eligible=list.filter(r=>r[0]).sort((a,b)=>b[1]/b[0]-a[1]/a[0]);
     const top=eligible[0],max=top?.[1]/top?.[0]||1;
     $('#linked-'+k).innerHTML=list.map(([n,f,name])=>'<div data-n="'+n+'">'+row('<b>'+name+'</b><b>'+rate([n,f])+'</b>')+
       meter(n?f/n/max:0,colors.lgbm)+'<small>'+summary([n,f])+'</small></div>').join('');
     const heading=['Amount','Distance','Weekday'][g];
     $('#findings').insertAdjacentHTML('beforeend',card('<h3>'+heading+'</h3><p>'+(!top?'No payments for this selection.':!top[1]?'No labelled fraud in the selected payments.':top[2]+' had the highest observed rate in this breakdown ('+summary(top)+').')+'</p>'))
   })
 }
 $('#clearSlice').onclick=()=>{selected=null;link();$('[data-cell]').focus()};
 paint();link();
 const heat=$('#heat');
 let width=heat.clientWidth;
 const observer=new ResizeObserver(()=>{
   if(!heat.isConnected)return observer.disconnect();
   if(heat.clientWidth!==width){width=heat.clientWidth;paint()}
 });
 observer.observe($('#heat'))
}

function syncCapacityLinks(b){
 for(const link of $$('nav a')){
   const key=link.hash.slice(1).split('?')[0];
   if(['threshold','models'].includes(key))link.hash=key+(b?'?capacity='+b:'')
 }
}
function modelLab(){
 const metrics=ids.map(k=>'<div data-matrix="'+k+'"></div>').join('');
 main.insertAdjacentHTML('beforeend',card('<label class="between" for="modelBudget">Daily reviews per method <b class="green" id="modelLimit"></b></label>'+slider('modelBudget',limit())+
   row('<small>Equal capacity · No score floor</small>'+jump('threshold','Adjust staffing')),'policy')+
   el('div',card('<h2>Precision and recall</h2><p class="caption">Precision by recall · Markers show the selected limit</p><div id="pr"></div><p class="caption">Each curve expands the daily queue in rank order. The tail beyond the slider is sampled through full coverage.</p>')+
   card(row('<h2>Cumulative fraud value</h2><button id="play" class="primary">Play</button>')+
   '<label for="raceRank" class="between space">Daily rank <b id="position"></b></label><input id="raceRank" type="range" min="1" value="1">'+
   ids.map(k=>'<div class="runner">'+row(swatch(k)+'<b data-runner="'+k+'"></b>')+'<div class="meter"><i style="background:'+colors[k]+'"></i></div></div>').join('')+
   '<p class="caption">Add the next payment from each day up to the selected limit. The scale covers all fraud value in the period.</p>'),'cols')+
   card('<h2>Review outcomes</h2><p class="caption">A flagged payment is a positive decision. The remaining payments stay outside the queue.</p><div class="linked-grid">'+metrics+'</div>','matrix'));
 const budget=$('#modelBudget'),rank=$('#raceRank'),play=$('#play');
 const points=Object.fromEntries(ids.map(k=>[k,M[k].rank_curve.map(([,a,f])=>[f/O.frauds,f/a])]));
 let clock;
 function pause(){clearInterval(clock);clock=null;play.textContent='Play'}
 function race(){
   const n=+rank.value;
   $('#position').textContent=n+' / '+rank.max;
   for(const k of ids){
     const v=M[k].rank_curve[n-1][3],amount=$('[data-runner="'+k+'"]');
     amount.textContent=D(v,2);
     amount.closest('.runner').querySelector('.meter i').style.transform='scaleX('+v/O.total+')'
   }
   if(n===+rank.max)pause()
 }
 function precision(){
   const b=+budget.value,active=Object.fromEntries(ids.map(k=>[k,points[k][b-1]]));
   $('#pr').innerHTML=chartSVG(points,'Recall','Precision',active)+ids.map(k=>row(swatch(k)+'<span>'+P(at(k,b).precision)+' precision · '+P(at(k,b).recall)+' recall</span>')).join('')
 }
 function update(){
   pause();
   const b=+budget.value;
   remember({capacity:b});syncCapacityLinks(b);
   $('.policy .jump').href='#threshold?capacity='+b;
   $('#modelLimit').textContent=N(b);
   rank.max=b;rank.value=b;
   race();precision();
   const detail=(name,v)=>row('<span>'+name+'</span><b>'+N(v)+'</b>');
   for(const k of ids){
     const m=at(k,b);
     $('[data-matrix="'+k+'"]').innerHTML=swatch(k)+detail('Frauds flagged',m.frauds_flagged)+detail('False alarms',m.false_alarms)+detail('Missed frauds',O.frauds-m.frauds_flagged)+detail('Correct clears',O.events-O.frauds-m.false_alarms)
   }
 }
 budget.oninput=update;
 rank.oninput=()=>{pause();race()};
 play.onclick=()=>{
   if(clock)return pause();
   if(reduced.matches){rank.value=rank.max;race();return}
   if(rank.value===rank.max)rank.value=1;
   race();play.textContent='Pause';
   clock=setInterval(()=>{
     if(!rank.isConnected)return pause();
     rank.value=reduced.matches?rank.max:+rank.value+1;race()
   },Math.max(28,Math.min(200,5500/rank.max)))
 };
 update();
 const observer=new ResizeObserver(()=>{if(!budget.isConnected){pause();observer.disconnect()}else precision()});
 observer.observe(budget);
}

const checks=[
 'The generator must produce every expected chunk. Repeated runs on a small cohort checked reproducibility.',
 'Check that each file can be read and safely convert amounts to cents. Discard names and addresses.',
 'Reconcile UTC and epoch time. Check duplicate keys, positive amounts, coordinates and binary labels.',
 'Check that no future or same-second payment enters the history. Remove outcomes before scoring.',
 'Fit on earlier rows. Choose a method on validation data and lock the decision before the test.',
 'Check the daily review limit, then reconcile fraud counts and flagged cents against the full period.',
 'Check that all summaries share a run, that examples are de-identified and daily measures reconcile.'
];
function pipelineLab(){
 const max=Math.max(...L.stages.map(r=>r[2]));
 const unit=i=>i===4?'fit rows':i===L.stages.length-1?'examples':'payments';
 return card(row('<h2>Processing stages</h2><button id="flowToggle">Pause flow</button>')+
   '<ol id="flow">'+L.stages.map(([s,n],i)=>'<li><span>'+s+'</span><b>'+N(n)+'</b><small>'+unit(i)+'</small></li>').join('')+'</ol>'+
   '<p class="caption">Counts refer to each stage’s inputs or outputs. The fitting sample and the test population are separate. Animation shows order only.</p>')+
   el('div',card('<h2>Stage duration</h2><p class="caption">Select a stage to see its checks. Times can overlap.</p><div class="durations">'+
   L.stages.map(([s,n,t],i)=>'<button data-stage="'+i+'">'+row('<span>'+s+'</span><b>'+N(t)+' s</b>')+meter(t/max,colors.lgbm)+'</button>').join('')+'</div>')+
   card('<div id="checks" aria-live="polite"></div><p class="note">Checks cover duplicate IDs, UTC consistency, positive amounts, labels and coordinate ranges. Stage timings can overlap.</p>'),'cols space')+
   card('<div id="example"><h2>From payment to '+Object.keys(reasonNames).length+' inputs</h2><div id="sampleRow"></div><div id="formula"></div>'+
     row('<button id="featureBack">Back</button><span id="featureStep"></span><button id="featureNext" class="primary">Next</button>')+'</div>')
}
function wirePipeline(){
 const stages=$$('[data-stage]'),flow=$('#flow'),toggle=$('#flowToggle');
 let i=0,paused=false;
 function advance(){
   if(!flow.isConnected||reduced.matches||i===L.stages.length){
     toggle.hidden=true;toggle.style.display='none';return
   }
   if(!paused&&!flow.matches(':hover')){
     flow.children[i].classList.add('processed');i++
   }
   setTimeout(advance,340)
 }
 toggle.onclick=()=>{paused=!paused;toggle.textContent=paused?'Resume flow':'Pause flow'};
 advance();
 function choose(index){
   const [name,n,t]=L.stages[index];
   stages.forEach((el,i)=>el.setAttribute('aria-pressed',String(index===i)));
   $('#checks').innerHTML='<small>Quality checks</small><h2>'+name+'</h2><div class="big">'+N(n)+'</div><p>'+N(t)+' seconds recorded</p><p class="space">'+checks[index]+'</p>';
   remember({stage:index})
 }
 stages.forEach((button,j)=>button.onclick=()=>choose(j));
 choose(params().has('stage')?optionIndex('stage',stages.length):2);
 // An illustrative first payment has no earlier events or coordinates to disclose.
 const cents=Math.round(O.total/O.frauds),day=O.dates[0];
 const hourly=T?.linked?.cells.map(cells=>cells.reduce((sum,c)=>sum+c[0],0))||[];
 const h=hourly.length?hourly.indexOf(Math.max(...hourly)):0;
 const time=new Date(day+'T00:00Z'),theta=2*Math.PI*h/24;
 const values={
   log_amt:N(Math.log1p(cents/100)),is_round:Number(cents%100===0),above_max30:0,
   hour_sin:N(Math.sin(theta)),hour_cos:N(Math.cos(theta)),is_night:Number(h<6),
   is_weekend:Number([0,6].includes(time.getUTCDay())),km_home:'0 km',
   first_at_merchant:1,first_in_category:1
 };
 const steps=[
   ['Earlier activity','Only strictly earlier card payments count. Empty windows have zero payments and zero spend.','n_1h n_24h n_7d amt_1h amt_24h amt_7d'],
   ['Payment amount','Take the natural log of one plus the USD amount. Compare with earlier spending only when history exists. The high flag defaults to zero.','log_amt med_30d amt_vs_med30 amt_z30 is_round above_max30'],
   ['Time and distance','Encode the hour on a daily cycle with sine and cosine. No prior location means no travel speed. The illustrative merchant is at home.','hour_sin hour_cos is_night is_weekend secs_since_prev km_home km_prev kmh_prev'],
   ['Merchant and category','A first visit sets both novelty flags. A category share needs a nonempty history.','first_at_merchant n_merchant_30d first_in_category cat_share_30d n_category_24h merchants_7d']
 ];
 $('#sampleRow').innerHTML='<p class="note">Illustrative first payment · '+D(cents,2)+' · '+date(day)+' · '+String(h).padStart(2,'0')+':00 UTC. Constructed from the mean labelled fraud amount, the period start and the busiest payment hour. No actual record or outcome is shown.</p>';
 let part=optionIndex('part',steps.length);
 function show(){
   const [heading,copy,keys]=steps[part];
   $('#formula').innerHTML='<h3>'+heading+'</h3><p>'+copy+'</p>'+keys.split(' ').map(k=>{
     const v=values[k]??(/^(n_|merchants_|amt_\d)/.test(k)?0:'Missing');
     return '<div class="field">'+row('<code data-feature>'+k+'</code><b>'+v+'</b>')+'<small>'+reasonNames[k]+'</small></div>'
   }).join('');
   $('#featureStep').textContent=(part+1)+' of '+steps.length;
   $('#featureBack').disabled=part===0;$('#featureNext').disabled=part===steps.length-1;
   remember({part})
 }
 for(const [id,delta] of [['#featureNext',1],['#featureBack',-1]]){
   $(id).onclick=()=>{part+=delta;show();$('#example').scrollIntoView({block:'start'});if($(id).disabled)$(delta>0?'#featureBack':'#featureNext').focus({preventScroll:true})}
 }
 show()
}

function studyTimeline(){
 const test=new Date(O.dates[0]+'T00:00Z');
 const months=new Set(O.dates.map(s=>s.slice(0,7))).size;
 const month=(d,shift=0)=>new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+shift,1)).toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
 const sequence=[
   ['Training',month(new Date(O.start+'T00:00Z'))+' – '+month(test,-months-1),O.train,'The fitting sample used '+N(O.fitted)+' rows. Features use only earlier history.'],
   ['Validation',month(test,-months)+' – '+month(test,-1),O.validation,'Compare the rankings at '+policy()+' daily reviews. Use precision to break ties in flagged value.'],
   ['Freeze','Before the test',O.validation,'Lock '+names[O.chosen]+' using the same validation rows. No additional payments enter this decision.'],
   ['One-time test',period,O.events,'Apply the frozen decision to later payments. The interactive scenarios reuse the saved rankings.']
 ];
 const cards=[
   ['shield-check','Why hold data back?','Future payments test the choice made on earlier data. Changing the policy after seeing them would need a fresh evaluation.'],
   ['crosshair','Why accuracy misleads','Clearing every payment would score '+P(1-O.frauds/O.events,2)+' accuracy and miss all '+N(O.frauds)+' frauds. Compare fraud value and workload together.'],
   ['triangle-alert','What synthetic data leaves out','The simulator clusters fraud and suppresses ordinary activity. It cannot establish live performance, investigation delays or money recovered.']
 ];
 main.insertAdjacentHTML('beforeend',card('<h2>How the study unfolded</h2><ol id="timeline">'+sequence.map(([name,when,count,copy])=>
   '<li>'+row('<h3>'+name+'</h3><small>'+when+'</small>')+'<b>'+N(count)+' rows</b><p>'+copy+'</p></li>').join('')+'</ol>')+
   el('div',cards.map(([icon,h,p])=>card('<span class="square">'+I(icon)+'</span><h3>'+h+'</h3><p>'+p+'</p>','lesson')).join(''),'linked-grid lessons'));
 if(!reduced.matches&&'IntersectionObserver' in window){
   const watch=new IntersectionObserver(entries=>entries.forEach(e=>{
     if(e.isIntersecting){e.target.classList.add('view-enter');watch.unobserve(e.target)}
     else if(!e.target.isConnected)watch.unobserve(e.target)
   }),{threshold:.15});
   $$('#timeline li,.lesson').forEach(n=>watch.observe(n))
 }
}
