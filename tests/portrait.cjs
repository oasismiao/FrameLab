const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,140))})
 p.setDefaultTimeout(18000)
 await p.addInitScript(()=>Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
  const a=new Image();a.src=getComputedStyle(document.querySelector('#studio')).getPropertyValue('--plates').split('"')[1];await a.decode()
  const c=document.createElement('canvas');c.width=c.height=490
  const draw=()=>c.getContext('2d').drawImage(a,2,2,a.width/2-4,a.width/2-4,0,0,490,490)
  draw();setInterval(draw,70);return c.captureStream(15)
 }}}))
 await p.goto(require('node:url').pathToFileURL(path.resolve(process.argv[2]||'dist/index.html')).href)
 const snap=async label=>{
   console.log(label,await p.locator('#evidence').textContent(),await p.locator('#liveLabel').textContent(),await p.locator('#plans span').allTextContents())
   await p.screenshot({path:path.join(os.tmpdir(),'FrameLab46-'+label+'.jpg'),quality:91})
 }
 await p.click('[data-live]')
 await p.waitForFunction(()=>document.querySelector('#evidence').innerText.includes('朝左'))
 await snap('face')
 assert.doesNotMatch(await p.textContent('#plans'),/引导线/)
 await p.click('[data-scene="1"]')
 await p.waitForFunction(()=>document.querySelector('#evidence').innerText.includes('朝左'))
 await p.click('#liveEngine')
 await p.waitForFunction(()=>document.querySelector('#evidence').innerText.includes('幅')&&document.querySelector('#evidence').innerText.includes('朝左'),null,{timeout:40000})
 await p.waitForTimeout(400)
 await snap('model')
 assert.doesNotMatch(await p.textContent('#plans'),/引导线/)
 assert.match(await p.textContent('#plans'),/\d[.]\d/)
 await p.click('#liveEngine')
 await p.click('[data-scene="0"]')
 for(const [n,word] of [[4,'引导线'],[7,'三角形'],[9,'行人'],[10,'重复'],[8,''],[6,''],[11,'']]){
   await p.click('#album');await p.click('#library')
   const old=await p.$('#screen')
   await p.setInputFiles('#file','public/studies/'+n+'.jpg')
   if(old)await old.waitForElementState('hidden')
   await p.waitForSelector('#still')
   await p.waitForFunction(()=>document.querySelector('#plans button'))
   await p.waitForTimeout(250)
   await snap('image'+n)
   if(n!==4)assert.doesNotMatch(await p.textContent('#plans'),/引导线/)
   assert.ok((await p.textContent('#plans')+await p.textContent('#evidence')).includes(word))
 }
 assert.deepEqual(errors,[])
 console.log('PASS 人像、美学增强及场景切换')
 } finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,380));process.exitCode=1})
