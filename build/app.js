'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)],I=k=>icons[k]||'';
const N=x=>Number(x).toLocaleString('en-US'),D=(c,d=0)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:d,minimumFractionDigits:d}).format(c/100),
P=(v,d=1)=>v==null?'Unavailable':(100*v).toFixed(d)+'%',compact=c=>'$'+(c>=1e8?(c/1e8).toFixed(2)+'M':c>=1e5?(c/1e5).toFixed(1)+'k':N(Math.round(c/100))),
date=s=>new Date(s.slice(0,10)+'T00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),
pretty=s=>s.replaceAll('_',' ').replace(/^./,a=>a.toUpperCase()).replace(' pos',' in store').replace(' net',' online');
const keys=['overview','models','alerts','patterns','pipeline'],data={};
for(const k of keys){try{data[k]=JSON.parse($('#json-'+k).textContent)}catch{}}
const O=data.overview?.data,M=data.models?.data,A=data.alerts?.data,T=data.patterns?.data,L=data.pipeline?.data;
const isTest=(data.overview||data.models)?.split==='test',period=O?.dates?.length?date(O.dates[0]).split(' ')[0]+' – '+date(O.dates.at(-1)).split(' ')[0]+' '+O.dates.at(-1).slice(0,4):'Period unavailable',phase=isTest?'Final test':'Validation preview';
const names={lgbm:'LightGBM',isoforest:'Isolation Forest',rules:'Rules'},ids=Object.keys(names),colors={lgbm:'var(--accent)',isoforest:'var(--violet)',rules:'var(--amber)'};
const mark=k=>'<span class="line"><i class="dot" style="background:'+colors[k]+'"></i>'+names[k]+'</span>';
const tabs={overview:['Overview','layout-dashboard'],threshold:['Review capacity','sliders-horizontal'],alerts:['Alert queue','scan-search'],patterns:['Fraud patterns','chart-no-axes-combined'],models:['Model comparison','layers'],pipeline:['Pipeline & data','database'],method:['Method','book-open']};
const nav=$('nav'),main=$('main'),dialog=$('dialog');
nav.innerHTML=Object.entries(tabs).map(([k,[label,icon]],i)=>([0,3,5].includes(i)?'<div class="group">'+({0:'Workspace',3:'Analysis',5:'Project'})[i]+'</div>':'')+'<a href="#'+k+'">'+I(icon)+label+'</a>').join('');
function el(tag,html,cl=''){return '<'+tag+' class="'+cl+'">'+html+'</'+tag+'>'}
const row=s=>el('div',s,'between'),chip=s=>el('span',s,'chip'),jump=(k,s)=>'<a class="jump" href="#'+k+'">'+s+I('arrow-right')+'</a>',
card=(s,cl='')=>el('section',s,'card '+cl),table=(heads,body)=>'<div class="scroller" role="region" aria-label="Table by '+heads[1]+'" ><table class="'+(heads.length===7?'wide':'standard')+'"><thead><tr>'+heads.map(a=>el('th',a)).join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map((t,i)=>'<td data-label="'+heads[i]+'">'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>',
kpi=(title,value,note,icon)=>card('<div class="line"><span class="square">'+I(icon)+'</span>'+title+'</div><div class="big">'+value+'</div><small>'+note+'</small>','kpi'),
meter=(pct,col)=>'<div class="meter"><i style="display:block;width:'+Math.min(100,pct*100)+'%;background:'+col+'"></i></div>',
seg=items=>'<div class="seg">'+items.map((a,i)=>'<button aria-pressed="'+(!i)+'">'+a+'</button>').join('')+'</div>';
function selectGroup(fn){
 const buttons=$$('.seg button');
 const apply=b=>{
   buttons.forEach(a=>a.setAttribute('aria-pressed',String(a===b)));
   fn(b.textContent)
 };
 buttons.forEach(b=>b.onclick=()=>{remember({mode:b.textContent});apply(b)});
 apply(buttons.find(b=>b.textContent===params().get('mode'))||buttons[0])
}
function save(name,s,type='text/csv'){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportCsv(){
 const rows=['period,method,daily_capacity,reviews,frauds_flagged,false_alarms,flagged_usd,precision,recall,value_recall,review_cost_usd'];
 for(const k of ids)for(const m of M[k].curve)rows.push([data.models.split,k,m.k,m.alerts,m.frauds_flagged,m.false_alarms,(m.flagged_cents/100).toFixed(2),m.precision,m.recall,m.value_recall,(m.review_cost_cents/100).toFixed(2)].join(','));
 save('fraud-desk-'+data.models.split+'.csv',rows.join('\n'))
}
function viewPeriod(){
 const sample=data.alerts?.sampling;
 return main.dataset.view==='alerts'&&sample
   ?date(sample.start)+' – '+date(sample.end)+' '+sample.end.slice(0,4)+' · Validation'
   :period+' · '+phase
}
function title(s,desc,actions=''){main.innerHTML='<div class="intro"><div><small class="mobile-date">'+viewPeriod()+'</small><h1>'+s+'</h1><p>'+desc+'</p></div><div class="actions">'+actions+'</div></div>'}
const exp='<button class="primary" id="export">'+I('download')+'Export CSV</button>';
const at=(k,n=policy())=>M[k].curve.find(v=>v.k===n);
function comparison(b=policy(),cost=defaultCost()){
 return table(['Method','Fraud value flagged','Frauds flagged','False alarms','Precision','Recall','Review cost'],ids.map(k=>{
 const m=at(k,b);return ['<div class="line">'+mark(k)+(O.chosen===k?chip('Selected'):'')+'</div>','<b>'+D(m.flagged_cents)+'</b>',N(m.frauds_flagged),N(m.false_alarms),P(m.precision),P(m.recall),D(m.alerts*cost,2)]}))
}
function merchantBox(id){
 const m=L?.context?.merchants?.[id];if(!m)return '';
 return '<section class="context-box"><h3>Merchant activity across cards</h3>'+
 row('Prior hour<b>'+N(m[0])+' payments</b>')+row('Prior 24 hours<b>'+N(m[1])+' payments</b>')+
 row('Spend in prior 24 hours<b>'+D(m[2],2)+'</b>')+
 row('Payment vs. 30-day mean<b>'+(m[3]==null?'No history':m[3].toFixed(2)+'×')+'</b>')+
 '<p>Earlier activity at the same merchant, shown for analyst review. These measures do not affect the frozen model score.</p></section>'
}
const reasonNames={n_1h:'Payments in the preceding hour',n_24h:'Payments in the previous day',n_7d:'Payments in the previous week',amt_1h:'Spend in the last hour ($)',amt_24h:'Spend in the last day ($)',amt_7d:'Spend in the last week ($)',log_amt:'Current payment ($)',med_30d:'30-day median ($)',amt_vs_med30:'Multiple of the usual amount',amt_z30:'Standard deviations from average',is_round:'Whole-dollar payment',above_max30:'Above prior 30-day high',hour_sin:'Hour of payment (UTC)',hour_cos:'Hour of payment (UTC)',is_night:'Overnight payment',is_weekend:'Weekend payment',secs_since_prev:'Seconds since last payment',km_home:'Distance from home (km)',km_prev:'Distance from last merchant (km)',kmh_prev:'Implied speed (km/h)',first_at_merchant:'New merchant',n_merchant_30d:'Visits to merchant in 30 days',first_in_category:'New category',cat_share_30d:'Category share in previous 30 days',n_category_24h:'Category payments in last day',merchants_7d:'Distinct merchants in last week'};
function explain(a,r){
 const f=r.feature,v=r.value;
 return v==null?'No history':f==='log_amt'?D(a.amount,2):f.startsWith('hour_')?a.ts.slice(11,16):f==='cat_share_30d'?P(v):/^(is_|first_|above_)/.test(f)?v?'Yes':'No':N(v)
}
function patterns(){
 title('Fraud patterns','Explore the synthetic test period. Training results are shown separately.');
 if(T.linked)linkedPatterns();
 main.insertAdjacentHTML('beforeend',card(row('<h2>Training fraud rate</h2>'+seg(['Category','Hour','Amount','Distance']))+'<div class="bars" id="bins"></div>'));
 function draw(s){
 const bins=Object.entries(T[s.toLowerCase()]).sort(([a,x],[b,y])=>s==='Hour'?+a-+b:y.f/y.n-x.f/x.n);
 const max=Math.max(...bins.map(([k,x])=>x.f/x.n));
 $('#bins').innerHTML=bins.map(([k,x])=>row('<b>'+(s==='Hour'?k.padStart(2,'0')+':00 UTC':pretty(k))+'</b><span>'+N(x.f)+' / '+N(x.n)+' &nbsp; · &nbsp; <b>'+P(x.f/x.n,2)+'</b></span>')+meter(x.f/x.n/max,colors.lgbm)).join('')
 }
 selectGroup(draw);
 const pure=Object.entries(T.category).filter(([k,v])=>v.n===v.f).map(([k])=>pretty(k));
 if(pure.length)main.insertAdjacentHTML('beforeend','<p class="note">Simulator effect · Every training transaction in these categories was labelled fraud — '+pure.join(', ')+'. This pattern may inflate model performance.</p>');
 if(T.cohort){
 const t=T.cohort;
 main.insertAdjacentHTML('beforeend',card('<h2>Activity around the first fraud</h2><p class="space">Across '+N(t.cards)+' cards with complete seven-day observation windows on both sides, excluding the fraud day.</p>'+table(['Period','Events','Spend'],[['Seven days before',N(t.before_events),D(t.before_cents,2)],['Seven days after',N(t.after_events),D(t.after_cents,2)]])+'<p class="note">Only cards with observed training fraud are included. Differences between windows cannot be attributed to fraud alone.</p>','space'))
 }
}
function models(){
 title('Model comparison','All methods share the same '+N(O.events)+' transactions. Change the daily limit to compare them at the same workload.',exp);
 if(M.lgbm.rank_curve)modelLab();
 const k=O.chosen,lead=ids.reduce((a,b)=>at(a).flagged_cents>=at(b).flagged_cents?a:b);
 main.insertAdjacentHTML('beforeend',card(row('<h2>Reference at '+policy()+' per day · '+names[k]+' selected on validation'+'</h2>'+chip(phase))+'<label class="focus-method space">Highlight method <select id="methodFocus"><option value="">All methods</option>'+ids.map(id=>'<option value="'+id+'">'+names[id]+'</option>').join('')+'</select></label><p class="space">'+names[lead]+' ranked first by flagged value for '+period+'.</p>'+comparison())+
 card('<h2>Monthly fraud value flagged · '+policy()+' per day</h2>'+table(['Method',...M[k].monthly.map(m=>m.month),'Average precision'],ids.map(j=>[mark(j),...M[j].monthly.map(m=>D(m.flagged_cents,2)),P(M[j].ap,2)])),'space')+
 card('<h2>What changes without the largest fraud?</h2><p class="space">At '+policy()+' daily slots, subtract that payment from queues that selected it, keeping all other decisions fixed.</p>'+table(['Method','Original value','Without largest fraud','Validation value'],ids.map(j=>[mark(j),D(at(j).flagged_cents,2),M[j].without_max==null?'Unavailable':D(M[j].without_max,2),D(O.validation_metrics[j].flagged_cents,2)])),'space')+
 '<p class="note">Average precision summarises precision as recall increases across the full ranking. It differs from precision within the daily queue. Rankings are not calibrated probabilities.</p>')
 const focus=$('#methodFocus');
 if(ids.includes(params().get('method')))focus.value=params().get('method');
 focus.onchange=()=>{
   remember({method:focus.value});
   $$('main tbody').forEach(body=>[...body.rows].forEach((tr,i)=>tr.classList.toggle('highlight',ids[i]===focus.value)))
 };
 focus.onchange()
}
function pipeline(){
 title('Pipeline & data','Sparkov → DuckDB → Parquet · '+N(L.customers)+' synthetic customers');
 main.insertAdjacentHTML('beforeend',el('div',kpi('Raw events',N(L.stages[0][1]),'Generated payments','database')+kpi('Rejected',N(L.rejected),'After quality checks','filter')+kpi('Clean events',N(O.rows),Object.keys(reasonNames).length+' inputs per event','layers')+kpi('Active cards',N(L.cards),'Distinct cards observed','shield-check'),'kpis')+
 pipelineLab()+
 (L.context?card('<h2>Merchant history across cards</h2><p class="space">DuckDB computed four additional measures for '+N(L.context.rows)+' payments in '+N(L.context.seconds)+' seconds. Merchant windows combine activity across card batches and exclude simultaneous payments. Open an alert to inspect its merchant history.</p>'+jump('alerts','Inspect alerts'),'space'):'')+
 card('<h2>Coverage and checks</h2><p class="space">'+O.start+' through '+O.end+' · '+(L.raw_bytes/1e9).toFixed(2)+' GB raw · '+(L.parquet_bytes/1e9).toFixed(2)+' GB feature files</p><p class="space">Training period · '+N(O.train)+' rows. Model fitting · '+N(O.fitted)+' rows. Validation · '+N(O.validation)+' rows. '+(isTest?'Test · '+N(O.events)+' rows.':'')+'</p><p class="space">Checks cover duplicate IDs, UTC consistency, positive amounts, labels and coordinate ranges. Stage timings can overlap. The generator passed a repeatability check on a small customer cohort.</p>','space'))
 wirePipeline()
}
function method(){
 title('Method','Synthetic research exercise · Offline end-of-day ranking');
 if(isTest)studyTimeline();
 let faqs=[['How does the daily queue work?','Rank by descending risk and break ties by the internal transaction key. Select up to the daily limit. One day’s unused slots expire. The proposed method maximises validation fraud value flagged at '+policy()+' reviews, with precision as the first tie-break.'],
 ['Where does the data come from?','The MIT-licensed Sparkov simulator creates synthetic card payments. It can replace ordinary activity on fraud days and cluster unusual amounts and hours. Results cannot be transferred to a real bank.'],
 ['What was available when scoring?','Each event uses its own payment details plus strictly earlier card history. Same-second peers are excluded. All '+Object.keys(reasonNames).length+' inputs are independent of outcome labels. Age and city-size bands are kept for audit only.'],
 ['How were the methods fitted?','The rules use documented cutoffs. Isolation Forest looks for unusual activity without labels. LightGBM learns from labelled examples. The full study draws a sample from each training batch ('+N(O.fitted)+' fitting rows) and uses a validation sample for early stopping. All later transactions are ranked. Training precedes validation. The final quarter is reserved for one comparison.'],
 ['How does the score threshold work?','An optional raw LightGBM cutoff filters the daily queue after ranking. This exploratory view was added after testing. It cannot validate a new operating policy. The original three-method comparison always uses the same review limit without a score floor.'],
 ['What does a flagged dollar mean?','Flagged value sums only fraudulent payments in the queue. Recovery is unknown. The capacity view lets you set a recovery assumption and subtract a review cost, initially '+D(defaultCost())+' per alert. The desk never blocks a card or intervenes in a payment.']];
 main.insertAdjacentHTML('beforeend',card('<h2>Study design</h2><div class="space">'+faqs.map(([s,t],i)=>'<details '+(!i?'open':'')+'><summary>'+s+'</summary><p>'+t+'</p></details>').join('')+'</div>')+
 card('<h2>Download the evidence</h2><p class="space">Run '+data.overview.run_id+' · '+phase+' · JSON summaries · Alert queue uses validation</p><div class="row wrap space">'+keys.map(k=>'<button data-file="'+k+'">'+I('download')+pretty(k)+'</button>').join('')+'</div>','space'))
 if($('#pack')){
 const button=document.createElement('button');button.innerHTML=I('book-open')+'Analyst pack (.md)';button.onclick=()=>save('Fraud_Desk_Analyst_Pack.md',JSON.parse($('#pack').textContent),'text/markdown');$('.wrap').append(button)
 }
 $$('[data-file]').forEach(b=>b.onclick=()=>save(b.dataset.file+'.json',JSON.stringify(data[b.dataset.file]),'application/json'))
}
function render(key){
 const name=tabs[key][0];document.title=name+' · Fraud Desk';main.dataset.view=key;
 $('#side').classList.remove('open');
 $('#bar').innerHTML='<button aria-label="Fraud Desk menu" id="menu" aria-expanded="false" aria-controls="side">'+I('menu')+'</button><div class="crumb"><span>Fraud Desk</span>'+I('chevron-right')+'<b>'+name+'</b></div><div class="badge">Synthetic data</div><div class="crumb">'+I('calendar-days')+'<span>'+viewPeriod()+'</span></div>';
 $('#menu').onclick=()=>{
   const open=$('#side').classList.toggle('open');
   $('#menu').setAttribute('aria-expanded',String(open));
   if(open)$('nav a[aria-current]').focus()
 };
 $$('nav a').forEach(a=>a.hash.split('?')[0]==='#'+key?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 try{
 const needs={overview:['overview','models'],threshold:['overview','models'],alerts:['alerts','overview'],patterns:['patterns','overview'],models:['overview','models'],pipeline:['overview','pipeline'],method:keys};
 const missing=needs[key].filter(k=>!data[k]?.data);
 if(missing.length)throw Error(missing.map(k=>k+'.json').join(', '));
 syncCapacityLinks();
 ({overview,threshold,alerts,patterns,models,pipeline,method})[key]();
 if($('#export'))$('#export').onclick=exportCsv
 }catch(e){title(name,'');main.insertAdjacentHTML('beforeend',card('<h2>'+I('triangle-alert')+' This view is unavailable</h2><p class="space">Missing or damaged data. Try another view or download a fresh copy of Fraud Desk.</p><small class="space"></small>','error'));$('.error small').textContent=e.message}
 window.scrollTo(0,0)
}
nav.addEventListener('click',e=>{if(e.target.closest('a')){$('#side').classList.remove('open');$('#menu').setAttribute('aria-expanded','false')}});
