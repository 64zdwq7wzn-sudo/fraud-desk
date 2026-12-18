const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => JSON.parse(fs.readFileSync('site/data/'+name+'.json')).data;
const o=read('overview'), m=read('models'), a=read('alerts');
const usd = cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const total=(model,l,h)=>m[model].daily.slice(l,h+1).reduce((sum,v)=>sum+v,0);
async function verify(browser,url){
  const p=await browser.newPage({reducedMotion:'reduce'});
  const problems=[];
  p.on('pageerror',err=>problems.push(err.message));
  p.on('request',req=>{if(/^https?:/.test(req.url()))problems.push(req.url())});
  p.setDefaultTimeout(4000);
  async function audit(state){
    const errors=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
    assert.deepEqual(errors,[],state+': '+JSON.stringify(errors));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),state);
  }
  await p.goto(url);
  assert.equal(await p.locator('#guide[open]').count(),1,'first visit starts a tour');
  await p.getByRole('button',{name:'Skip tour'}).click();
  await p.reload();
  assert.equal(await p.locator('#guide[open]').count(),0,'skip remembered');
  await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const width of [1440,390,320,768,1024]){
    await p.setViewportSize({width,height:900});
    await p.locator('#tourStart').click();
    for(const [i,key] of ['overview','threshold','alerts','method'].entries()){
      await p.locator('main[data-view="'+key+'"]').waitFor();
      const target=p.locator('#guide');
      assert.equal(await target.getAttribute('data-step'),String(i));
      if(width===390||width===1440)await audit(key+' tour');
      if(process.env.SHOTS && [390,1440].includes(width)&&i===0)await p.screenshot({path:process.env.SHOTS+'/'+width+'tour.png'});
      await p.locator('#guideNext').press('Enter');
    }
    await p.locator('main[data-view="overview"]').waitFor();
    const plot=p.locator('.plot');
    await plot.focus();
    await p.keyboard.press('Home');
    await p.keyboard.press('ArrowRight');
    assert.equal(await plot.getAttribute('data-day'),o.dates[1]);
    assert.equal(await p.locator('.tip:visible').count(),1);
    for(const k in m)assert.ok((await p.locator('.tip').innerText()).includes(usd(m[k].daily[1])));
    await p.keyboard.press('Enter');
    await p.locator('#queueDay').waitFor();
    assert.equal(await p.locator('#queueDay').getAttribute('data-date'),o.dates[1]);
    if(m.lgbm.by_day){
      const totals=m.lgbm.by_day[o.validation_metrics.lgbm.k][1];
      assert.ok((await p.locator('#dayFilter').innerText()).includes(usd(totals[3])));
    }
    const rows=a.filter(v=>v.ts.startsWith(o.dates[1]));
    assert.equal(await p.locator('[data-alert]').count(),Math.min(rows.length,10));
    await p.goBack();
    await p.locator('.plot').waitFor();
    const button=p.locator('[data-method="rules"]');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'false');
    assert.equal(await p.locator('[data-series="rules"]').evaluate(el=>getComputedStyle(el).opacity),'0');
    await button.click();
    if(o.days_without_fraud?.length){
      assert.equal(await p.locator('.gap-band').count(),1);
      await plot.focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
      await p.locator('#queueDay').waitFor();
      assert.ok((await p.locator('#list').innerText()).includes('No sampled alerts'));
      await p.locator('#clearDay').click();await p.locator('[data-alert]').first().waitFor();
      await p.goBack();await plot.waitFor();
    }
    const lower=p.locator('#fromDay'),upper=p.locator('#untilDay');
    await lower.press('ArrowRight');await upper.press('ArrowLeft');
    assert.equal(await lower.getAttribute('aria-valuenow'),'1');
    assert.equal(await upper.getAttribute('aria-valuenow'),String(o.dates.length-2));
    for(const k in m)assert.equal(await p.locator('#values [data-value="'+k+'"]').innerText(),usd(total(k,1,o.dates.length-2)));
    assert.equal(await p.locator('.kpi .big').nth(1).innerText(),usd(total(o.chosen,1,o.dates.length-2)));
    const slider=p.locator('.brush');await slider.scrollIntoViewIfNeeded();
    const box=await slider.boundingBox();
    await p.mouse.move(box.x+.3*box.width,box.y+box.height/2);await p.mouse.down();
    await p.mouse.move(box.x+.68*box.width,box.y+box.height/2,{steps:7});await p.mouse.up();
    const l=+await lower.getAttribute('aria-valuenow'),h=+await upper.getAttribute('aria-valuenow');
    assert.ok(l>1 && h<o.dates.length-2 && l<h);
    assert.equal(await p.locator('.kpi .big').nth(1).innerText(),usd(total(o.chosen,l,h)));
    const policy=o.validation_metrics[o.chosen].k;
    const selectedRows=m[o.chosen].by_day[policy].slice(l,h+1);
    const sum=i=>selectedRows.reduce((a,v)=>a+v[i],0);
    assert.deepEqual(await p.locator('.kpi .big').allInnerTexts(),[sum(0).toLocaleString('en-US'),usd(sum(3)),sum(1).toLocaleString('en-US'),sum(2).toLocaleString('en-US')]);
    await audit('brushed overview '+width);
    if(process.env.SHOTS && [390,1440].includes(width))await p.screenshot({path:process.env.SHOTS+'/'+width+'range.png',fullPage:true});
    if(width===390){
      const selection=await p.locator('.kpi .big').allInnerTexts();
      await button.click();await p.reload();
      assert.deepEqual(await p.locator('.kpi .big').allInnerTexts(),selection);
      assert.equal(await button.getAttribute('aria-pressed'),'false');
      await button.click();
      await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    }
    await p.locator('#rangeReset').click();
    assert.equal(await p.locator('.kpi .big').first().innerText(),o.rows.toLocaleString('en-US'));
    await plot.scrollIntoViewIfNeeded();const area=await plot.boundingBox();
    await p.mouse.move(area.x+area.width*.5,area.y+area.height*.6);
    const selected=await plot.getAttribute('data-day');
    await p.mouse.click(area.x+area.width*.5,area.y+area.height*.6);
    await p.locator('#queueDay').waitFor();
    assert.equal(await p.locator('#queueDay').getAttribute('data-date'),selected);
    await p.goBack();await plot.waitFor();
  }
  await p.reload();
  assert.equal(await p.locator('#guide[open]').count(),0);
  await p.locator('#tourStart').click();await p.keyboard.press('Escape');
  await p.locator('#guide').waitFor({state:'hidden'});
  if(o.days_without_fraud?.length){
    await p.locator('#fromDay').press('End');
    assert.equal(await p.locator('#values [data-value]').first().innerText(),usd(0));
    assert.ok(!/NaN|Infinity/.test(await p.locator('main').innerHTML()));
    await p.locator('#rangeReset').click();
  }
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('#fromDay').press('ArrowRight');
  const motion=await p.evaluate(()=>document.getAnimations().map(a=>[a.effect.getTiming().duration,a.effect.getKeyframes().map(f=>Object.keys(f))]));
  assert.ok(motion.length,'range change has visible motion');
  for(const [ms,keys] of motion){
    assert.ok(ms>=150&&ms<=350);
    assert.ok(keys.flat().every(k=>['offset','computedOffset','easing','composite','opacity','transform'].includes(k)));
  }
  await p.close();
  assert.deepEqual(problems,[]);
}
module.exports=verify;
