import test from 'node:test'
import assert from 'node:assert/strict'
import {Director} from '../src/director.js'
import {analyze} from '../src/vision.js'
const w=240,h=180
function scene(dx=0,dy=0,subject=95,gain=0,scale=1,angle=0){
 const data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4
   const u=(x-dx-w/2)/scale,v=(y-dy-h/2)/scale
   const X=Math.round(u*Math.cos(angle)+v*Math.sin(angle)+w/2),Y=Math.round(v*Math.cos(angle)-u*Math.sin(angle)+h/2)
   const block=Math.sin(Math.floor(X/13)*36+Math.floor(Y/11)*49)
   const level=110+block*45+32*Math.sin(X*.27)*Math.cos(Y*.32)+gain
   const fg=x>=subject&&x<subject+40&&y>62&&y<118
   data[i]=fg?235:level;data[i+1]=fg?12:level;data[i+2]=fg?19:level;data[i+3]=255
 }
 const a=analyze(data,w,h,{personHint:null})
 a.valid=true;a.mask.fill(0);a.subject={x:(subject+20)/w,y:.5,left:subject/w,right:(subject+40)/w,top:.34,bottom:.66}
 return [a,data]
}
const goal={x:.4,y:.32,matrix:'scale(1)',source:{path:'M5 5'},area:.15}
function observe(d,t,...args){const [a,pixels]=scene(...args);return d.step(a,t,pixels)}
test('背景平移时目标跟随背景，主体独立移动不改变原始轮廓',()=>{
 const d=new Director();observe(d,0)
 for(const [i,x] of [4,7,11,15,20,16,11,4,0].entries()){
   assert.equal(observe(d,100+i*100,x,4,125,10),'track')
   const t=d.projected(goal,w,h)
   assert.ok(Math.abs((t.x-goal.x)*w-x)<1.5,JSON.stringify(d.pose))
   assert.ok(Math.abs((t.y-goal.y)*h-4)<1.5)
   assert.equal(t.source,goal.source)
 }
})
test('背景轻微旋转和缩放，锚点面积和中心一起变化',()=>{
 const d=new Director();observe(d,0);observe(d,100,0,0,95,4,1.06,.035)
 const t=d.projected(goal,w,h)
 assert.ok(Math.abs(t.area/goal.area-1.06**2)<.04,JSON.stringify(d.pose))
 assert.ok(Math.abs(d.pose.b-.035)<.012)
})
test('短时遮挡后回到原位置，曝光变化不重选',()=>{
 const d=new Director();observe(d,0)
 for(let t=120;t<=1440;t+=120)assert.equal(observe(d,t,0,0,30,50),'track')
 const [a,p]=scene()
 for(let t=1500;t<2100;t+=100)assert.notEqual(d.step({...a,valid:false},t,p.fill(0)),'cut')
 assert.equal(observe(d,2300),'track')
 assert.deepEqual(d.pose,{a:1,b:0,x:0,y:0})
})
test('连续横扫到原景绝大部分移出后重选一次',()=>{
 const d=new Director();observe(d,0)
 for(let i=1;i<=25;i++)assert.notEqual(observe(d,i*100,i*8,0),'cut')
 let cuts=0
 for(let i=26;i<41;i++)if(observe(d,i*100,200,0)==='cut')cuts++
 assert.equal(cuts,1)
})
