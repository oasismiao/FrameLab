const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(8000)
 await p.addInitScript(()=>{
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
     const c=document.createElement('canvas');c.width=480;c.height=640
     const g=c.getContext('2d');window.cy=.5
     function draw(){g.fillStyle='#dad6c0';g.fillRect(0,0,480,640)
       g.fillStyle='#763018';g.fillRect(160,640*window.cy-184,160,368)}
     draw();setInterval(draw,40);return c.captureStream(25)
   }}})
 })
 await p.goto(require('node:url').pathToFileURL(path.resolve(process.argv[2]||'web/index.html')).href)
 await p.click('[data-live]');await p.waitForSelector('path.goal')
 await p.click('#settings');await p.selectOption('#style','1');await p.click('#dismiss')
 for(const [width,height] of [[390,844],[1280,875],[844,390]]){
   await p.setViewportSize({width,height})
   await p.waitForSelector('#cue.good')
   await p.waitForTimeout(350)
   const location=()=>p.evaluate(()=>{
     const box=q=>document.querySelector(q).getBoundingClientRect()
     const c=box('#cue'),s=box('.stage')
     return {x:c.x+c.width/2,y:c.y+c.height/2,offset:s.bottom-c.bottom,center:s.x+s.width/2,shutter:box('#shutter').y,text:document.querySelector('#advice').textContent}
   })
   const initial=await location()
   assert.equal(initial.text,'推荐拍摄')
   assert.ok(initial.offset>0&&initial.offset<=21&&Math.abs(initial.center-initial.x)<1)
   for(const cy of [.59,.48,.68,.5]){
     await p.evaluate(v=>window.cy=v,cy)
     await p.waitForTimeout(800)
     const pos=await location()
     assert.ok(Math.abs(initial.y-pos.y)<1&&Math.abs(initial.x-pos.x)<1&&Math.abs(initial.shutter-pos.shutter)<1,JSON.stringify([initial,pos]))
     if(cy!==.68)assert.equal(pos.text,'推荐拍摄')
     else assert.notEqual(pos.text,'推荐拍摄')
   }
   console.log('PASS',width,height,initial)
 }
 }finally{await b.close()}
})().catch(e=>{console.log(e.stack.slice(0,480));process.exitCode=1})
