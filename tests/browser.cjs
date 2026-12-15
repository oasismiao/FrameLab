const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 for(const width of [390,1390]){
 const p=await b.newPage({viewport:{width,height:844}})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>{console.error('PAGE',e);process.exitCode=1})
 await p.addInitScript(()=>{
   let mode=0
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
     if(!mode++)throw new DOMException('denied','NotAllowedError')
     const c=document.createElement('canvas');c.width=960;c.height=540
     const g=c.getContext('2d')
     let t=0
     function frame(){
      g.fillStyle='#f7e8dc';g.fillRect(0,0,960,540);g.fillStyle='#642c27'
      g.beginPath();g.arc(360+100*Math.sin(t++/18),270,100,0,Math.PI*2);g.fill()
     }
     frame();setInterval(frame,40)
     const s=c.captureStream(25);window.track=s.getVideoTracks()[0];return s
   }}})
 })
 const file=pathToFileURL(path.resolve(process.argv[2]||'dist/index.html')).href
 await p.goto(file)
 await p.click('[data-live]');await p.waitForFunction(()=>document.getElementById('cameraNote').textContent.includes('未取得'))
 console.log(width,'denial ok')
 await p.click('#start');await p.waitForSelector('path.current')
 console.log(await p.evaluate(async()=>{
 const box=document.querySelector('#marks'),goal=box.querySelector('.goal').getAttribute('transform')
 let count=0,changes=new Set()
 const observer=new MutationObserver(()=>{count++;changes.add(box.querySelector('.current')?.getAttribute('d'))})
 observer.observe(box,{childList:true})
 let start=performance.now()
 await new Promise(r=>setTimeout(r,1800))
 observer.disconnect()
 return {w:document.querySelector('video').videoWidth,count,changes:changes.size,fps:count*1000/(performance.now()-start),locked:goal===box.querySelector('.goal').getAttribute('transform')}
 }))
 await p.click('#shutter');await p.waitForFunction(()=>document.querySelector('#result')?.width===960)
 const shot=p.waitForEvent('download')
 await p.click('#directSave')
 const download=await shot
 if(!download.suggestedFilename().endsWith('.jpg'))throw Error('unexpected image type')
 console.log('photo download',download.suggestedFilename())
 console.log('stream stopped',await p.evaluate(()=>window.track.readyState))
 await p.click('[data-tab="5"]');await p.selectOption('#ratio','7');await p.locator('#customRatio').fill('1.5')
 await p.click('#turn');await p.click('#quad')
 let box=await p.locator('#paper').boundingBox()
 await p.mouse.move(box.x+2,box.y+2);await p.mouse.down();await p.mouse.move(box.x+40,box.y+20);await p.mouse.up()
 await p.click('#quad');await p.waitForTimeout(400)
 console.log('perspective',await p.locator('#size').innerText())
 await p.click('[data-go="0"]')
 await p.click('[data-sample="1"]')
 await p.click('[data-go="5"]');await p.waitForSelector('#step8')
 console.log('portrait',await p.locator('#metrics').innerText())
 await p.click('[data-go="2"]')
 const selection=p.waitForEvent('filechooser')
 await p.click('#system');await (await selection).setFiles('public/plates.jpg')
 await p.waitForSelector('#directSave')
 console.log('system file',await p.locator('#fileName').textContent())
 await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
