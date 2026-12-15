import test from 'node:test'
import assert from 'node:assert/strict'
import {ShotReadiness} from '../src/director.js'
const frame=(x,area=.2)=>({valid:true,subject:{x,y:.5,area}})
const target={x:.5,y:.5,area:.2}
test('接近投影目标第一帧即可推荐，小幅晃动保持推荐',()=>{
 const gate=new ShotReadiness()
 const tick=(x,t)=>gate.update(frame(x,.13),target,target,t)
 assert.equal(tick(.65,0),false)
 assert.equal(tick(.58,120),true)
 assert.equal(tick(.62,320),true)
 assert.equal(tick(.37,1000),true)
 assert.equal(tick(.69,1100),true)
 assert.equal(tick(.64,1380),true)
 assert.equal(tick(.72,1600),true)
 assert.equal(tick(.72,1951),false)
 assert.equal(tick(.425,2000),true)
})
test('按虚线的当前位置判断，换目标、丢失主体、换景须解除推荐',()=>{
 const gate=new ShotReadiness(),pos={...target,x:.74}
 assert.equal(gate.update(frame(.5),target,pos,0),false)
 assert.equal(gate.update(frame(.76),target,pos,1),true)
 assert.equal(gate.update(frame(.76),{...target},target,2),false)
 for(const flag of [{valid:false},{pairLost:true}]){
   assert.equal(gate.update(frame(.5),target,target,0),true)
   assert.equal(gate.update({...frame(.5),...flag},target,target,1),false)
 }
 assert.equal(gate.update(frame(.5),target,target,2,true),false)
 assert.equal(gate.update(frame(.5,.01),target,target,3),false)
 assert.equal(gate.update(frame(.5),target,target,4),true)
 assert.equal(gate.update(frame(.5),target,{...target,x:1.09},5),false)
})
