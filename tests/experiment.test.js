import test from 'node:test'
import assert from 'node:assert/strict'
import {aestheticOrder,bounds,candidates,applyScores,pick,highlights,lapVariance,exportCSV} from '../src/experiment.js'
import {analyze} from '../src/vision.js'
test('取景按候选均值调整，改选有上限',()=>{
 const rows=[{classic:70},{classic:68}]
 const out=aestheticOrder(rows,[{mean:4},{mean:4.2}])
 assert.equal(out[0].classic,68)
 const gap=aestheticOrder([{classic:90},{classic:50}],[{mean:1},{mean:10}])
 assert.deepEqual(gap.map(x=>x.priority),[76,64])
})
test('混合模式允许改变排序，对照模式坚持传统首选',()=>{
 const rows=[{classic:65},{classic:64},{classic:40}]
 const results=applyScores(rows,[{mean:4},{mean:8},{mean:9}])
 assert.equal(pick(results,false),results[0])
 assert.equal(pick(results,true),results[1])
 assert.equal(pick(applyScores(rows,null),true).classic,65)
 assert.equal(pick(applyScores(rows,[{mean:4},{mean:9},{mean:7}],0),true).classic,65)
})
test('裁剪保留主体边界，横纵目标受原图范围约束',()=>{
 for(const x of [.08,.21,.49,.76,.91]){
   const p={x,y:.42,area:.06,left:x-.06,right:x+.06,top:.18,bottom:.66}
   for(const k of [.23,.33,.38,.5,.67,.75]){
     const b=bounds(p,{x:k,y:.5,area:.18})
     assert.ok(b.x>=0&&b.y>=0&&b.x+b.size<=1.00001&&b.y+b.size<=1.00001)
     assert.ok(b.x<=p.left&&b.y<=p.top&&b.x+b.size>=p.right-1e-7&&b.y+b.size>=p.bottom-1e-7)
   }
 }
})
test('均匀画面不虚构显著性或方案',()=>{
 const w=64,h=48,d=new Uint8ClampedArray(4*w*h).fill(90)
 const a=analyze(d,w,h)
 assert.equal(highlights(d,a.gray,w,h).some(Boolean),false)
 assert.equal(lapVariance(a.gray,w,h),0)
 assert.deepEqual(candidates(a,0),[])
})
test('评分分解与传统总分一致',()=>{
 const w=100,h=90,d=new Uint8ClampedArray(4*w*h).fill(180)
 for(let y=24;y<67;y++)for(let x=22;x<56;x++)d.fill(50,4*(y*w+x),4*(y*w+x)+3)
 const a=analyze(d,w,h),rows=candidates(a,0)
 assert.equal(rows.length,3)
 assert.ok(lapVariance(a.gray,w,h)>0)
 for(const row of rows)assert.equal(row.value,row.terms.reduce((a,b)=>a+b,0))
})
test('导出保留失败记录并保护文件名',()=>{
 const csv=exportCSV([{name:'=formula.png',status:'无法解码',rows:[]}])
 assert.ok(csv.includes("'=formula.png")&&csv.includes('无法解码'))
})
