import {detectPerson} from './people.js'
import {describe,rank,placement} from './director.js'
// FrameLab · 课堂算法与构图决策。无网络依赖，分析像素均来自当前帧。
// 坐标在内部使用像素，返回的重心、目标点和面积是 0..1 的归一化量。
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export function grayOf(d) {
  const a=new Uint8Array(d.length/4)
  for(let i=0;i<a.length;i++)a[i]=Math.round(.299*d[4*i]+.587*d[4*i+1]+.114*d[4*i+2])
  return a
}
export function kernel(s) {
  if(s<=0)return [1]
  const r=Math.ceil(s*2),k=Array.from({length:2*r+1},(_,i)=>Math.exp(-((i-r)**2)/(2*s*s)))
  let total=k.reduce((v,n)=>v+n)
  return k.map(n=>n/total)
}
// 第三讲：可分离高斯卷积，边界复制
export function smooth(a,w,h,s) {
  const k=kernel(s),r=k.length>>1,b=new Float32Array(a.length),c=new Uint8ClampedArray(a.length)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let f=0
    for(let j=-r;j<=r;j++)f+=k[j+r]*a[y*w+clamp(x+j,0,w-1)]
    b[y*w+x]=f
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let f=0
    for(let j=-r;j<=r;j++)f+=k[j+r]*b[clamp(y+j,0,h-1)*w+x]
    c[y*w+x]=f
  }
  return c
}
export function otsu(a){
  const hist=new Int32Array(256)
  let total=0,sum=0,count=0,best=-1,t=0
  for(const n of a){hist[n]++;total+=n}
  for(let i=0;i<255;i++){
    count+=hist[i];sum+=hist[i]*i
    if(!count||count===a.length)continue
    let score=count*(a.length-count)*(sum/count-(total-sum)/(a.length-count))**2
    if(score>best){best=score;t=i}
  }
  return t
}
// 第五讲：Sobel 梯度、方向量化、非极大值抑制、双阈值及弱边连接
export function edges(a,w,h,lo,hi){
  const n=w*h,g=new Float32Array(n),out=new Uint8Array(n),dir=new Int32Array(n),q=new Int32Array(n)
  let end=0
  for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
    const dx=a[i-w+1]+2*a[i+1]+a[i+w+1]-a[i-w-1]-2*a[i-1]-a[i+w-1]
    const dy=a[i+w-1]+2*a[i+w]+a[i+w+1]-a[i-w-1]-2*a[i-w]-a[i-w+1]
    g[i]=Math.sqrt(dx*dx+dy*dy)
    dir[i]=Math.abs(dy)<.4142*Math.abs(dx)?1:Math.abs(dy)>2.4142*Math.abs(dx)?w:dx*dy>0?w+1:w-1
  }
  for(let i=w+1;i<n-w-1;i++){
    if(g[i]<lo||g[i]<=g[i-dir[i]]||g[i]<g[i+dir[i]])continue
    if(g[i]>=hi){out[i]=255;q[end++]=i}else out[i]=1
  }
  const near=[-w-1,-w,-w+1,-1,1,w-1,w,w+1]
  for(let j=0;j<end;j++)for(const offset of near){
    const i=q[j]+offset
    if(out[i]===1){out[i]=255;q[end++]=i}
  }
  for(let i=0;i<n;i++)if(out[i]===1)out[i]=0
  return {g,out}
}
// Hough 参数空间投票。对相近的角度/距离做抑制，只保留长直线候选。
export function hough(edge,w,h){
  const R=Math.ceil(Math.hypot(w,h)),bin=new Int32Array(2*R+1),pts=[],lines=[]
  for(let i=0;i<edge.length;i++)if(edge[i])pts.push(i)
  for(let deg=0;deg<180;deg+=2){
    const a=Math.cos(deg*Math.PI/180),b=Math.sin(deg*Math.PI/180)
    bin.fill(0)
    for(let j=0;j<pts.length;j++){
      const i=pts[j]
      bin[R+Math.round(i%w*a+Math.floor(i/w)*b)]++
    }
    let votes=0,rho=0
    for(let j=0;j<bin.length;j++)if(bin[j]>votes){votes=bin[j];rho=j-R}
    if(votes>Math.max(12,Math.min(w,h)*.19))lines.push({deg,a,b,rho,votes})
  }
  const keep=[]
  for(const t of lines.sort((a,b)=>b.votes-a.votes)){
    if(!keep.some(p=>Math.abs(p.deg-t.deg)<7&&Math.abs(p.rho-t.rho)<R*.12))keep.push(t)
    if(keep.length>=6)break
  }
  return keep
}
// 第五讲续：用亮度分位附近的真实颜色做初始中心，固定轮次，保证同一帧结果可复现。
function cluster(d,gray){
  const idx=[.1,.4,.65,.9].map(p=>{
    let best=Infinity,t=0
    for(let i=0;i<gray.length;i+=5)if(Math.abs(gray[i]-255*p)<best){best=Math.abs(gray[i]-255*p);t=i}
    return [d[4*t],d[4*t+1],d[4*t+2]]
  })
  const label=new Uint8Array(gray.length)
  for(let iter=0;iter<5;iter++){
    const sums=idx.map(()=>[0,0,0,0])
    for(let i=0;i<gray.length;i++){
      let best=Infinity,t=0
      for(let k=0;k<4;k++){
        let v=(d[i*4]-idx[k][0])**2+(d[i*4+1]-idx[k][1])**2+(d[i*4+2]-idx[k][2])**2
        if(v<best){best=v;t=k}
      }
      label[i]=t
      const r=sums[t];r[0]+=d[i*4];r[1]+=d[i*4+1];r[2]+=d[i*4+2];r[3]++
    }
    for(let k=0;k<4;k++)if(sums[k][3])for(let c=0;c<3;c++)idx[k][c]=sums[k][c]/sums[k][3]
  }
  return label
}

// 八邻域连通分量。第一次自动选取时降权接触边界多、极小或占满画面的区域。
// 点击时允许在种子与当前邻点两级约束下生长，抑制渐变背景泄漏。
function segment(d,gray,g,w,h,t,seed,tol,method,mode){
  const n=w*h,q=new Int32Array(n),seen=new Uint8Array(n),mask=new Uint8Array(n)
  const groups=method==='cluster'?cluster(d,gray):null
  const start=seed?Math.floor(clamp(seed.y,0,.99999)*h)*w+Math.floor(clamp(seed.x,0,.99999)*w):0
  const grow=method==='grow'&&!!seed
  const preferred=[.23,.3,.14,.43,.26][mode]||.23
  let best=-Infinity
  const delta=(a,b)=>Math.abs(d[4*a]-d[4*b])+Math.abs(d[4*a+1]-d[4*b+1])+Math.abs(d[4*a+2]-d[4*b+2])
  for(let p=start;p<(seed?start+1:n);p++){
    if(seen[p])continue
    q[0]=p;seen[p]=1
    let size=1,sx=0,sy=0,border=0
    for(let j=0;j<size;j++){
      const i=q[j],x=i%w,y=Math.floor(i/w)
      sx+=x;sy+=y
      if(!x||!y||x===w-1||y===h-1)border++
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const k=i+dy*w+dx
        if(x+dx<0||x+dx>=w||k<0||k>=n||seen[k])continue
        if(grow){
          if(delta(k,p)>3*tol||delta(i,k)+.38*g[k]>2.6*tol)continue
        }else if(groups?groups[p]!==groups[k]:(gray[p]>t)!==(gray[k]>t))continue
        seen[k]=1;q[size++]=k
      }
    }
    const area=size/n
    if(!seed&&(area<.005||area>.86)&&method!=='local')continue
    if(method==='local'&&(area<.00018||area>.045||border||gray[p]<=t))continue
    const center=Math.hypot(sx/size/w-.5,sy/size/h-.5)
    const score=method==='local'?-.26*Math.abs(Math.log(area/(mode===3?.0016:.007)))-2*center:-.52*Math.abs(Math.log(area/preferred))-1.6*center-3*border/(w+h)
    if(score>best){
      best=score;mask.fill(0)
      for(let j=0;j<size;j++)mask[q[j]]=255
    }
  }
  return mask
}
// 提取像素方格有向边并串联为闭合子路径。主体有孔洞时保留内边界。
export function shape(mask,w,h){
  const step=w+1,links=new Map()
  let sx=0,sy=0,size=0,left=w,top=h,right=0,bottom=0
  function add(a,b){if(!links.has(a))links.set(a,[]);links.get(a).push(b)}
  for(let i=0;i<w*h;i++)if(mask[i]>=128){
    const x=i%w,y=Math.floor(i/w),p=y*step+x
    sx+=x+.5;sy+=y+.5;size++
    left=Math.min(x,left);right=Math.max(right,x+1);top=Math.min(y,top);bottom=Math.max(bottom,y+1)
    if(!y||mask[i-w]<128)add(p,p+1)
    if(x===w-1||mask[i+1]<128)add(p+1,p+step+1)
    if(y===h-1||mask[i+w]<128)add(p+step+1,p+step)
    if(!x||mask[i-1]<128)add(p+step,p)
  }
  let path=''
  for(const [first,ls] of links)while(ls.length){
    let curr=first,ring=[]
    do{
      ring.push([curr%step,Math.floor(curr/step)])
      curr=links.get(curr).pop()
    }while(curr!==first)
    if(ring.length<8)continue
    const hop=ring.length>50?3:1
    for(let i=0;i<ring.length;i+=hop){
      const [x,y]=ring[i],b=ring[(i+1)%ring.length],a=ring[(i+ring.length-1)%ring.length]
      path+=(i?'L':'M')+Math.round((a[0]+2*x+b[0])*2.5)/10+' '+Math.round((a[1]+2*y+b[1])*2.5)/10
    }
    path+='Z'
  }
  return {x:size?sx/size/w:.5,y:size?sy/size/h:.5,area:size/(w*h),left:left/w,top:top/h,right:right/w,bottom:bottom/h,path}
}

// 前景和背景明度接近时，加入相对主色的色差。先检查边界颜色是否足够集中。
function borderContrast(d,w,h) {
 const n=w*h,samples=[]
 for(let x=0;x<w;x+=3)samples.push(x,n-w+x)
 for(let y=0;y<h;y+=3)samples.push(y*w,y*w+w-1)
 const dist=(i,j)=>Math.abs(d[4*i]-d[4*j])+Math.abs(d[4*i+1]-d[4*j+1])+Math.abs(d[4*i+2]-d[4*j+2])
 let count=0,key=0
 for(let i=0;i<samples.length;i+=8){
   let near=0
   for(const j of samples)if(dist(samples[i],j)<76)near++
   if(near>count){count=near;key=samples[i]}
 }
 if(count<samples.length*.46)return null
 let c=new Uint8Array(n),total=0
 for(let i=0;i<n;i++){
  const r=d[4*i]-d[4*key],g=d[4*i+1]-d[4*key+1],b=d[4*i+2]-d[4*key+2]
  c[i]=Math.min(255,Math.hypot(r,g,b)*.65+Math.hypot(r-g,b-g)*1.7)
  if(c[i]>60)total++
 }
 return total/n<.68?smooth(c,w,h,1.15):null
}
// 小目标候选：相对局部平均亮度的暗/亮残差，倾向不接触边界的紧凑区域。
function smallObject(d,y,g,w,h,mode){
 const bg=smooth(y,w,h,Math.min(w,h)*.022)
 const delta=y.map((v,i)=>mode===2?Math.max(0,bg[i]-v):Math.max(0,v-bg[i]))
 // 局部残差随采样尺寸变化。粘连到长边界时提高阈值，再检验紧凑度。
 for(const cutoff of (mode===2?[30,36,44]:[25,33,42])){
   const m=segment(d,delta,g,w,h,cutoff,null,0,'local',mode)
   const s=shape(m,w,h),W=s.right-s.left,H=s.bottom-s.top
   if(s.area&&s.left>=.02&&s.right<=.98&&s.top>=.02&&s.bottom<=.98&&s.area<.06&&s.area/(W*H)>=.18)return m
 }
 return null
}
// 开闭处理仅用于自动候选，抑制阴影尖角、单像素孔洞。
function morph(input,w,h,grow){
 const a=input.slice()
 for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
  a[i]=grow?Math.max(input[i-1],input[i+1],input[i-w],input[i+w],input[i]):Math.min(input[i-1],input[i+1],input[i-w],input[i+w],input[i])
 }
 return a
}
export const defaults={sigma:1.2,lo:42,hi:98,tol:58,method:'auto'}
export function analyze(d,w,h,opt={},seed=null,mode=0,detail=true){
  const o={...defaults,...opt},gray=grayOf(d),soft=smooth(gray,w,h,o.sigma)
  const {g,out}=edges(soft,w,h,o.lo,o.hi),t=otsu(soft)
  let method=o.method==='auto'?(seed?'grow':'otsu'):o.method
  let mask=segment(d,soft,g,w,h,t,seed,o.tol,method,mode)
  if(o.method==='auto'){
    if(!seed&&(mode===2||mode===3)){
      let local=smallObject(d,soft,g,w,h,mode)
      if(local){mask=local;method='局部对比'}
      else if(mode===3){mask.fill(0);method='请点选'}
    }
    if(mode===1||mode===0||mode===4){
      const c=borderContrast(d,w,h)
      if(c){
        const contrast=segment(d,c,g,w,h,mode===1?49:mode===4?123:72,seed,o.tol,'border',mode)
        const size=contrast.reduce((cnt,k)=>cnt+(k?1:0),0)/contrast.length
        if(size>.01&&size<.68&&(!seed||c[Math.floor(seed.y*(h-1))*w+Math.floor(seed.x*(w-1))]>48)){
           mask=contrast;method='边界色差'
        }
      }
    }
    if(!seed&&method!=='局部对比')mask=morph(morph(morph(morph(mask,w,h,true),w,h,false),w,h,false),w,h,true)
  }
  // 自动选人只在自动/人像、自动分割且未指定第二主体时启用。显式选点不被无关人脸覆盖。
  const portraitScan=(mode===0||mode===1)&&o.method==='auto'&&!opt.second&&!opt.paint
  const person=portraitScan?(Object.hasOwn(opt,'personHint')?opt.personHint:detectPerson(gray,w,h,mode,seed)):null
  if(person){
    const f=person,face=f.kind==='face'
    const l=clamp(f.x-f.width*(face?.62:.5)),r=clamp(f.x+f.width*(face?.62:.5))
    const u=clamp(f.y-f.height*(face?.75:.5)),b=clamp(f.y+f.height*(face?.60:.5))
    // 检测框不是像素级人体掩码。取景以头部或行人框为准，不把背景误当成人物。
    mask.fill(0)
    for(let y=Math.floor(u*h);y<Math.ceil(b*h);y++)mask.fill(255,y*w+Math.floor(l*w),y*w+Math.ceil(r*w))
    method=face?'Haar 人脸框':'HOG 行人框'
  }
  let pairLost=false
  if(seed&&opt.second){
    const other=segment(d,soft,g,w,h,t,opt.second,o.tol,'grow',mode)
    let extra=0,area=0
    for(let i=0;i<mask.length;i++){if(other[i]&&!mask[i])extra++;if(other[i]||mask[i])area++}
    pairLost=extra<.001*w*h||area>.79*w*h
    if(!pairLost)for(let i=0;i<mask.length;i++)mask[i]|=other[i]
  }
  if(opt.paint)for(let i=0;i<mask.length;i++)if(opt.paint[i])mask[i]=opt.paint[i]>0?255:0
  const subject=shape(mask,w,h),lines=hough(out,w,h)
  let l=0,r=0,edgeCount=0,bg=0
  for(let i=0;i<out.length;i++)if(!mask[i]){
    bg++
    if(out[i]){edgeCount++;if(i%w<w/2)l++;else r++}
  }
  const valid=subject.area>(method==='局部对比'?.00018:.002)&&subject.area<.94&&!!subject.path
  const horizon=lines.find(p=>Math.abs(p.deg-90)<=16)
  const scene=describe(d,gray,out,mask,w,h,lines)
  scene.person=person;scene.portrait=mode===1||!!person;scene.gaze=person?.gaze||0
  return {pairLost,scene,w,h,mask,subject,valid,lines,horizon,t,method,noise:edgeCount/Math.max(1,bg),side:l<r?1:-1,
    ...(detail?{gray,soft,grad:Uint8ClampedArray.from(g),edge:out,binary:soft.map(v=>v>t?255:0)}:{})}
}

export function recommend(a,mode=0){return rank(a,mode).map(row=>row.i)}
export function target(a,style=0,mode=0,side=0){
 return placement(a,style,mode,side||rank(a,mode).find(row=>row.i===style)?.sign||1)
}
export function match(p,t){
  const pos=Math.hypot(t.x-p.x,t.y-p.y),ratio=p.area/Math.max(.0001,t.area)
  return {pos,ratio,ok:pos<.045&&Math.abs(1-ratio)<.19,
    tip:ratio<.81?'适当放大取景':ratio>1.19?'适当缩小取景':pos>.045?'让实线靠近虚线':'保持取景稳定'}
}
// 在相邻低分辨率帧间匹配种子附近的小块，不依赖物体类别
export function follow(prev,d,w,h,seed) {
  if(!prev||prev.length!==d.length||!seed)return seed
  let best=Infinity,second=seed
  const x=clamp(Math.floor(seed.x*w),4,w-5),y=clamp(Math.floor(seed.y*h),4,h-5)
  for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){
    if(x+i<4||x+i>=w-4||y+j<4||y+j>=h-4)continue
    let cost=(i*i+j*j)*1.8
    for(let v=-4;v<=4;v+=2)for(let u=-4;u<=4;u+=2){
      let p=((y+v)*w+x+u)*4,q=p+4*(j*w+i)
      cost+=Math.abs(prev[p]-d[q])+Math.abs(prev[p+1]-d[q+1])+Math.abs(prev[p+2]-d[q+2])
    }
    if(cost<best){best=cost;second={x:(x+i+.5)/w,y:(y+j+.5)/h}}
  }
  return second
}

// 目标掩码与实测掩码在相同取景器尺度下做逆向采样并计算交并比。
export function overlap(a,lock,t){
 const {w,h,mask}=a
 let both=0,either=0
 for(let y=0;y<h;y+=2){
   const v=Math.floor(((y/h-t.y)/t.s+t.source.y)*h)
   for(let x=0;x<w;x+=2){
    const u=Math.floor(((x/w-t.x)/t.s+t.source.x)*w)
    const b=v>=0&&u>=0&&v<h&&u<w&&lock[v*w+u]!==0
    const r=mask[y*w+x]!==0
    if(b&&r)both++
    if(b||r)either++
   }
 }
 return both/Math.max(1,either)
}

