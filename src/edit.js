import {clamp,smooth,grayOf} from './vision.js'
// 非破坏性编辑。输入 RGBA 始终来自未调整的源图。
// 色彩预设即一组可插值的参数，不替换原片。
export const looks={
 Natural:{},Editorial:{contrast:21,sat:-12,warm:5,high:-15,shade:7,sharp:20},
 Porcelain:{light:9,contrast:-9,warm:-14,sat:-17,shade:12},
 Amber:{warm:32,tint:4,high:-15,shade:10,blue:-6},
 Cinema:{contrast:22,sat:-17,warm:-9,shade:6,green:3,high:-21},
 Monochrome:{sat:-100,contrast:19,high:-11},Vintage:{warm:14,sat:-29,contrast:-12,shade:16,high:-16}
}
export const controls=[
 [['ev','曝光 EV',-3,3,0,.1],['light','亮度',-80,80],['contrast','对比度',-95,95],['high','高光',-100,100],['shade','阴影',-100,100],['gamma','Gamma',.2,3,1,.05],['equal','直方图均衡',0,100]],
 [['warm','色温',-100,100],['tint','色调',-100,100],['sat','饱和度',-100,100],['vibe','自然饱和度',-100,100],['red','红通道',-60,60],['green','绿通道',-60,60],['blue','蓝通道',-60,60],['black','曲线 · 暗部',-55,55],['mid','曲线 · 中间调',-55,55],['white','曲线 · 亮部',-55,55]],
 [['gauss','高斯平滑',0,4,0,.25],['median','中值去噪',0,100],['bilat','双边滤波',0,100],['sharp','USM 锐化',0,140],['lap','拉普拉斯增强',0,100]],
 [['blur','背景虚化',0,18],['feather','边缘羽化',0,6,1.5,.25],['front','前景亮度',-60,60],['back','背景亮度',-60,60]],
 [['strength','预设强度',0,100,100]]
]
export function initial(){
  return {look:'Natural',...Object.fromEntries(controls.flat().map(([k,,, ,v])=>[k,v??0])),
  ratio:0,zoom:1,cx:.5,cy:.5,angle:0,turn:0,quad:[[0,0],[1,0],[1,1],[0,1]],seed:null,strokes:[]}
}
export function curve(o,x){
 const ys=[0,64+o.black,128+o.mid,192+o.white,255]
 const k=clamp(Math.floor(x/64),0,3)
 return ys[k]+(ys[k+1]-ys[k])*(x-k*64)/(k===3?63:64)
}
export function grade(d,o,mask,w,h){
 const p={...o}
 for(const [k,v] of Object.entries(looks[o.look]))p[k]+=v*o.strength/100
 const eq=new Float32Array(256)
 if(p.equal){
   for(const y of grayOf(d))eq[y]++
   let base=eq.find(n=>n>0)||0,c=0
   for(let i=0;i<256;i++){c+=eq[i];eq[i]=d.length/4===base?i:255*(c-base)/(d.length/4-base)}
 }
 const power=2**p.ev,contrast=(100+p.contrast)/(100-p.contrast*.6)
 const lut=Array.from({length:256},(_,i)=>curve(p,clamp((255*(i/255)**(1/p.gamma)*power-127.5)*contrast+127.5+p.light,0,255)))
 for(let i=0;i<d.length;i+=4){
   let r=d[i],g=d[i+1],b=d[i+2],m=mask?mask[i>>2]/255:0
   let y=.299*r+.587*g+.114*b,l=y/255
   const add=(eq[Math.round(y)]-y)*p.equal/100+p.shade*(1-l)**2+p.high*l*l+m*p.front+(1-m)*p.back
   const s=Math.max(0,1+p.sat/100+p.vibe/100*(1-(Math.max(r,g,b)-Math.min(r,g,b))/255))
   d[i]=lut[Math.round(clamp(y+(r-y)*s+add+p.red+p.warm*.45+p.tint*.17,0,255))]
   d[i+1]=lut[Math.round(clamp(y+(g-y)*s+add+p.green-p.tint*.32,0,255))]
   d[i+2]=lut[Math.round(clamp(y+(b-y)*s+add+p.blue-p.warm*.45+p.tint*.17,0,255))]
 }
 if(p.gauss||p.sharp||p.median||p.lap||p.bilat||p.blur&&mask)filter(d,w,h,p,mask)
 return d
}
// 三通道分别操作，双边权重同时受位置与亮度差控制
function filter(d,w,h,p,mask){
 const n=w*h,luma=grayOf(d)
 for(let c=0;c<3;c++){
  let a=new Uint8ClampedArray(n)
  for(let i=0;i<n;i++)a[i]=d[4*i+c]
  if(p.gauss)a=smooth(a,w,h,p.gauss)
  if(p.bilat||p.median||p.lap){
   const prev=a.slice(),buf=new Uint8Array(9)
   for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
    let value=prev[i],sum=0,weights=0,j=0
    if(p.bilat||p.median)for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
     const k=i+v*w+u;buf[j++]=prev[k]
     if(p.bilat){
      const wt=Math.exp(-(v*v+u*u)/3-(luma[k]-luma[i])**2/1800)
      sum+=wt*prev[k];weights+=wt
     }
    }
    if(p.median)value+=(buf.sort()[4]-value)*p.median/100
    if(p.bilat)value+=(sum/weights-value)*p.bilat/100
    if(p.lap)value+=(4*prev[i]-prev[i-w]-prev[i+w]-prev[i-1]-prev[i+1])*p.lap/100
    a[i]=value
   }
  }
  if(p.sharp){
    const b=smooth(a,w,h,1.35)
    for(let i=0;i<n;i++)a[i]+=(a[i]-b[i])*p.sharp/100
  }
  if(p.blur&&mask){
    // 大半径在降采样图上做高斯卷积，再双线性回采样。预览与大图按尺寸换算半径。
    const ratio=Math.max(w,h)/960,r=Math.max(1,Math.round(p.blur*ratio/3))
    const W=Math.ceil(w/r),H=Math.ceil(h/r),small=new Uint8Array(W*H)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let sum=0,cnt=0
      for(let v=y*r;v<Math.min(y*r+r,h);v++)for(let u=x*r;u<Math.min(x*r+r,w);u++){sum+=a[v*w+u];cnt++}
      small[y*W+x]=sum/cnt
    }
    const b=smooth(small,W,H,Math.max(.4,p.blur*ratio/r))
    for(let i=0;i<n;i++)if(mask[i]<255){
      let x=Math.max(0,(i%w+.5)/r-.5),y=Math.max(0,(Math.floor(i/w)+.5)/r-.5)
      let X=x|0,Y=y|0,dx=x-X,dy=y-Y,k=Y*W+X,l=k+(X+1<W?1:0),s=Y+1<H?W:0
      let value=(b[k]*(1-dx)+b[l]*dx)*(1-dy)+(b[k+s]*(1-dx)+b[l+s]*dx)*dy
      a[i]+=(value-a[i])*(1-mask[i]/255)
    }
  }
  for(let i=0;i<n;i++)d[4*i+c]=a[i]
 }
}
// 单位矩形到任意凸四边形的单应变换。用逆向映射避免正向取整产生空洞。
export function homography(q){
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q
 const ax=x1-x2,bx=x3-x2,cx=x0-x1+x2-x3,ay=y1-y2,by=y3-y2,cy=y0-y1+y2-y3
 const det=ax*by-bx*ay
 if(Math.abs(det)<1e-5)throw Error('四个角过于接近，请重新选择')
 const u=(cx*by-bx*cy)/det,v=(ax*cy-cx*ay)/det
 return [x1*(1+u)-x0,x3*(1+v)-x0,x0,y1*(1+u)-y0,y3*(1+v)-y0,y0,u,v]
}
export function geometry(w,h,o){
 const swap=Math.abs(o.turn)%2===1,W=swap?h:w,H=swap?w:h
 const r=o.ratio||W/H,angle=o.angle*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
 const ch=Math.min(W/(r*c+s),H/(c+r*s))/o.zoom,cw=r*ch
 const padX=(cw*c+ch*s)/(2*W),padY=(cw*s+ch*c)/(2*H)
 return {cw,ch,W,H,x:clamp(o.cx,padX,1-padX),y:clamp(o.cy,padY,1-padY),angle}
}
export function warp(d,w,h,o){
 const {cw,ch,W,H,x,y,angle}=geometry(w,h,o)
 const ow=Math.max(1,Math.round(cw)),oh=Math.max(1,Math.round(ch))
 const out=new Uint8ClampedArray(ow*oh*4),[A,B,C,D,E,F,U,V]=homography(o.quad)
 const si=Math.sin(angle),co=Math.cos(angle),turn=(o.turn%4+4)%4
 for(let j=0,k=0;j<oh;j++)for(let i=0;i<ow;i++,k+=4){
   const a=(i+.5-ow/2),b=(j+.5-oh/2)
   let f=x+(a*co+b*si)/W,g=y+(b*co-a*si)/H
   let X=turn===0?f:turn===1?g:turn===2?1-f:1-g,Y=turn===0?g:turn===1?1-f:turn===2?1-g:f
   const z=1+U*X+V*Y
   const px=clamp(w*(A*X+B*Y+C)/z-.5,0,w-1),py=clamp(h*(D*X+E*Y+F)/z-.5,0,h-1)
   const l=px|0,t=py|0,fx=px-l,fy=py-t,p=(t*w+l)*4,q=p+(l+1<w?4:0),s=t+1<h?w*4:0
   for(let chn=0;chn<4;chn++)out[k+chn]=(d[p+chn]*(1-fx)+d[q+chn]*fx)*(1-fy)+(d[p+s+chn]*(1-fx)+d[q+s+chn]*fx)*fy
 }
 return {data:out,w:ow,h:oh}
}
export function transform(d,w,h,o){
 if(!o.turn&&!o.angle&&!o.ratio&&o.zoom===1&&o.quad.flat().join()==='0,0,1,0,1,1,0,1')return {data:d,w,h}
 return warp(d,w,h,o)
}
export function processPhoto(job) {
 const {d,w,h,o,mask,preview}=job
 const fg=mask&&o.feather?smooth(mask,w,h,o.feather*Math.max(w,h)/960):mask
 const original=preview?transform(d.slice(),w,h,o):null
 const result=transform(grade(d,o,fg,w,h),w,h,o)
 return {result,original}
}

// 以原片小图估算起始参数。保留低调夜景和高调画面，白平衡仅使用近中性色。
export function autoTone(d,w,h){
 const hist=new Uint32Array(256),y=grayOf(d)
 let n=0,cr=0,cg=0,sat=0,rough=0,flat=0
 for(let i=0;i<y.length;i++){
   const r=d[4*i],g=d[4*i+1],b=d[4*i+2],v=y[i],span=Math.max(r,g,b)-Math.min(r,g,b)
   hist[v]++;sat+=span
   if(span<26&&v>54&&v<216){n++;cr+=r-b;cg+=g-(r+b)/2}
   if(i%w&&i>=w&&Math.abs(y[i-1]-y[i-w])<6){rough+=Math.abs(v-(y[i-1]+y[i-w])/2);flat++}
 }
 const q=t=>{let sum=0;return hist.findIndex(c=>(sum+=c)>=t*y.length)}
 const mid=q(.5),lo=q(.04),hi=q(.96),lowKey=mid<48||mid>204
 const ev=Math.round(10*clamp(Math.log2(124/Math.max(12,mid))*(lowKey?.1:.36),-.4,hi>235?.1:.5))/10
 const shade=Math.round(clamp((49-lo)*(lowKey?.12:.37),0,17))
 const high=-Math.round(clamp((hi-211)*.37,0,16))
 const contrast=Math.round(clamp((176-hi+lo)*.075,-3,9))
 const neutral=n>y.length*.065
 const warm=neutral?Math.round(clamp(-.57*cr/n,-9,9)):0
 const tint=neutral?Math.round(clamp(.85*cg/n,-8,8)):0
 const noise=rough/Math.max(1,flat)
 return {ev,shade,high,contrast,warm,tint,vibe:Math.round(clamp((58-sat/y.length)*.2,0,10)),
   sharp:noise>5||hi-lo<25?0:9,bilat:noise>6&&flat>y.length*.25?12:0}
}
