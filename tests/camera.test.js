import test from 'node:test'
import assert from 'node:assert/strict'
import {windowBox,translatePoint,sceneAngle} from '../src/camera.js'
import {instruction,Director,rank} from '../src/director.js'
import {analyze} from '../src/vision.js'
test('画幅裁剪与取景缩放始终在画内，原幅不变',()=>{
 for(const [w,h] of [[640,480],[400,900],[3840,2160]])for(const ratio of [0,1,4/3,3/4,16/9,9/16]){
   for(const z of [1,1.5,2.6])for(const x of [0,.5,1]){
     const box=windowBox(w,h,ratio,z,x,1-x)
     assert.ok(Math.abs(box.w/box.h-(ratio||w/h))<.00001)
     assert.ok(box.x>=0&&box.y>=0&&box.x+box.w<=w+.001&&box.y+box.h<=h+.001)
   }
 }
})
test('手动选点随裁剪窗口移动，移出画面后不吸附边缘',()=>{
 const from=windowBox(800,600),to=windowBox(800,600,1,2)
 const pt={x:.45,y:.6}
 assert.deepEqual(translatePoint(translatePoint(pt,from,to),to,from),pt)
 assert.equal(translatePoint({x:.02,y:.3},from,to),null)
})
test('水平仪只采纳画面内足够长的近水平线',()=>{
 const base={a:0,b:1,rho:60,deg:90,votes:125}
 assert.equal(sceneAngle([base],200,140),0)
 assert.equal(sceneAngle([{...base,votes:12}],200,140),null)
 assert.equal(sceneAngle([{...base,deg:94}],200,140),4)
 assert.equal(sceneAngle([{...base,rho:2}],200,140),null)
})
test('深色静物不被当成逆光人像',()=>{
 const p={x:.5,y:.5,area:.29,left:.3,right:.7,top:.2,bottom:.8}
 const scene={mean:138,light:20,foregroundBlack:.48,ambientClips:.24,clutter:[.1,.1]}
 const a={valid:true,subject:p,scene}
 assert.equal(instruction(a,p,4),'')
 assert.match(instruction(a,p,1),/补光/)
 assert.equal(instruction({...a,scene:{...scene,ambientClips:.01}},p,1),'')
})
test('环境干扰换侧并保持，触发重评',()=>{
 const pixels=new Uint8ClampedArray(120*80*4).fill(238)
 for(let j=15;j<65;j++)for(let i=40;i<73;i++)pixels.fill(50,4*(120*j+i),4*(120*j+i)+3)
 const a=analyze(pixels,120,80)
 const b={...a,scene:{...a.scene,clutter:[.24,.01]}},c={...a,scene:{...a.scene,clutter:[.01,.24]}}
 const d=new Director()
 d.step(b,0);assert.equal(d.step(c,200),'track')
 assert.equal(d.step(c,800),'reframe')
 assert.notEqual(rank(b).find(r=>r.i===2).sign,rank(c).find(r=>r.i===2).sign)
})
