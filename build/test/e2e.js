const {chromium}=require('playwright'), assert=require('node:assert/strict'), path=require('node:path'),fs=require('node:fs');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME||undefined});
try{
const url=require('node:url').pathToFileURL(path.resolve('site/index.html')).href;
await require('./workflow.js')(b);
await require('./shared.js')(b,url);
await require("./explore.js")(b,url);
const p=await b.newPage({reducedMotion:'reduce'});
const errors=[]; p.on('pageerror',e=>errors.push(e.message)); p.setDefaultTimeout(4000);
for(const width of [1440,390,768,1024,320]){
await p.setViewportSize({width,height:960});
await p.goto(url);if(await p.locator('#guide[open]').count())await p.getByRole('button',{name:'Skip tour'}).click();await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
for(const tab of ['overview','threshold','alerts','patterns','models','pipeline','method']){
 await p.evaluate(t=>location.hash=t,tab);
 await p.waitForSelector('main[data-view="'+tab+'"] h1');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,tab+' '+width);
 assert.deepEqual(await p.locator('.scroller').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth).map(el=>el.getAttribute('aria-label'))),[],tab+' tables at '+width);
 if([390,1440].includes(width)){
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+width+tab+'.png',fullPage:true});
  let v=await p.evaluate(async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]));
  if(v.length)errors.push([tab,width,v]);
 }
 assert.equal(await p.getByText(/view is unavailable/).count(),0);
 if(tab==='overview'){
   const meta=JSON.parse(fs.readFileSync('site/data/overview.json','utf8')).data;
   assert.equal(await p.locator('.kpi .big').first().innerText(),meta.rows.toLocaleString('en-US'));
   await p.getByRole('button',{name:'Cumulative'}).click();
   await p.locator('.plot').focus();await p.keyboard.press('ArrowRight');
   await p.locator('.tip').waitFor({state:'visible'});
 }
 if(tab==='threshold'){
  await p.locator('#budget').fill('50');
  assert.equal(await p.locator('#cap').innerText(),'50');
  const model=JSON.parse(fs.readFileSync('site/data/models.json','utf8')).data.lgbm.curve[4];
  const displayed=p.locator('#results tbody tr').first().locator('td').nth(1);
  assert.equal(await displayed.innerText(),'$'+Math.round(model.flagged_cents/100).toLocaleString('en-US'));
  await p.locator('#cost').fill('8');
  await p.locator('#recovery').fill('25');
  assert.match(await p.locator('#scenario').innerText(),/Estimated net savings/);
  if(await p.locator('#floor').count()){
   const sim=JSON.parse(fs.readFileSync('site/data/models.json','utf8')).data.lgbm.threshold;
   const zero=sim.cuts.indexOf(0);
   await p.locator('#floor').fill(String(zero));
   const q=sim.grid[4][zero];
   const usd=x=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(x/100);
   assert.equal(await p.locator('#flagged').innerText(),usd(q[2]));
   assert.ok((await p.locator('#scenario').innerText()).includes(usd(Math.round(q[2]*.25)-800*q[0])));
   await p.locator('#floor').fill(String(sim.cuts.length-1));
   assert.equal(await p.locator('#flagged').innerText(),'$0.00');
   await p.locator('#reset').click();
   assert.equal(await p.locator('#floorLabel').innerText(),'Off');
  }
 }
 if(tab==='alerts'){
  await p.locator('[data-alert]').first().click();
  if(JSON.parse(fs.readFileSync('site/data/pipeline.json','utf8')).data.context)await p.locator('dialog .context-box').waitFor();
  assert.equal(await p.locator('.outcome').count(),0);
  await p.locator('#reveal').click();
  await p.locator('dialog .outcome').waitFor();
  if(width===390){
    const violations=await p.evaluate(async()=> (await axe.run()).violations.map(v=>v.id));
    if(violations.length)errors.push(violations);
  }
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('[data-alert]').first().evaluate(e=>e===document.activeElement),true);
  await p.locator('#search').fill('no-such-id');
  await p.getByText(/No matching alerts/).waitFor();
 }
}
}
const broken=fs.readFileSync('site/index.html','utf8').replace(/(<script id="json-alerts"[^>]*>)[^<]*/, '$1{bad');
await p.goto('about:blank');await p.setContent(broken);await p.evaluate(()=>location.hash='alerts');
await p.getByText(/view is unavailable/).waitFor();
assert.match(await p.locator(".error").innerText(),/alerts.json/);
await p.evaluate(()=>location.hash='overview');await p.locator('.plot').waitFor();
console.log(JSON.stringify(errors).slice(0,2200));assert.equal(errors.length,0);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
