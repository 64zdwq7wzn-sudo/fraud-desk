const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const url=require('node:url').pathToFileURL(require('node:path').resolve('site/index.html')).href;
const read=k=>JSON.parse(fs.readFileSync('site/data/'+k+'.json')).data;
const O=read('overview'),M=read('models'),A=read('alerts'),L=read('pipeline'),T=read('patterns');
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const routes=['overview','threshold','alerts','patterns','models','pipeline','method'];
async function run(b,step){
 const errors=[];
 const p=await b.newPage({reducedMotion:'reduce',viewport:{width:390,height:890}});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
 p.setDefaultTimeout(3000);
 const at=s=>p.locator(s),txt=s=>at(s).innerText(),key=s=>p.keyboard.press(s);
 const go=async s=>{await p.goto(url+'#'+s);await at('main[data-view="'+s.split('?')[0]+'"] h1').waitFor()};
 const tests={
 async 3(){
   await go('threshold');
   assert.equal(await at('#recovery').inputValue(),'0');
   assert.equal(await at('#gain [data-point]').count(),3);
   await at('#budget').fill('200');await at('#budget').press('ArrowRight');
   const v=M.lgbm.curve[20];
   assert.equal(await txt('#cap'),String(v.k));
   assert.equal(await txt('#flagged'),money(v.flagged_cents));
   assert.equal(await txt('#breakeven'),(100*v.review_cost_cents/v.flagged_cents).toFixed(2)+'%');
   assert.equal(await at('#gain').getAttribute('data-limit'),'210');
   await at('#other').selectOption('50');
   assert.ok((await txt('#staff')).includes(money(M.lgbm.curve[4].flagged_cents)));
   await at('#floor').press('End');
   assert.equal(await txt('#breakeven'),'No flagged value');
   await at('#cost').fill('-1');assert.match(await txt('#scenario'),/valid review cost/);
 },
 async 4(){
   await go('alerts');
   assert.equal(await at('.case-card').count(),10);
   await at('#analyst').click();
   await at('[data-alert]').first().focus();await key('j');
   assert.ok(await at('[data-alert]').nth(1).evaluate(e=>e===document.activeElement));
   await key('k');await key('Enter');await at('dialog[open]').waitFor();
   assert.ok(await at('#reveal').isDisabled());
   assert.equal(await at('.reason-note').count(),A[0].reasons.length);
   await key('c');await at('#reveal').click();await at('.outcome').waitFor();
   await key('Escape');
   assert.match(await txt('#scorecard'),/You 0 of 1.*LightGBM 1 of 1/s);
   await key('j');await key('f');await at('#reveal').click();
   await key('Escape');assert.match(await txt('#scorecard'),/You 1 of 2/);
   await at('#category').selectOption({index:1});
   assert.ok(await at('.case-card').count()>0);
   await p.reload();assert.equal(await at('#analyst').getAttribute('aria-pressed'),'true');
 },
 async 5(){
   await go('patterns');
   assert.ok(await at('[data-cell]').count()>0);
   const button=at('[data-cell]').first();
   const [h,c]=(await button.getAttribute('data-cell')).split(':');
   assert.equal(await button.innerText(),T.linked.cells[h][c][1].toLocaleString('en-US'));await button.hover();assert.match(await txt('#cellInfo'),/UTC/);await button.click();
   const v=T.linked.cells[h][c];
   assert.ok((await txt('#slice')).includes(v[0].toLocaleString('en-US')));
   for(const [i,k] of ['amount','distance','weekday'].entries()){
     const counts=await at('#linked-'+k+' [data-n]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.n));
     assert.equal(counts.reduce((s,n)=>s+n,0),v[0]);
   }
   await at('#clearSlice').click();assert.ok((await txt('#slice')).includes(O.events.toLocaleString('en-US')));
   await at('#nextHours').click();
   assert.notEqual(await at('[data-cell]').first().getAttribute('data-cell'),h+':'+c);
 },
 async 6(){
   await go('threshold?capacity=200');await key('5');await at('#modelBudget').waitFor();
   assert.equal(await at('#modelBudget').inputValue(),'200');
   await at('#modelBudget').fill('150');
   assert.equal(await at('#pr [data-point]').count(),3);
   for(const k of Object.keys(M)){
     const m=M[k].curve[14],out=await txt('[data-matrix="'+k+'"]');
     for(const n of [m.frauds_flagged,m.false_alarms,O.frauds-m.frauds_flagged,O.events-O.frauds-m.false_alarms])assert.ok(out.includes(n.toLocaleString('en-US')));
   }
   await at('#raceRank').fill('11');assert.equal(await txt('[data-runner="lgbm"]'),money(M.lgbm.rank_curve[10][3]));
   await at('#play').click();assert.equal(await at('#raceRank').inputValue(),'150');
   await p.emulateMedia({reducedMotion:'no-preference'});
   await at('#play').click();await at('#play').click();assert.equal(await txt('#play'),'Play');
   await key('2');await at('#budget').waitFor();assert.equal(await at('#budget').inputValue(),'150');
   await p.emulateMedia({reducedMotion:'reduce'});
 },
 async 7(){
   await go('pipeline');
   assert.equal(await at('[data-stage]').count(),L.stages.length);
   await at('[data-stage]').nth(2).click();
   assert.match(await txt('#checks'),/UTC/);
   assert.match(await txt('#example'),/Illustrative/);
   const names=new Set();
   for(let i=0;i<4;i++){
     for(const t of await at('[data-feature]').allTextContents())names.add(t);
     if(i<3)await at('#featureNext').click();
   }
   assert.equal(names.size,26);
   assert.ok(await at('#featureNext').isDisabled());
   assert.ok(!(await txt('#example')).includes('FD-'));
 },
 async 8(){
   await go('method');
   assert.equal(await at('#timeline li').count(),4);
   const timeline=await txt('#timeline');
   for(const v of [O.train,O.validation,O.events,O.fitted])assert.ok(timeline.includes(v.toLocaleString('en-US')));
   assert.equal(await at('.lesson').count(),3);
   assert.ok((await txt('.lessons')).includes(((1-O.frauds/O.events)*100).toFixed(2)+'%'));
   assert.equal(await at('[data-file]').count(),5);
   const download=p.waitForEvent('download');await at('[data-file="overview"]').click();
   assert.equal((await download).suggestedFilename(),'overview.json');
 },
 async 9(){
   assert.ok(fs.statSync('site/index.html').size<1500000);
   await go('overview');
   assert.equal(await at('.kpi .big').nth(1).innerText(),money(M.lgbm.curve[9].flagged_cents));
   for(const k of ['overview','models','patterns','pipeline','alerts']){
     const embedded=JSON.parse(await at('#json-'+k).textContent());
     assert.deepEqual(embedded.data,read(k));
   }
   await key('2');await at('#budget').waitFor();
   const balances=await p.evaluate(()=>{
     const a=document.querySelector('#budget'),values=[];
     for(let n=+a.min;n<=+a.max;n+=+a.step){
       a.value=n;a.dispatchEvent(new Event('input'));
       values.push([document.querySelector('#flagged').textContent,document.querySelector('#breakeven').textContent]);
     }
     return values
   });
   assert.deepEqual(balances,M.lgbm.curve.map(v=>[money(v.flagged_cents),(100*v.review_cost_cents/v.flagged_cents).toFixed(2)+'%']));
   await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
   await key('3');await at('[data-alert]').first().waitFor();
   assert.ok(await at('#search').evaluate(el=>getComputedStyle(el,'::placeholder').color===getComputedStyle(document.querySelector('main p')).color),'match readable dark text');
   await key('j');await key('Enter');await at('#reveal').waitFor();await key('Escape');
   await key('4');await at('#heat').waitFor();await at('[data-cell]').first().focus();await key('ArrowRight');await key('Enter');assert.ok(!(await at('#clearSlice').isDisabled()));
   await key('5');await at('#play').waitFor();await at('#play').press('Enter');
   await key('6');await at('#featureNext').press('Enter');
   await key('7');await at('summary').first().press('Enter');
   await key('?');await at('#shortcuts[open]').waitFor();await key('Escape');
   assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
 },
 // next
 };
 for(const [n,test] of Object.entries(tests))if(!step||n===step)await test();
 assert.deepEqual(errors,[]);await p.close()
}
module.exports=run;
if(require.main===module)(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME});
 try{await run(b,process.argv[2])}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
