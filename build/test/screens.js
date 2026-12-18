const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(require('node:path').resolve('site/index.html')).href;
const routes=['overview','threshold','alerts','patterns','models','pipeline','method'];
const step=Number(process.argv[2]||9),dir='docs/screens/'+(step===9?'final':'step-'+step);
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME});
 try{
 const errors=[];
 await Promise.all(['light','dark'].map(async colorScheme=>{
 const p=await b.newPage({colorScheme,reducedMotion:'reduce'});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
 await p.addInitScript({path:require.resolve('axe-core/axe.min.js')});
 for(const width of (step===9?[320,390,768,1024,1440]:[390,1440])){
   await p.setViewportSize({width,height:960});
   for(const route of (step===9?routes:[routes[step-2]])){
     await p.goto(url+'#'+route);
     await p.waitForSelector('main[data-view="'+route+'"] h1',{timeout:4500});
     await p.evaluate(()=>document.fonts.ready);
     const name=route+'-'+width+'-'+colorScheme;
     if(step===4){await p.locator('#analyst').click();await p.locator('[data-alert]').first().click()}
     const check=await p.evaluate(async()=>{
       const issues=(await axe.run()).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
       if(document.documentElement.scrollWidth>innerWidth)issues.push('Page overflow');
       for(const n of document.querySelectorAll('main button,main .scroller,main .big,main h2,main label,main .card,dialog[open] button')){
         if(n.clientWidth&&n.scrollWidth>n.clientWidth+2)issues.push(['overflow',n.className,n.textContent.slice(0,30)]);
       }
       if(document.getAnimations().length||/NaN|undefined|Infinity|view is unavailable/.test(document.querySelector('main').innerText))issues.push('Rendering');
       return issues
     });
     if(check.length)errors.push([name,check]);
     await p.screenshot({path:dir+'/'+name+'.png',fullPage:step!==4});
     if(step===4)await p.keyboard.press('Escape');
   }
 }
 await p.close()
 }));
 console.log(JSON.stringify(errors).slice(0,2400));assert.equal(errors.length,0)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
