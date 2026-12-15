import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,recommend,target} from '../src/vision.js'
import {autoTone} from '../src/edit.js'
import {Director,instruction,difference} from '../src/director.js'
const w=144,h=108
function frame(x=18,bg=212,fg=45,width=34,height=53,other=false){
 const data=new Uint8ClampedArray(w*h*4).fill(bg)
 for(let y=0;y<h;y++)for(let i=0;i<w;i++){
   if(y>=25&&y<25+height&&(i>=x&&i<x+width||other&&i>=93&&i<121))data.fill(fg,(y*w+i)*4,(y*w+i)*4+3)
   data[(y*w+i)*4+3]=255
 }
 return data
}
const shot=(...args)=>analyze(frame(...args),w,h)
test('移动靠近目标时不追逐，硬切后等待画面稳定',()=>{
 const d=new Director(),a=shot(),b=shot(19),c=shot(88,27,225)
 assert.equal(d.step(a,0),'new')
 assert.equal(d.step(b,100),'track')
 for(const t of [200,320,600,900])assert.equal(d.step(c,t),'track')
 assert.equal(d.step(c,1120),'cut')
 assert.equal(d.step(c,1230),'new')
 assert.notEqual(target(a,recommend(a)[0]).x,target(c,recommend(c)[0]).x)
})
test('同一背景下移走主体或改变形态不重算',()=>{
 const d=new Director(),a=shot(),b=shot(97),c=shot(82,212,45,54,20)
 d.step(a,0);assert.equal(d.step(b,80),'track');d.step(b,450)
 assert.equal(d.step(c,580),'track')
 assert.equal(d.step(c,1100),'track')
 assert.equal(d.step(a,1150),'track')
})
test('不因主体丢失清除背景锚点',()=>{
 const d=new Director(),a=shot(),blank=shot(180)
 d.step(a,0);assert.equal(d.step(blank,50),'missing')
 assert.equal(d.step(a,170),'track')
 d.step(blank,250);assert.equal(d.step(blank,1760),'missing')
 assert.equal(d.step(a,1900),'track')
})
test('相似场景中改变视觉结构会改变首选',()=>{
 const a=shot(55),b=shot(8)
 assert.equal(recommend(a,1)[0],1)
 assert.notEqual(recommend(b,4)[0],1)
 const c={...b,scene:{...b.scene,vp:{x:.38,y:.38},diagonal:2}}
 assert.ok(!recommend(c,2).includes(4))
 c.scene.vp.quality=48
 assert.equal(recommend(c,2)[0],4)
 assert.ok(!recommend(c,1).includes(4))
 c.scene.person={kind:'face',eye:.36};c.scene.portrait=true
 assert.ok(!recommend(c,0).includes(4))
 assert.ok(difference(a.scene,b.scene)>0)
})
test('左右旋转提示与画面内主体运动相反，过曝不显示就绪',()=>{
 const a=shot(),p=a.subject
 assert.match(instruction(a,{...p,x:p.x+.2},0),/向左/)
 assert.match(instruction(a,{...p,x:p.x-.2},0),/向右/)
 assert.match(instruction({...a,scene:{...a.scene,bright:.4,mean:221}},p,0),/曝光/)
})
test('风景无需单一主体也可以调平',()=>{
 const a=shot(180)
 a.scene.angle=4;a.scene.horizon=.55
 assert.match(instruction(a,null,3),/顺时针/)
 a.scene.angle=0;a.scene.skyDetail=false
 assert.match(instruction(a,null,3),/压低/)
})
test('两处点选得到共同边界',()=>{
 const a=analyze(frame(18,212,45,34,53,true),w,h,{second:{x:.72,y:.4}},{x:.24,y:.4})
 assert.ok(!a.pairLost&&a.subject.left<.2&&a.subject.right>.8)
})
test('暗片正补偿、亮片负补偿，原图不改动',()=>{
 const a=frame(22,78,50),b=a.slice(),c=frame(22,248,191)
 assert.ok(autoTone(a,w,h).ev>0)
 assert.ok(autoTone(c,w,h).ev<0)
 assert.deepEqual(a,b)
})

test('人像朝向改变留白方向',()=>{
 const a=shot(55)
 a.scene.gaze=1
 const left=target(a,recommend(a,1)[0],1)
 a.scene.gaze=-1
 const right=target(a,recommend(a,1)[0],1)
 assert.ok(left.x<.5&&right.x>.5)
})
test('背景干扰变化不换方案',()=>{
 const a=shot(22),b={...a,scene:{...a.scene,clutter:[.8,.03]}}
 const d=new Director()
 d.step(a,0)
 assert.equal(d.step(b,40),'track')
 assert.equal(d.step(a,160),'track')
 assert.equal(d.step(b,220),'track')
 assert.equal(d.step(b,705),'track')
})
