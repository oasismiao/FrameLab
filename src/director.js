// 取景决策。所有坐标归一化，场景描述符和测光不依赖某个分割结果。
const unit=x=>Math.max(0,Math.min(1,x))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function describe(d,y,edge,mask,w,h,lines){
 const grid=new Float32Array(12*8*3),counts=new Uint32Array(96),hist=new Float32Array(24)
 let foregroundBlack=0,ambientClips=0,symmetry=0,focus=0,bright=0,dark=0,sum=0,sq=0,total=0,fg=0,n=0,color=[0,0,0]
 const weight=[0,0],count=[0,0],bands=[0,0,0],edgeBands=[0,0,0]
 for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2){
   const k=j*w+i,l=y[k],q=12*Math.floor(j*8/h)+Math.floor(i*12/w),side=+(i>=w/2)
   const m=Math.floor(j*3/h)
   counts[q]++;total++;sum+=l;sq+=l*l;bright+=+(l>=249);dark+=+(l<9)
   const r=d[4*k],g=d[4*k+1],b=d[4*k+2]
   for(let z=0;z<3;z++){
     const v=d[4*k+z];grid[q*3+z]+=v;hist[z*8+(v>>5)]++
     if(mask[k])color[z]+=v
   }
   symmetry+=Math.abs(l-y[j*w+w-1-i])
   if(i>0&&j>0&&j<h-1&&i<w-1)focus+=Math.abs(4*l-y[k-1]-y[k+1]-y[k-w]-y[k+w])
   bands[m]+=l;edgeBands[m]+=edge[k]?1:0
   if(mask[k]){fg+=l;n++;foregroundBlack+=+(l<15)}
   else{
     count[side]++;ambientClips+=+(l>239)
     weight[side]+=(edge[k]?4:0)+.7*(l/255)**4+(Math.max(r,g,b)-Math.min(r,g,b))/360
   }
 }
 for(let i=0;i<grid.length;i++)grid[i]/=counts[Math.floor(i/3)]||1
 for(let i=0;i<hist.length;i++)hist[i]/=total*3
 const mean=sum/total,spread=Math.sqrt(Math.max(0,sq/total-mean*mean))
 const mirror=unit(1-symmetry/total/(spread*1.24+1))*unit(spread/28)
 const clutter=weight.map((v,i)=>v/Math.max(total*.08,count[i]))
 const horizon=lines.find(l=>Math.abs(l.deg-90)<=12&&l.votes>w*.34&&Math.abs((l.rho-l.a*w/2)/l.b/h-.5)<.39)
 const diagonal=lines.filter(l=>Math.abs(l.deg%90-45)<28&&l.votes>Math.min(w,h)*.22)
 let vp=null
 for(const a of diagonal)for(const b of diagonal){
   const det=a.a*b.b-b.a*a.b
   if(a.a*b.a>=0||Math.abs(det)<.32)continue
   const x=(a.rho*b.b-b.rho*a.b)/det/w,y=(a.a*b.rho-b.a*a.rho)/det/h
   if(x>.1&&x<.9&&y>.1&&y<.9&&!vp)vp={x,y}
 }
 const angle=horizon?horizon.deg-90:0
 return {grid,hist,clutter,mirror,mean,spread,focus:focus/total,bright:bright/total,dark:dark/total,
   foregroundBlack:foregroundBlack/Math.max(n,1),ambientClips:ambientClips/Math.max(1,total-n),color:color.map(v=>v/Math.max(n,1)),light:n?fg/n:mean,diagonal:diagonal.length,vp,angle,
   horizon:horizon?(horizon.rho-horizon.a*w/2)/horizon.b/h:null,
   skyDetail:edgeBands[0]>edgeBands[2]*1.1,layer:Math.abs(bands[0]-bands[2])*3/total}
}
export function difference(a,b){
 if(!a||!b)return 0
 let grid=0,hist=0
 for(let i=0;i<a.grid.length;i++)grid+=Math.abs(a.grid[i]-b.grid[i])
 for(let i=0;i<a.hist.length;i++)hist+=Math.abs(a.hist[i]-b.hist[i])
 return .63*grid/a.grid.length/145+.37*hist/2
}
// 只评价取景后仍可见的背景。避免把未知画外区域当作干净留白。
export function cropScore(a,t){
 const p=a.subject,f=a.scene
 const scale=t.s,tiles=f.grid
 let left=0,right=0,mass=0,border=0,visible=0,near=0,cut=0
 for(let j=0;j<8;j++)for(let i=0;i<12;i++){
   const u=(i+.5)/12,v=(j+.5)/8
   if(u>=p.left&&u<=p.right&&v>=p.top&&v<=p.bottom)continue
   const x=t.x+(u-p.x)*scale,y=t.y+(v-p.y)*scale
   const k=(j*12+i)*3,r=tiles[k],g=tiles[k+1],b=tiles[k+2]
   const l=.299*r+.587*g+.114*b
   const sal=Math.abs(l-f.mean)/255+(Math.max(r,g,b)-Math.min(r,g,b))/390+.45*(l/255)**5
   if(x<0||x>1||y<0||y>1){cut++;continue}
   if(x<.5)left+=sal*(.5-x)
   else right+=sal*(x-.5)
   mass+=sal;visible++
   if(Math.min(x,y,1-x,1-y)<.09)border+=sal
   if(Math.abs(u-p.x)<(p.right-p.left)*.6+.06&&Math.abs(v-p.y)<(p.bottom-p.top)*.6+.07)near+=sal
 }
 const weight=8+Math.min(.4,t.area)*50
 const imbalance=Math.abs(right-left+weight*(t.x-.5))/(mass+weight)
 const edge=(border+near*.4)/Math.max(1,visible)
 const outside=1-(Math.min(1,t.x+scale*(1-p.x))-Math.max(0,t.x-scale*p.x))*(Math.min(1,t.y+scale*(1-p.y))-Math.max(0,t.y-scale*p.y))
 const horizon=f.horizon==null?0:Math.abs(t.y+(f.horizon-p.y)*scale-(f.skyDetail?2/3:1/3))
 return -.31*imbalance-.19*edge-.09*outside-.12*horizon-.025*cut/96
}

export function rank(a,mode=0){
 const p=a.subject,f=a.scene
 const {mirror,clutter,vp,diagonal,horizon,layer}=f
 const gap=clutter[0]-clutter[1],quiet=1-unit(Math.min(...clutter)*2)
 const center=unit(1-Math.abs(p.x-.5)*4)
 const balance=unit(1-Math.abs(gap)*3)
 // 区分真正有结构的左右对称与大片纯色背景，按画面宽高比估计横向留白价值。
 const symmetryEvidence=mirror*(.62+.38*unit(a.lines.length/3))
 const across=unit((a.w/a.h-.7)/1.2)
 const freeSpace=unit(1-(p.right-p.left)*1.25)
 const safeMargins=Math.min(p.left,1-p.right,p.top,1-p.bottom)
 const tight=unit((.07-safeMargins)/.07)
 const size=p.area,wide=unit((p.right-p.left-.36)*2)
 const flat=horizon!=null?1:0
 const scores=[
   .47+.12*flat+.09*(mode===1)+.10*(mode===3)+.06*(1-center),
   .19+.52*symmetryEvidence+.15*center+.09*balance+.06*(mode===4),
   .05+.18*quiet+.31*unit(Math.abs(gap)*3)+.17*unit(1-size*3)+.07*(mode===1)+.25*freeSpace*across*quiet,
   diagonal?.56+.09*(mode===2)+.035*Math.min(diagonal,3):0,
   vp?.82+.06*(mode===2)+.04*mirror:0,
   0,.34+.11*balance+.1*(1-center)+.05*(mode===4),0,
   mode===3&&flat?.39+.37*unit(layer/90):0,
   0,0,.08+.58*unit((size-.15)*2.2)+.11*wide+.09*(mode===4)-.18*tight
 ]
 // 两侧都计算位置代价。留白优先选安静的一侧，常规构图平衡视觉重量。
 if(mode===1&&f.gaze){
   scores[2]+=.29;scores[0]+=.17;scores[1]-=.27
 }
 const rows=scores.map((score,i)=>{
   const options=[-1,1].map(sign=>{
     const dest=placement(a,i,mode,sign)
     const cost=.23*distance(dest,p)+.044*Math.abs(Math.log(dest.s))
     const context=i===2?unit(Math.abs(gap)*5)*(sign*gap<0?.14:-.14):-.10*sign*gap
     const terms=[score,context,-cost,cropScore(a,dest),f.gaze&&[0,2,6].includes(i)?-.27*sign*f.gaze:0];return {sign,terms,value:terms.reduce((a,b)=>a+b,0)}
   }).sort((a,b)=>b.value-a.value)
   return {i,...options[0]}
 })
 return rows.sort((a,b)=>b.value-a.value)
}
export function placement(a,i,mode,sign){
 const p=a.subject,f=a.scene
 const anchor=[1/6,0,.235,.16,.08,0,.118,0,.15,.17,.17,0][i]
 let x=.5+sign*anchor,y=[.5,.5,.5,.5-sign*.16,.57,.5,.48,.44,.68,.68,.5,.5][i]
 if(i===4&&f.vp){x=f.vp.x;y=f.vp.y}
 if(i===0||i===6||i===2){
   y=mode===1?.51:mode===3?(f.skyDetail?.66:.4):p.y<.39?.36:p.y>.61?.64:.5
 }
 const base=[.22,.31,.15,.13,.29][mode]
 const context=unit((f.clutter[0]+f.clutter[1])*.9)
 const desired=i===11?.58:i===2?.115:base*(.83+.48*context)
 let s=Math.max(.62,Math.min(mode===3?1.22:1.65,Math.sqrt(desired/Math.max(.001,p.area))))
 if(Math.abs(s-1)<.135)s=1
 s=Math.min(s,.93/Math.max(.001,p.right-p.left),.93/Math.max(.001,p.bottom-p.top))
 x=Math.min(.965-s*(p.right-p.x),Math.max(x,.035+s*(p.x-p.left)))
 y=Math.min(.965-s*(p.bottom-p.y),Math.max(y,.035+s*(p.y-p.top)))
 return {x,y,s,area:p.area*s*s,style:i,source:p,sign,
   matrix:'translate('+x*a.w+' '+y*a.h+') scale('+s+') translate('+(-p.x*a.w)+' '+(-p.y*a.h)+')'}
}
export function explain(a,i){
 const f=a.scene
 if(f.gaze&&[0,2,6].includes(i))return '人物朝'+(f.gaze===1?'右':'左')+'，在视线前方留出空间'
 const calm=f.clutter[0]<f.clutter[1]?'左':'右'
 return [
 f.horizon!=null?'横向线条明显，兼顾主体和上下空间':'保留主体周围的环境，避免贴边',
 f.mirror>.55?'左右明暗结构接近，保留画面中轴':'主体接近中轴，平衡左右空间',
 Math.abs(f.clutter[0]-f.clutter[1])<.045?'环境简洁，给主体多留一些空间':calm+'侧视觉干扰较少，适合留白','斜向边缘突出，顺着线条安排主体',
 '两组斜线相交，靠近汇聚区域','检查框架是否遮挡主体',
 '在居中和三分之间平衡主体与环境','检查三个视觉重点的关系',
 '上下明暗有差异，保留纵深','沿曲线安排视觉动线','注意重复物体的间距','主体占比较大，突出细节，保留边缘'
 ][i]
}
// 状态机只保存小型描述符。渐进移动与硬切分别处理，不按固定时钟刷新目标。
export class Director{
 constructor(){this.reset()}
 reset(){this.prev=null;this.anchor=null;this.pending=null;this.lost=null;this.until=0;this.changed=0;this.drift=0}
 step(a,now,hold=false,goal=null){
   const p=a.subject,f=a.scene,old=this.prev,base=this.anchor
   const sample={p,f,valid:a.valid}
   const delta=difference(f,old?.f)
   this.drift=delta;this.prev=sample
   if(hold){this.anchor=sample;this.until=0;this.pending=null;this.lost=null;return 'hold'}
   const shift=base&&base.valid&&a.valid?distance(base.p,p):0
   const hue=base?f.color.reduce((v,c,k)=>v+Math.abs(c-base.f.color[k]),0)/3:0
   const drift=difference(f,base?.f)
   const jump=old?.valid&&a.valid&&distance(old.p,p)>.32
   if((jump&&distance(old.p,p)>.44)||delta>.32||(delta>.155&&(jump||hue>48))||(jump&&hue>65)){
     this.anchor=null;this.until=now+270;this.changed++;this.pending=null;this.lost=null
     return 'cut'
   }
   if(this.until>now){if(delta>.13)this.until=now+210;return 'wait'}
   if(!a.valid){
     this.lost??=now
     if(now-this.lost>=470&&base){this.anchor=null;this.pending=null;return 'lost'}
     return 'missing'
   }
   if(this.lost!=null&&now-this.lost>180&&base&&(shift>.15||hue>25||drift>.12)){this.anchor=sample;this.lost=null;this.pending=null;return 'reframe'}
   this.lost=null
   if(!base||!base.valid){this.anchor=sample;this.pending=null;return 'new'}
   const aspect=s=>(s.right-s.left)/Math.max(.001,s.bottom-s.top)
   const shapeShift=Math.abs(Math.log(aspect(p)/Math.max(.001,aspect(base.p))))>.47
   const progressing=goal&&distance(p,goal)+.015<distance(base.p,goal)&&hue<29&&drift<.23&&!shapeShift
   const backgroundFlip=Math.sign(f.clutter[0]-f.clutter[1])!==Math.sign(base.f.clutter[0]-base.f.clutter[1])&&Math.abs(f.clutter[0]-f.clutter[1])>.14
   const vpShift=f.vp&&base.f.vp&&distance(f.vp,base.f.vp)>.14
   const moved=backgroundFlip||vpShift||!progressing&&(shapeShift||drift>.21||Math.abs(p.area-base.p.area)>.23||hue>58||shift>.34||Math.abs(f.mirror-base.f.mirror)>.37||
     Math.abs((f.clutter[0]-f.clutter[1])-(base.f.clutter[0]-base.f.clutter[1]))>.29||
     !!f.vp!==!!base.f.vp||Math.abs((f.horizon??.5)-(base.f.horizon??.5))>.21||!!f.diagonal!==!!base.f.diagonal)
   if(!moved||delta>.12)this.pending=null
   else this.pending??=now
   if(this.pending!=null&&now-this.pending>410){
     this.anchor=sample;this.changed++;this.pending=null;return 'reframe'
   }
   return 'track'
 }
}
export function instruction(a,t,mode,photo=false,wide=true){
 const p=a.subject,f=a.scene
 const turn=(x,y)=>Math.abs(x)>Math.abs(y)?(x>0?'← 镜头向左':'→ 镜头向右'):(y>0?'↑ 抬高镜头':'↓ 压低镜头')
 const landscape=mode===3&&f.horizon!=null
 if(!photo&&Math.abs(f.angle)>=2&&(mode===3||mode===2||!a.valid))
   return (f.angle>0?'↻ 顺时针':'↺ 逆时针')+'转动约 '+Math.abs(f.angle)+'°'
 if(!photo&&wide&&landscape&&(!a.valid||p.area>.36)){
   const dy=(f.skyDetail?2/3:1/3)-f.horizon
   if(Math.abs(dy)>.066)return turn(0,dy)
   return quality(f,false)||''
 }
 if(!a.valid||!t)return '点选要拍的主体'
 const x=t.x-p.x,y=t.y-p.y,ratio=p.area/Math.max(.0001,t.area)
 if(!photo&&Math.min(p.left,p.top,1-p.right,1-p.bottom)<.009&&ratio>1.14)return '退后一些，留出边缘'
 if(ratio>1.25)return photo?'减小取景放大':'退后些，缩小主体'
 if(Math.max(Math.abs(x),Math.abs(y))>.055){
   if(!photo)return turn(x,y)
   return Math.abs(x)>Math.abs(y)?(x>0?'水平滑块向左':'水平滑块向右'):(y>0?'减小垂直取景值':'增大垂直取景值')
 }
 if(ratio<.78)return photo?'放大取景':'靠近一些，突出主体'
 return quality(f,true,mode)||''
}
function quality(f,subject,mode=0){
 if(f.bright>.24&&f.mean>199)return '亮部过多，尝试降低曝光'
 if(f.dark>.36&&f.mean<46)return '画面偏暗，尝试补光'
 if(subject&&mode!==4&&f.light<48&&f.mean-f.light>65&&f.foregroundBlack>.33&&f.ambientClips>.17)return '主体暗部细节少，试试补光'
 if(f.focus<1.35&&f.spread<23)return '细节较弱，检查对焦'
 if(Math.min(...f.clutter)>.49)return '背景较杂，试换机位'
 return ''
}



