const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os')
const credits=require('../src/credits.json')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({viewport:{width:1280,height:900}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,170))})
 p.setDefaultTimeout(8000)
 await p.goto(require('node:url').pathToFileURL(path.resolve(process.argv[2]||'web/index.html')).href)
 const study=()=>p.click('nav [data-go="3"]')
 await study()
 for(const width of [1280,390,360,768]){
   await p.setViewportSize({width,height:850})
   await p.locator('.gallery img').evaluateAll(ims=>Promise.all(ims.map(im=>im.decode())))
   const sizes=await p.evaluate(()=>({
    count:getComputedStyle(document.querySelector('.gallery')).gridTemplateColumns.split(' ').length,
    overflow:document.documentElement.scrollWidth-innerWidth,
    items:[...document.querySelectorAll('.studyPicture')].map(el=>{
     const r=el.getBoundingClientRect(),i=el.querySelector('img'),a=i.getBoundingClientRect(),g=el.querySelector('svg').getBoundingClientRect()
     return [r.width,r.height,i.naturalWidth,i.naturalHeight,a.x-g.x,a.y-g.y,a.width-g.width,a.height-g.height]
    })
   }))
   if(width===1280||width===390)await p.screenshot({fullPage:true,path:path.join(os.tmpdir(),'FrameLab43-'+width+'.jpg'),quality:87})
   console.log(width,sizes.count,sizes.overflow,sizes.items[0])
   assert.equal(sizes.count,width===1280?3:2)
   assert.ok(sizes.overflow<=1)
   assert.equal(sizes.items.length,12)
   sizes.items.forEach(([w,h,iw,ih,...diff],i)=>{assert(Math.abs(w-h)<1);assert.equal(iw,credits[i].width);assert.equal(ih,credits[i].height);assert(diff.every(x=>Math.abs(x)<1))})
 }
 await p.setViewportSize({width:390,height:844})
 for(let i=0;i<12;i++){
   const card=p.locator('[data-guides="'+i+'"]')
   await card.click()
   assert.equal(await card.locator('svg').isVisible(),false)
   await card.click();assert.equal(await card.locator('svg').isVisible(),true)
   await p.click('[data-practice="'+i+'"]')
   await p.waitForSelector('#still')
   assert.equal(await p.inputValue('#style'),String(i))
   const ratio=await p.locator('#still').evaluate(c=>c.width/c.height)
   assert.ok(Math.abs(ratio-credits[i].width/credits[i].height)<.002)
   await study()
 }
 assert.deepEqual(errors,[])
 console.log('PASS 12 gallery entries, guides, full-aspect practice')
 } finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1})
