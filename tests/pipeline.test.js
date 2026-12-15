import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,target,overlap,follow,smooth,otsu,shape,match,recommend} from '../src/vision.js'
import {initial,processPhoto,warp,homography} from '../src/edit.js'
const w=160,h=120
function box(shift=0){
 const d=new Uint8ClampedArray(w*h*4).fill(255)
 for(let y=30;y<90;y++)for(let x=20+shift;x<70+shift;x++)d.fill(20,(y*w+x)*4,(y*w+x)*4+3)
 return d
}
test('常量场与双峰阈值',()=>{
 assert.ok(smooth(new Uint8Array(25).fill(37),5,5,2).every(v=>v===37))
 assert.equal(otsu([0,0,255,255]),0)
 assert.equal(analyze(new Uint8Array(4*w*h),w,h).valid,false)
})
test('矩形分割、轮廓、重心、目标锁定和交并比',()=>{
 const a=analyze(box(),w,h,{},null,4),p=a.subject
 assert.ok(a.valid&&p.path.endsWith('Z'))
 assert.ok(Math.abs(p.area-3000/(w*h))<.02)
 assert.ok(Math.abs(p.x-45/w)<.01)
 const available=recommend(a,4)
 assert.ok(available.length>0&&available.length<12&&!available.includes(4))
 for(let i=0;i<12;i++){
  const t=target(a,i,4);assert.ok(t.x>0&&t.x<1&&t.y>0&&t.y<1&&t.s>0)
 }
 const t={...p,source:p,s:1}
 assert.equal(overlap(a,a.mask,t),1);assert.equal(match(p,t).ok,true)
 assert.ok(a.lines.length>0)
 assert.ok(a.edge.some(Boolean))
})
test('种子跟踪与区域生长',()=>{
 const p=follow(box(),box(5),w,h,{x:20/w,y:42/h})
 assert.ok(Math.abs(p.x*w-25)<2)
 const a=analyze(box(),w,h,{method:'grow'},{x:.3,y:.45})
 assert.equal(a.mask[45*w+45],255);assert.equal(a.mask[0],0)
 assert.ok(shape(a.mask,w,h).path)
})
test('原始像素与恒等单应变换',()=>{
 const data=box(),o=initial()
 assert.deepEqual(processPhoto({w,h,d:data.slice(),o}).result.data,data)
 assert.deepEqual(warp(data,w,h,o).data,data)
 assert.throws(()=>homography([[0,0],[0,0],[0,0],[0,0]]))
})
test('旋转、裁切与滤波',()=>{
 const d=box()
 const r=processPhoto({w,h,d:d.slice(),o:{...initial(),turn:1,ratio:1,zoom:2,ev:1,gauss:2,median:35,bilat:25,lap:20,sharp:30,blur:6},mask:analyze(d,w,h).mask})
 assert.equal(r.result.w,60);assert.equal(r.result.h,60)
 assert.equal(r.result.data.length,14400)
})

