const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:1366,height:900}})
 const errors=[],requests=[]
 p.on('pageerror',e=>{errors.push(e);console.log('ERROR',e)})
 p.on('request',r=>{if(/^http/.test(r.url()))requests.push(r.url())})
 p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,250))})
 p.setDefaultTimeout(20000)
 await p.addInitScript(()=>{
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   const c=document.createElement('canvas');c.width=640;c.height=480
   const g=c.getContext('2d')
   window.frame=0
   function draw(){
     g.fillStyle='#e5cfbb';g.fillRect(0,0,640,480)
     g.fillStyle='#5c271d';g.fillRect(190+20*Math.sin(frame++/20),110,148,235)
   }
   draw();setInterval(draw,40);return c.captureStream(25)
  }}})
 })
 await p.goto(require('node:url').pathToFileURL(path.resolve('dist/index.html')).href)
 const click=s=>p.click(s),text=s=>p.textContent(s),wait=t=>p.waitForTimeout(t)
 const shot=async n=>p.screenshot({path:path.join(os.tmpdir(),'FrameLab3-'+n+'.jpg'),quality:78})
 await click('[data-go="6"]')
 await wait(600);console.log('lab',await text('#stat'),await text('#readings'),await text('#winner'))
 await shot('lab')
 await p.waitForSelector('#compare article')
 assert.equal(await p.locator('#process canvas').count(),12)
 const winner=await text('#winner')
 await p.selectOption('#engine','2')
 await p.waitForFunction(()=>document.querySelector('#formula').textContent.includes('对照实验')||document.querySelector('#formula').textContent.includes('不可用'))
 await p.evaluate(()=>scrollTo(0,0));await shot('lab');console.log('comparison',await text('#formula'),await text('#compare'))
 assert.ok((await text('#formula')).includes('对照实验'));assert.equal(await text('#winner'),winner)
 await p.selectOption('#engine','1')
 await p.waitForFunction(()=>document.querySelector('#formula').textContent.includes('混合增强'))
 const proof=p.waitForEvent('download');await click('#proof');await (await proof).saveAs(path.join(os.tmpdir(),'FrameLab3-proof.png'));await p.locator('.decision summary').click()
 await p.locator('#compare').scrollIntoViewIfNeeded();await shot('scores')
 await p.setViewportSize({width:390,height:844})
 await p.evaluate(()=>scrollTo(0,0));await wait(220);await shot('mobile')
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 const buffer=Buffer.from((await p.evaluate(()=>document.querySelector('#process canvas').toDataURL())).split(',')[1],'base64')
 await p.setInputFiles('#batch',['a.png','b.png'].map(name=>({name,mimeType:'image/png',buffer})))
 await p.waitForFunction(()=>document.querySelector('#inputName').textContent.includes('a.png'))
 await click('#run')
 await p.waitForFunction(()=>document.querySelector('#batchMsg').textContent.includes('已处理'))
 console.log('batch',await text('#batchMsg'))
 for(const fmt of ['json','csv']){
   const file=p.waitForEvent('download');await click('#'+fmt)
   const contents=fs.readFileSync(await (await file).path(),'utf8')
   if(fmt==='json'){const data=JSON.parse(contents);assert.equal(data.results.length,2);assert.ok(data.results.every(r=>r.rows.length===3&&r.rows[0].ai>0))}
   else assert.equal(contents.split('\n').length,7)
 }
 await p.selectOption('#engine','0');await click('#cam')
 await p.waitForFunction(()=>document.querySelector('#inputName').textContent.includes('本机'))
 await wait(500);console.log('stream',await text('#stat'))
 await click('#freeze');await p.waitForFunction(()=>document.querySelector('#stat').textContent.includes('冻结'))
 await click('#cam')
 await click('[data-go="0"]')
 await click('[data-sample="4"][data-next="2"]')
 await p.waitForSelector('path.goal')
 await p.selectOption('#liveEngine','1')
 await p.waitForFunction(()=>document.querySelector('#modelState').textContent.includes('混合首选'))
 console.log('live',await text('#modelState'))
 await click('#start')
 await p.waitForFunction(()=>document.querySelector('#modelState').textContent.includes('混合首选')&&!!document.querySelector('video').srcObject)
 console.log('camera AI',await text('#modelState'))
 assert.equal(errors.length,0);assert.equal(requests.length,0);console.log('PASS offline')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

