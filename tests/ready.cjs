const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(9000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   const c=document.createElement('canvas');c.width=640;c.height=480
   const g=c.getContext('2d');window.cx=.30
   function draw(){g.fillStyle='#dad6c0';g.fillRect(0,0,640,480)
    g.fillStyle='#763018';g.fillRect(640*window.cx-107,100,214,280)}
   draw();setInterval(draw,40);return c.captureStream(25)
   }}})
  })
  await p.goto(require('node:url').pathToFileURL(path.resolve(process.argv[2]||'web/index.html')).href)
  await p.click('[data-live]');await p.waitForSelector('path.goal')
  await p.click('#settings');await p.selectOption('#style','1');await p.click('#dismiss')
  await p.waitForSelector('path.goal')
  const move=x=>p.evaluate(x=>window.cx=x,x)
  await p.waitForTimeout(500)
  assert.equal(await p.isVisible('#shutter.ready'),false)
  await move(.575)
  await p.waitForSelector('#shutter.ready')
  for(const x of [.612,.385,.51]){
    await move(x);await p.waitForTimeout(550)
    assert.equal(await p.textContent('#advice'),'推荐拍摄')
    assert.equal(await p.textContent('#phase'),'推荐拍摄')
    assert.equal(await p.isVisible('#cue.good'),true)
    assert.equal(await p.isVisible('#motionIcon'),false)
    assert.equal(await p.isVisible('#shutter.ready'),true)
  }
  await move(.72);await p.waitForSelector('#shutter:not(.ready)')
  await p.waitForFunction(()=>document.querySelector('#advice').textContent.includes('移'))
  await move(.43);await p.waitForSelector('#shutter.ready')
  assert.equal(await p.textContent('#advice'),'推荐拍摄')
  assert.deepEqual(errors,[]);console.log('PASS 推荐拍摄 / 晃动容差 / 离开与返回')
 }finally{await b.close()}
})().catch(e=>{console.log(e.message.slice(0,350));process.exitCode=1})
