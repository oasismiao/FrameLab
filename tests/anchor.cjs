const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('fs')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(7500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(url=>{
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
 const img=new Image();img.src=url;await img.decode()
 const c=document.createElement('canvas');c.width=288;c.height=216
 window.shift=0
 function draw(){c.getContext('2d').drawImage(img,-16+window.shift,-12,320,240)}
 draw();setInterval(draw,50);return c.captureStream(20)
 }}})
 },'data:image/jpeg;base64,'+fs.readFileSync('public/studies/0.jpg').toString('base64'))
 await p.goto(require('node:url').pathToFileURL(path.resolve('dist/index.html')).href)
 await p.click('[data-live]')
 await p.waitForSelector('path.goal')
 const read=()=>p.locator('path.goal').evaluate(g=>({shape:g.getAttribute('d'),x:g.transform.baseVal.getItem(0).matrix.e}))
 const first=await read()
 assert.equal(await p.locator('#holdAim').count(),0)
 for(const x of [4,9,13,8,0]){
   await p.evaluate(x=>window.shift=x,x)
   await p.waitForFunction(v=>{const g=document.querySelector('path.goal');return g&&Math.abs(g.transform.baseVal.getItem(0).matrix.e-v)<1.6},x)
   const now=await read()
   console.log(x,now.x)
   assert.equal(now.shape,first.shape)
 }
 assert.deepEqual(errors,[])
 console.log('PASS background projection')
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1})
