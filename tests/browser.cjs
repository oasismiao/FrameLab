const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{for(const width of [390,1366]){
 const p=await b.newPage({viewport:{width,height:844}})
 p.setDefaultTimeout(4500)
 p.on('pageerror',e=>{console.error('PAGE',e);process.exitCode=1})
 await p.addInitScript(()=>{
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
 const c=document.createElement('canvas');c.width=640;c.height=480
 const g=c.getContext('2d')
 window.scene=0
 function draw(){g.fillStyle=scene===0?'#dad6c0':'#182431';g.fillRect(0,0,640,480)
 if(scene===0){g.fillStyle='#763018';g.fillRect(90,120,155,260)}
 if(scene===1){g.fillStyle='#f5bb6d';g.beginPath();g.arc(465,220,110,0,7);g.fill()}}
 draw();setInterval(draw,40);return c.captureStream(25)
 }}})})
 await p.goto(require('node:url').pathToFileURL(require('path').resolve(process.argv[2]||'dist/index.html')).href)
 const click=s=>p.click(s),wait=t=>p.waitForTimeout(t),get=s=>p.textContent(s)
 const status=()=>p.evaluate(()=>['liveLabel','advice','reason','plans'].map(i=>document.getElementById(i).textContent).concat(document.querySelector('.goal')?.getAttribute('transform'),document.body.scrollWidth))
 await click('[data-live]');await p.waitForSelector('path.goal');await wait(500)
 let first=await status();console.log(width,first)
 assert.equal(await p.locator('#holdAim').count(),0)
 await p.evaluate(()=>scene=1);await wait(350);assert.equal((await status())[4],first[4])
 await p.evaluate(()=>scene=0);await wait(750);assert.equal((await status())[4],first[4])
 await p.evaluate(()=>scene=1)
 await p.waitForFunction(old=>{const goal=document.querySelector('path.goal');return goal&&goal.getAttribute('transform')!==old},first[4])
 const changed=await status()
 await p.evaluate(()=>scene=2);await wait(1150);assert.equal((await status())[4],changed[4])
 await p.evaluate(()=>scene=1);await wait(450);await p.waitForSelector('path.goal');await click('#shutter');await wait(700)
 console.log(await get('#steps'),await get('#toneInfo'));assert.equal(await p.inputValue('#steps'),'1')
 await click('#undo');assert.equal(await p.inputValue('#steps'),'0')
 await click('#redo');await p.focus('#ev');await p.keyboard.press('ArrowRight');await wait(100);assert.equal(await p.inputValue('#steps'),'2')
 await p.keyboard.press('Control+z');assert.equal(await p.inputValue('#steps'),'1')
 await p.keyboard.press('Control+y');assert.equal(await p.inputValue('#steps'),'2')
 await p.selectOption('#steps','0');await click('#enhance');await wait(600)
 await click('#autosave');await p.waitForFunction(()=>document.querySelector('#draftState').textContent.includes('已保存'));await p.reload();await click('#restore');await p.waitForSelector('#steps');assert.equal(await p.inputValue('#steps'),'1');await wait(600);console.log('draft restored');await p.screenshot({path:require('node:os').tmpdir()+'/FrameLab-edit'+width+'.jpg'})
 await click('#export');const file=p.waitForEvent('download');await click('#save');console.log((await file).suggestedFilename())
 await click('[data-go="0"]');await click('[data-sample="4"][data-next="2"]');await wait(750)
 console.log(await status());await p.screenshot({path:require('node:os').tmpdir()+'/FrameLab-still'+width+'.jpg'})
 const prev=await get('#liveLabel');await click('#plans button:nth-child(2) canvas');await wait(500);assert.notEqual(await get('#liveLabel'),prev)
 await click('#relock');await wait(400);await click('#fitPlan');await wait(500)
 console.log(await status())
 assert.ok(+await p.inputValue('#z')>1)
 await click('#settings');await click('#contours');assert.equal(await p.locator('#marks .current').count(),0)
 await click('#contours');await click('#gridToggle');assert.equal(await p.locator('#marks .guides').count(),0)
 await p.selectOption('#ratioPick','0.75');await click('#dismiss');await wait(350)
 const size=await p.evaluate(()=>[document.querySelector('#still').width,document.querySelector('#still').height])
 assert.ok(Math.abs(size[0]/size[1]-.75)<.005)
 await click('#shutter');await wait(400);console.log('ratio',await get('#size'))
 const dims=(await get('#size')).split(' × ').map(Number);assert.ok(Math.abs(dims[0]/dims[1]-.75)<.005)
 await p.close()
}}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})


