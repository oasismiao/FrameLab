import {detectorData} from './detectors.js'
// OpenCV Haar/AdaBoost 分类器。按图像金字塔缩小输入，矩形特征直接查积分图。
const detectorCache=new Map()
function compiledCascade(model,stride,flip){
 const key=[model.size,stride,flip].join('/')
 if(detectorCache.has(key))return detectorCache.get(key)
 const code=[]
 for(const [threshold,weak] of model.stages){
   code.push(weak.length,threshold)
   for(const [t,l,r,rects] of weak){
     code.push(t,l,r,rects.length)
     for(const [x,y,w,h,k] of rects){
       const i=y*stride+(flip?model.size-x-w:x)
       code.push(i,i+w,i+h*stride,i+w+h*stride,k)
     }
   }
 }
 const out=new Float64Array(code)
 if(detectorCache.size>6)detectorCache.clear()
 detectorCache.set(key,out)
 return out
}
function cascadePass(data,ii,k,norm){
 let i=0
 while(i<data.length){
   const stop=data[i++],threshold=data[i++]
   let score=0
   for(let t=0;t<stop;t++){
     const cut=data[i++]*norm,l=data[i++],r=data[i++],n=data[i++]
     let sum=0
     for(let j=0;j<n;j++){
       sum+=(ii[k+data[i]]-ii[k+data[i+1]]-ii[k+data[i+2]]+ii[k+data[i+3]])*data[i+4]
       i+=5
     }
     score+=sum<cut?l:r
   }
   if(score<threshold-1e-5)return false
 }
 return true
}
function scaledGray(src,w,h,scale){
 const W=Math.floor(w/scale),H=Math.floor(h/scale),out=new Uint8Array(W*H)
 for(let y=0;y<H;y++){
   const v=(y+.5)*scale-.5,j=Math.floor(v),fy=v-j,top=j*w,bottom=Math.min(j+1,h-1)*w
   for(let x=0;x<W;x++){
     const u=(x+.5)*scale-.5,k=Math.floor(u),fx=u-k,k1=Math.min(k+1,w-1)
     out[y*W+x]=(1-fy)*((1-fx)*src[top+k]+fx*src[top+k1])+fy*((1-fx)*src[bottom+k]+fx*src[bottom+k1])
   }
 }
 return {W,H,out}
}
function scanFaces(gray,w,h,portrait){
 const stride=w+1,ii=new Int32Array(stride*(h+1)),sq=new Float64Array(ii.length)
 const models=[[detectorData.front,0],[detectorData.side,-1],[detectorData.side,1]].map(([m,dir])=>({dir,code:compiledCascade(m,stride,dir===1),size:m.size}))
 const hits=[]
 for(let scale=Math.max(1,Math.min(w,h)/(portrait?220:185));scale*20<=Math.min(w,h);scale*=1.15){
   const {W,H,out}=scaledGray(gray,w,h,scale)
   for(let y=0;y<H;y++){
     let s=0,q=0
     for(let x=0;x<W;x++){
       const value=out[y*W+x],k=(y+1)*stride+x+1
       s+=value;q+=value*value
       ii[k]=s+ii[k-stride];sq[k]=q+sq[k-stride]
     }
   }
   for(const {dir,code,size} of models){
     const m=size-2,area=m*m,step=scale<2.6?2:1
     for(let y=0;y<=H-size;y+=step)for(let x=0;x<=W-size;x+=step){
       const k=y*stride+x,i=k+stride+1,j=i+m*stride
       const sum=ii[j+m]-ii[j]-ii[i+m]+ii[i],v=area*(sq[j+m]-sq[j]-sq[i+m]+sq[i])-sum*sum
       if(v<area*area*12*12)continue
       if(cascadePass(code,ii,k,Math.sqrt(v)))hits.push({x:(x+size/2)*scale,y:(y+size/2)*scale,s:size*scale,dir})
     }
   }
 }
 const groups=[]
 for(const hit of hits){
   let g=groups.find(p=>p.dir===hit.dir&&Math.abs(p.s-hit.s)<p.s*.38&&Math.hypot(p.x-hit.x,p.y-hit.y)<p.s*.28)
   if(!g)groups.push({...hit,n:1})
   else{g.n++;for(const k of ['x','y','s'])g[k]+=(hit[k]-g[k])/g.n}
 }
 return groups.filter(g=>g.n>=(g.dir?5:4)).sort((a,b)=>b.n*Math.sqrt(b.s)-a.n*Math.sqrt(a.s))
}
// HOG：8×8 像素单元、2×2 单元块、9 个方向，配合传统线性 SVM 检查直立行人。
const hogWeights=new Float32Array(detectorData.weights)
const hogContrib=(()=>{
 const table=[]
 for(let x=0;x<16;x++)for(let y=0;y<16;y++){
   const u=(x+.5)/8-.5,v=(y+.5)/8-.5,r=Math.exp(-((x-8)**2+(y-8)**2)/32)
   for(let i=0;i<2;i++)for(let j=0;j<2;j++){
     const weight=r*(1-Math.abs(i-u))*(1-Math.abs(j-v))
     if(Math.abs(i-u)<1&&Math.abs(j-v)<1)table.push([x,y,9*(2*i+j),weight])
   }
 }
 return table
})()
function pedestrian(gray,w,h){
 const hits=[]
 for(let scale=1;scale*128<=h&&scale*64<=w;scale*=1.14){
   const {W,H,out}=scaledGray(gray,w,h,scale)
   const mag=new Float32Array(W*H),angle=new Float32Array(W*H)
   for(let y=1;y<H-1;y++)for(let k=y*W+1;k<(y+1)*W-1;k++){
     const x=Math.sqrt(out[k+1])-Math.sqrt(out[k-1]),v=Math.sqrt(out[k+W])-Math.sqrt(out[k-W])
     mag[k]=Math.sqrt(x*x+v*v)
     angle[k]=(Math.atan2(v,x)*9/Math.PI+17.5)%9
   }
   const bw=(W>>3)-1,bh=(H>>3)-1,blocks=new Float32Array(bw*bh*36)
   for(let x=0;x<bw;x++)for(let y=0;y<bh;y++){
     const base=(x*bh+y)*36
     for(const [i,j,offset,weight] of hogContrib){
       const k=(8*y+j)*W+x*8+i,b=angle[k]|0,f=angle[k]-b,d=weight*mag[k]
       blocks[base+offset+b]+=(1-f)*d;blocks[base+offset+(b+1)%9]+=f*d
     }
     let s=0,t=0
     for(let i=base;i<base+36;i++)s+=blocks[i]*blocks[i]
     s=1/(Math.sqrt(s)+3.6)
     for(let i=base;i<base+36;i++){const v=blocks[i]=Math.min(.2,s*blocks[i]);t+=v*v}
     t=1/(Math.sqrt(t)+.001)
     for(let i=base;i<base+36;i++)blocks[i]*=t
   }
   for(let x=0;x<=bw-7;x++)for(let y=0;y<=bh-15;y++){
     let score=hogWeights[3780]
     for(let i=0;i<7;i++){
       const k=((x+i)*bh+y)*36
       for(let j=0;j<540;j++)score+=blocks[k+j]*hogWeights[i*540+j]
     }
     if(score>.15)hits.push({x:(x*8+32)*scale,y:(y*8+64)*scale,s:scale*128,score})
   }
 }
 const top=hits.sort((a,b)=>b.score-a.score)[0]
 if(!top||top.score<.55||top.score<1.35&&hits.filter(p=>Math.hypot(p.x-top.x,p.y-top.y)<top.s*.16).length<2)return null
 return top
}
export function detectPerson(gray,w,h,mode,seed){
 const near=(x,y,s)=>!seed||Math.abs(seed.x*w-x)<s&&seed.y*h>y-s&&seed.y*h<y+4*s
 const faces=scanFaces(gray,w,h,mode===1)
 const face=faces.find(p=>near(p.x,p.y,p.s))
 if(face){
   const {x,y,s,dir}=face
   return {kind:'face',x:x/w,y:y/h,width:s/w,height:s/h,eye:(y-.11*s)/h,gaze:dir,confidence:face.n}
 }
 const body=pedestrian(gray,w,h)
 if(body&&near(body.x,body.y,body.s*.48)){
   return {kind:'body',x:body.x/w,y:body.y/h,width:body.s*.33/w,height:body.s*.85/h,eye:(body.y-body.s*.35)/h,gaze:0}
 }
 return null
}

