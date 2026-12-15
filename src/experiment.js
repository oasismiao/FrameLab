import {rank,placement} from './director.js'
import {clamp} from './vision.js'
// 实验和取景共用裁剪范围。限制在原图内，优先保持选区完整。
export function bounds(p,t){
 // 缩放至目标可达的最小倍率。预设画幅变化仅用于当前画面可用的范围。
 const reach=Math.max(t.x/Math.max(.001,p.x),(1-t.x)/Math.max(.001,1-p.x),t.y/Math.max(.001,p.y),(1-t.y)/Math.max(.001,1-p.y))
 const desired=Math.sqrt(t.area/p.area)
 const z=Math.max(1,Math.min(.98/(p.right-p.left),.98/(p.bottom-p.top),1.85,Math.max(1,desired,reach)))
 const size=1/z
 return {x:clamp(p.x-t.x*size,Math.max(0,p.right-size),Math.min(1-size,p.left)),
   y:clamp(p.y-t.y*size,Math.max(0,p.bottom-size),Math.min(1-size,p.top)),size}
}
export function candidates(a,mode,limit=3){
 if(!a.valid)return []
 const pool=rank(a,mode).map(row=>{
   const t=placement(a,row.i,mode,row.sign)
   return {...row,t,crop:bounds(a.subject,t),classic:100*clamp(row.value)}
 })
 const distinct=[]
 for(const r of pool){
   const b=r.crop
   if(distinct.some(({crop:c})=>Math.max(Math.abs(c.x-b.x),Math.abs(c.y-b.y),Math.abs(c.size-b.size))<.035))continue
   distinct.push(r)
   if(distinct.length>=limit)break
 }
 return distinct
}
// 在同一场景内比较候选。只在分数相近时让 NIMA 改变首选，避免放大细小噪声。
export function aestheticOrder(rows,outputs){
 const scored=applyScores(rows,outputs)
 const mean=scored.reduce((v,r)=>v+r.ai,0)/scored.length
 return scored.map(r=>({...r,priority:r.classic+Math.max(-14,Math.min(14,3*(r.ai-mean)))})).sort((a,b)=>b.priority-a.priority)
}
export function applyScores(rows,predictions,alpha=.3){
 return rows.map((r,i)=>{
   const out=predictions?.[i]
   if(!out)return {...r,ai:null,combined:null}
   const ai=100*clamp((out.mean-1)/9)
   return {...r,ai,distribution:out.probs,combined:(1-alpha)*r.classic+alpha*ai}
 })
}
export function pick(rows,hybrid){
 return rows.slice().sort((x,y)=>hybrid&&x.combined!=null&&y.combined!=null?y.combined-x.combined:y.classic-x.classic)[0]
}
export function paintCrop(source,dest,crop){
 const {width:w,height:h}=source
 dest.getContext('2d').drawImage(source,crop.x*w,crop.y*h,crop.size*w,crop.size*h,0,0,dest.width,dest.height)
}
export function networks(source,rows){
 const tile=document.createElement('canvas')
 tile.width=tile.height=224
 const ctx=tile.getContext('2d',{willReadFrequently:true})
 return rows.map(r=>{
   paintCrop(source,tile,r.crop)
   return ctx.getImageData(0,0,224,224).data
 })
}
// 中心与周围的亮度差，叠加全局颜色偏离。积分图使两个邻域均值都能常数时间求出。
export function highlights(d,gray,w,h){
 const integral=new Float64Array((w+1)*(h+1)),stride=w+1
 let r=0,g=0,b=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,k=(y+1)*stride+x+1
   r+=d[4*i];g+=d[4*i+1];b+=d[4*i+2]
   integral[k]=gray[i]+integral[k-1]+integral[k-stride]-integral[k-stride-1]
 }
 const n=w*h;r/=n;g/=n;b/=n
 const avg=(x,y,s)=>{
   const l=Math.max(0,x-s),t=Math.max(0,y-s),u=Math.min(w,x+s+1),v=Math.min(h,y+s+1)
   return (integral[v*stride+u]-integral[t*stride+u]-integral[v*stride+l]+integral[t*stride+l])/((u-l)*(v-t))
 }
 const out=new Uint8ClampedArray(n),rad=Math.max(3,Math.round(Math.min(w,h)/9))
 for(let i=0;i<n;i++){
   const x=i%w,y=Math.floor(i/w)
   out[i]=Math.abs(avg(x,y,2)-avg(x,y,rad))*2+.46*Math.hypot(d[4*i]-r,d[4*i+1]-g,d[4*i+2]-b)
 }
 return out
}
export function lapVariance(gray,w,h){
 let sum=0,sq=0,n=0
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
   const k=j*w+i,v=4*gray[k]-gray[k-1]-gray[k+1]-gray[k-w]-gray[k+w]
   sum+=v;sq+=v*v;n++
 }
 return n?sq/n-(sum/n)**2:0
}
export function exportCSV(records){
 const cell=v=>{let s=String(v??'');if(typeof v==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 const rows=[['输入','宽','高','模式','参数','分割方法','主体占比','Otsu','拉普拉斯方差','评价模式','AI权重','方案','裁剪x','裁剪y','裁剪比例','传统分','原图NIMA','NIMA分','混合分','采用','状态']]
 for(const r of records)for(const x of r.rows.length?r.rows:[{}]){
   rows.push([r.name,r.width,r.height,r.mode,JSON.stringify(r.params),r.method,r.area,r.threshold,r.sharpness,r.engine,r.weight,x.name,x.crop?.x,x.crop?.y,x.crop?.size,x.classic,r.inputAI,x.ai,x.combined,x.name&&x.name===r.choice?'是':'',r.status])
 }
 return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')
}

