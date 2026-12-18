const assert=require('node:assert/strict');
module.exports=async function shared(browser,url){
 const p=await browser.newPage({colorScheme:'dark',reducedMotion:'reduce',viewport:{width:1440,height:960}});
 p.setDefaultTimeout(3500);
 const fail=[];p.on('pageerror',e=>fail.push(e.message));
 await p.addInitScript(()=>{try{localStorage.setItem('fd-tour-v1','done')}catch{}});
 await p.addInitScript({path:require.resolve('axe-core/axe.min.js')});
 await p.goto(url+'#overview');
 assert.equal(await p.locator('html').getAttribute('data-theme'),'dark','system colour scheme');
 async function audit(where){
   const problems=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
   if(problems.length)fail.push([where,problems]);
 }
 await p.keyboard.press('?');
 await p.locator('#shortcuts[open]').waitFor();
 await audit('shortcuts');
 await p.keyboard.press('Escape');
 const ids=['overview','threshold','alerts','patterns','models','pipeline','method'];
 for(const [i,k] of ids.entries()){
   await p.keyboard.press(String(i+1));
   await p.locator('main[data-view="'+k+'"] h1').waitFor();
   await audit('dark '+k);
   if(process.env.SHOTS&&i===0)await p.screenshot({path:process.env.SHOTS+'/1440dark.png',fullPage:true});
   assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
   if(k==='alerts'){
      await p.locator('[data-alert]').first().click();await audit('dark dialog');await p.keyboard.press('Escape');
   }
 }
 await p.locator('[data-scheme="light"]').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='light'&&localStorage.getItem('theme')==='light');
 await p.reload();await p.locator('main h1').waitFor();
 assert.equal(await p.locator('html').getAttribute('data-theme'),'light');
 await p.locator('[data-scheme="system"]').click();
 assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
 await p.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 await p.keyboard.press('2');
 await p.locator('#budget').fill('200');
 if(await p.locator('#floor').count())await p.locator('#floor').fill('4');
 await p.locator('#recovery').fill('15');await p.locator('#cost').fill('7.25');
 assert.match(p.url(),/capacity=200/);
 const scenario=await p.locator('#scenario').innerText();
 await p.reload();await p.locator('#scenario').waitFor();
 assert.equal(await p.locator('#scenario').innerText(),scenario);
 await p.keyboard.press('3');await p.locator('#search').fill('shop');
 await p.locator('#search').press('4');assert.match(p.url(),/#alerts/);
 await p.locator('#search').fill('shop');await p.locator('#order').selectOption({index:1});
 await p.reload();assert.equal(await p.locator('#search').inputValue(),'shop');
 assert.equal(await p.locator('#order').inputValue(),'Largest amount');
 await p.keyboard.press('4');await p.getByRole('button',{name:'Hour',exact:true}).click();
 await p.reload();await p.locator('#bins').waitFor();
 assert.equal(await p.locator('.seg [aria-pressed=true]').innerText(),'Hour');
 await p.keyboard.press('5');await p.locator('#methodFocus').selectOption('rules');await p.reload();
 assert.equal(await p.locator('#methodFocus').inputValue(),'rules');
 assert.equal(await p.locator('tr.highlight').count(),3);
 await p.setViewportSize({width:390,height:880});await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
 await p.keyboard.press('1');await p.locator('.plot').waitFor();await audit('dark phone');
 if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/390dark.png',fullPage:true});
 await p.locator('#menu').click();await audit('dark menu');
 assert.ok(await p.locator('nav a[aria-current]').evaluate(el=>el===document.activeElement),'opening menu moves focus to active view');
 await p.keyboard.press('Escape');
 assert.ok(await p.locator('#menu').evaluate(el=>el===document.activeElement));
 await p.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'});
 await p.evaluate(()=>{
   if(!document.startViewTransition)return;
   const native=document.startViewTransition.bind(document);
   document.startViewTransition=fn=>{const active=native(fn);window.transition=active.finished;return active}
 });
 await p.keyboard.press('6');
 await p.waitForFunction(()=>!document.startViewTransition||!!window.transition);
 await p.evaluate(()=>window.transition);
 await p.locator('main[data-view="pipeline"] h1').waitFor();
 await p.evaluate(()=>{document.startViewTransition=undefined});
 await p.keyboard.press('3');await p.locator('#search').waitFor();
 await p.keyboard.press('6');await p.locator('main[data-view="pipeline"] h1').waitFor();
 await p.waitForFunction(()=>document.querySelector('.kpi .big')?.dataset.counting==='yes');
 await p.waitForFunction(()=>document.querySelector('.kpi .big')?.dataset.counting==='no');
 await p.keyboard.press('1');await p.locator('.plot').waitFor();
 await p.waitForFunction(()=>document.getAnimations().some(a=>a.animationName==='bar-in'));
 await p.waitForFunction(()=>document.querySelector('.draw#revealLines, #revealLines .draw'));
 await p.waitForFunction(()=>document.querySelector('.kpi .big')?.dataset.counting==='no');
 await p.getByRole('button',{name:'Cumulative'}).click();
 assert.equal(await p.locator('#revealLines .draw').count(),0);
 await p.close();
 assert.deepEqual(fail,[]);
};
