// 取景决策。所有坐标归一化，场景描述符和测光不依赖某个分割结果。
const unit=x=>Math.max(0,Math.min(1,x))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// 检查线段实际经过的连续边缘。霍夫直线的无限延长线相交不会单独触发推荐。
function structureEvidence(gray,edges,w,h,lines){
 const slants=[]
 for(const l of lines){
   if(Math.abs(l.deg-90)<20||Math.abs(l.a)>.96)continue
   const span=Math.max(w,h),count=36
   let supported=0,runs=0,run=0
   for(let i=0;i<count;i++){
     const y=Math.round((i+.5)*h/count),x=Math.round((l.rho-y*l.b)/l.a)
     let yes=false
     if(x>2&&x<w-3&&y>2&&y<h-3){
       for(let j=-2;j<=2&&!yes;j++)for(let k=-2;k<=2;k++){
         const at=(y+j)*w+x+k
         if(!edges[at])continue
         const u=gray[at+1]-gray[at-1],v=gray[at+w]-gray[at-w]
         if(Math.abs(u*l.a+v*l.b)>.94*Math.hypot(u,v)){yes=true;break}
       }
     }
     supported+=+yes;run=yes?run+1:0;runs=Math.max(runs,run)
   }
   if(runs>=9&&supported>=13&&l.votes>span*.19)slants.push(l)
 }
 // 从画面下部实测两条路缘。每条都需向上连续收敛，并且左右两边的亮度跳变方向相反。
 const rays=[[],[]]
 const probe=(x,y)=>gray[Math.round(y*h)*w+Math.round(x*w)]
 for(const side of [-1,1]){
   const hits=rays[side>0?1:0]
   for(let base=4;base<=96;base+=2)for(let slope=.36;slope<=1.55;slope+=.04){
     const x=base/100,dx=slope*side
     let pos=0,neg=0,near=0,far=0,aligned=0
     for(let j=0;j<20;j++){
       const v=.58+.02*j,u=x+(v-.9)*dx
       if(u<.035||u>.965)continue
       const diff=probe(u+.022,v)-probe(u-.022,v)
       if(Math.abs(diff)<27)continue
       // 路缘附近还需有方向相符的真实梯度，避免把一整片明暗分区当成透视线。
       const at=Math.round(v*h)*w+Math.round(u*w),slopePx=dx*w/h
       for(let k=at-Math.floor(w*.022);k<=at+Math.floor(w*.022);k++){
         const gx=gray[k+1]-gray[k-1],gy=gray[k+w]-gray[k-w]
         if(gx*diff>0&&Math.abs(gx)>12&&Math.abs(gy+slopePx*gx)<Math.abs(gx)*.55){aligned++;break}
       }
       if(diff>0)pos++;else neg++
       if(j<7)far++
       if(j>=14)near++
     }
     const strength=Math.max(pos,neg)
     if(strength>=13&&far>=3&&near>=3&&aligned>=8)hits.push({x,dx,strength,polarity:Math.sign(pos-neg)})
   }
   hits.sort((a,b)=>b.strength-a.strength);hits.length=Math.min(hits.length,40)
 }
 let vp=null
 for(const left of rays[0])for(const right of rays[1]){
   if(left.polarity===right.polarity||right.x-left.x<.28)continue
   const y=.9-(right.x-left.x)/(right.dx-left.dx),x=left.x+left.dx*(y-.9)
   if(y<.23||y>.70||x<.17||x>.83||Math.min(-left.dx,right.dx)<.42*Math.max(-left.dx,right.dx))continue
   let support=0,visible=0
   for(let j=1;j<=14;j++){
     const v=y+(.94-y)*j/14
     const l=x+left.dx*(v-y),r=x+right.dx*(v-y)
     if(l<.04||r>.96)continue
     const inner=probe((l+r)*.5,v),outerL=probe(l-.036,v),outerR=probe(r+.036,v)
     if((inner-outerL)*left.polarity>18&&(inner-outerR)*left.polarity>18)support++
     visible++
   }
   if(visible<10||support<visible*.76)continue
   const quality=support+left.strength+right.strength
   if(quality>=44&&(!vp||quality>vp.quality))vp={x,y,quality,left,right,support,visible}
 }
 let triangle=false
 for(const l of lines)for(const r of lines){
   if(l.a*r.a>=0||Math.abs(l.a)>.96||Math.abs(l.a)<.43||Math.min(l.votes,r.votes)<.36*h)continue
   const det=l.a*r.b-r.a*l.b
   const x=(l.rho*r.b-r.rho*l.b)/det/w,y=(l.a*r.rho-r.a*l.rho)/det/h
   if(y>.03&&y<.465&&x>.18&&x<.82&&Math.abs(l.a+r.a)<.20)triangle=true
 }
 // 重复的窗格等结构应在多个行列上呈现相同间隔。
 function repeated(horizontal){
   const len=horizontal?w:h,span=horizontal?h:w,peaks=[]
   for(let u=3;u<len-3;u++){
     let count=0
     for(let v=1;v<span-1;v++){
       const k=horizontal?v*w+u:u*w+v,step=horizontal?1:w
       if(Math.abs(gray[k+step]-gray[k-step])>33)count++
     }
     if(count>span*.19){
       const prev=peaks.at(-1)
       if(prev&&u-prev.end<.04*len)prev.end=u
       else peaks.push({start:u,end:u})
     }
   }
   if(peaks.length<5||peaks.length>15)return false
   const centers=peaks.map(p=>(p.start+p.end)*.5)
   for(let i=0;i+5<centers.length;i++){
     const d=centers[i+2]-centers[i]
     if(d>len*.12&&[1,2,3].every(j=>Math.abs(centers[i+j+2]-centers[i+j]-d)<len*.03))return true
   }
   return false
 }
 const repeat=repeated(true)||repeated(false)
 return {vp:triangle||repeat?null:vp,triangle:triangle&&!repeat,diagonal:slants.length,repeat}
}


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
 const structure=structureEvidence(y,edge,w,h,lines)
 const angle=horizon?horizon.deg-90:0
 return {grid,hist,clutter,mirror,mean,spread,focus:focus/total,bright:bright/total,dark:dark/total,
   foregroundBlack:foregroundBlack/Math.max(n,1),ambientClips:ambientClips/Math.max(1,total-n),color:color.map(v=>v/Math.max(n,1)),light:n?fg/n:mean,...structure,angle,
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
 const portrait=mode===1||!!f.person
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
 // 结构证据是候选的准入条件。模板库仍可用于手动练习。
 const allowed=new Set([0,1,2,6])
 if(portrait){
   const face=f.person?.kind==='face',body=f.person?.kind==='body'
   scores[0]=.52+.14*(1-center)+.09*body
   scores[1]=.34+.38*center+.07*balance+.07*face
   scores[2]=.17+.17*freeSpace+.19*quiet+.12*body
   scores[6]=.40+.14*balance+.10*face
   scores[11]=.20+.31*unit(size*3)+.22*face-.18*tight
   if(!body&&size>.055)allowed.add(11)
 }else{
   if(diagonal){allowed.add(3);scores[3]+=.06}
   if(vp&&vp.quality>=44){allowed.add(4);scores[4]=.90+.06*(mode===2)}
   if(f.triangle){allowed.add(7);scores[7]=.98}
   if(f.repeat){allowed.add(10);scores[10]=.97}
   if(flat&&layer>42&&mode===3)allowed.add(8)
   if(size>.23||mode===4&&size>.09)allowed.add(11)
   if(!f.repeat&&size<.055&&quiet>.32)scores[2]+=.40
   if(mode===4&&size>.16)scores[11]+=.30
   if(mirror<.42&&center<.53)scores[1]-=.18
 }
 // 两侧都计算位置代价。留白优先选安静的一侧，常规构图平衡视觉重量。
 if(portrait&&f.gaze){
   scores[2]+=.38;scores[0]+=.10;scores[1]-=.27
 }
 const rows=scores.map((score,i)=>{
   const options=[-1,1].map(sign=>{
     const dest=placement(a,i,mode,sign)
     const cost=.23*distance(dest,p)+.044*Math.abs(Math.log(dest.s))
     const context=i===2?unit(Math.abs(gap)*5)*(sign*gap<0?.14:-.14):-.10*sign*gap
     const terms=[score,context,-cost,cropScore(a,dest),f.gaze&&[0,2,6].includes(i)?-.27*sign*f.gaze:0];return {sign,terms,value:terms.reduce((a,b)=>a+b,0)}
   }).sort((a,b)=>b.value-a.value)
   return {i,eligible:allowed.has(i),...options[0]}
 })
 return rows.filter(row=>row.eligible).sort((a,b)=>b.value-a.value)
}
export function placement(a,i,mode,sign){
 const p=a.subject,f=a.scene
 const anchor=[1/6,0,.235,.16,.08,0,.118,0,.15,.17,.17,0][i]
 let x=.5+sign*anchor,y=[.5,.5,.5,.5-sign*.16,.57,.5,.48,.44,.68,.68,.5,.5][i]
 if(i===4&&f.vp){x=f.vp.x;y=f.vp.y}
 if(i===0||i===6||i===2){
   y=mode===1?.51:mode===3?(f.skyDetail?.66:.4):p.y<.39?.36:p.y>.61?.64:.5
 }
 const portrait=f.portrait||mode===1,face=f.person?.kind==='face'
 const base=portrait?(face?.17:f.person?.kind==='body'?.18:.28):[.22,.31,.15,.13,.29][mode]
 const context=unit((f.clutter[0]+f.clutter[1])*.9)
 const desired=portrait?base*([1,.92,.64,1,1,1,1.26,1,1,1,1,2.22][i]):i===11?.58:i===2?.115:base*(.83+.48*context)
 let s=Math.max(.62,Math.min(mode===3?1.22:1.65,Math.sqrt(desired/Math.max(.001,p.area))))
 if(Math.abs(s-1)<.135)s=1
 s=Math.min(s,.93/Math.max(.001,p.right-p.left),.93/Math.max(.001,p.bottom-p.top))
 if(portrait&&[0,1,2,6,11].includes(i)){
   const eye=f.person?.eye??p.top+(p.bottom-p.top)*.27
   const line=i===6?.382:i===11?.40:i===1?.36:1/3
   y=line+(p.y-eye)*s
 }
 x=Math.min(.965-s*(p.right-p.x),Math.max(x,.035+s*(p.x-p.left)))
 y=Math.min(.965-s*(p.bottom-p.y),Math.max(y,.035+s*(p.y-p.top)))
 return {x,y,s,area:p.area*s*s,style:i,source:p,sign,
   matrix:'translate('+x*a.w+' '+y*a.h+') scale('+s+') translate('+(-p.x*a.w)+' '+(-p.y*a.h)+')'}
}
export function explain(a,i){
 const f=a.scene
 if(f.gaze&&[0,2,6].includes(i))return '人物朝'+(f.gaze===1?'右':'左')+'，在视线前方留出空间'
 if(f.portrait){
   if(i===11)return '收紧取景，保留发顶和下巴的空间'
   if(i===2)return '人物放在一侧，另一侧交代环境'
   if(i===0)return f.person?.kind==='body'?'保留脚下空间，用三分线安排人物':'眼线靠近上三分线，给头顶留出空间'
   if(i===6)return '让人物靠近黄金分割线，适当收紧取景'
   if(i===1)return '把人物放在中轴附近，留出头顶空间'
 }
 const calm=f.clutter[0]<f.clutter[1]?'左':'右'
 return [
 f.horizon!=null?'横向线条明显，兼顾主体和上下空间':'保留主体周围的环境，避免贴边',
 f.mirror>.55?'左右明暗结构接近，保留画面中轴':'主体接近中轴，平衡左右空间',
 Math.abs(f.clutter[0]-f.clutter[1])<.045?'环境简洁，给主体多留一些空间':calm+'侧视觉干扰较少，适合留白','斜向边缘突出，顺着线条安排主体',
 '两侧连续边缘向远处收拢，利用汇聚点','检查框架是否遮挡主体',
 '在居中和三分之间平衡主体与环境','两条长斜边向上汇合，保留三角轮廓',
 '上下明暗有差异，保留纵深','沿曲线安排视觉动线','画面有等距重复的边缘，保留排列节奏','主体占比较大，突出细节，保留边缘'
 ][i]
}
// 状态机只保存小型描述符。渐进移动与硬切分别处理，不按固定时钟刷新目标。
// 在取景缩略图上估计背景从参考帧到当前帧的相似变换。
// 相邻帧的分割只用于排除前景，不直接移动目标。优先复用同一参考帧，避免静止时累积漂移。
const identityPose=()=>({a:1,b:0,x:0,y:0})
function project(m,x,y){
 return {x:m.a*x-m.b*y+m.x,y:m.b*x+m.a*y+m.y}
}
function composePose(m,n){
 return {...project(m,n.x,n.y),a:m.a*n.a-m.b*n.b,b:m.b*n.a+m.a*n.b}
}
function grayFrame(data){
 const gray=new Uint8Array(data.length/4)
 for(let i=0;i<gray.length;i++)gray[i]=(data[4*i]*77+data[4*i+1]*150+data[4*i+2]*29)>>8
 return gray
}
function referenceFrame(frame,pixels,pose){
 const {w,h,mask}=frame,edges=[],points=[],p=frame.subject
 const gw=w/8,gh=h/6
 for(let row=0;row<6;row++)for(let col=0;col<8;col++){
   let best=0,key=null,edge=null
   for(let y=Math.max(7,Math.ceil(row*gh));y<Math.min(h-7,(row+1)*gh);y+=2)
   for(let x=Math.max(7,Math.ceil(col*gw));x<Math.min(w-7,(col+1)*gw);x+=2){
     if(frame.valid&&p.area<.32&&x>=w*p.left-6&&x<=w*p.right+6&&y>=h*p.top-6&&y<=h*p.bottom+6)continue
     const k=y*w+x
     if(mask&&(mask[k]||mask[k+5]||mask[k-5]||mask[k-5*w]||mask[k+5*w]||mask[k-4*w-4]||mask[k+4*w+4]||mask[k+4*w-4]||mask[k-4*w+4]))continue
     const gx=pixels[k+2]-pixels[k-2],gy=pixels[k+2*w]-pixels[k-2*w]
     const strength=Math.abs(gx)+Math.abs(gy)
     if(strength>9&&strength>(edge?.strength||0))edge={x,y,k,gx,gy,strength}
     let xx=0,yy=0,xy=0
     for(let j=-2;j<=2;j+=2)for(let i=-2;i<=2;i+=2){
       const n=k+i+j*w,u=pixels[n+1]-pixels[n-1],v=pixels[n+w]-pixels[n-w]
       xx+=u*u;yy+=v*v;xy+=u*v
     }
     const score=(xx*yy-xy*xy)/(xx+yy+1)
     if(score>best&&score>85){best=score;key={x,y,k}}
   }
   if(key)points.push(key)
   if(edge)edges.push(edge)
 }
 return {points,edges,pixels,pose}
}
// 归一化小块的平方误差。亮度整体升降不会改变匹配位置。
function matchScene(ref,pixels,w,h){
 if(!ref||ref.points.length<4)return null
 const pairs=[],offsets=[]
 for(let v=-4;v<=4;v+=2)for(let u=-4;u<=4;u+=2)offsets.push(v*w+u)
 const r=Math.min(24,Math.floor(Math.min(w,h)*.16))
 for(const {x,y,k} of ref.points){
   let cost=Infinity,bx=0,by=0
   const patch=offsets.map(i=>ref.pixels[k+i])
   const mean=patch.reduce((s,n)=>s+n,0)/25
   const variance=patch.reduce((s,n)=>s+(n-mean)**2,0)/25
   if(variance<12)continue
   const search=(x0,y0,radius,step)=>{
    for(let v=y0-radius;v<=y0+radius;v+=step){
     if(y+v<4||y+v>=h-4)continue
     for(let u=x0-radius;u<=x0+radius;u+=step){
       if(x+u<4||x+u>=w-4)continue
       const j=k+v*w+u
       let sum=0,sq=0
       for(let n=0;n<25;n++){const d=patch[n]-pixels[j+offsets[n]];sum+=d;sq+=d*d}
       const error=(sq-sum*sum/25)/25+.018*(u*u+v*v)
       if(error<cost){cost=error;bx=u;by=v}
     }
    }
   }
   // 先在较稀疏的位移网格上搜索，再精确到一个像素。
   search(0,0,r-r%2,2);search(bx,by,2,1)
   if(cost>variance*.25+12&&ref.points.length<22)search(0,0,r,1)
   if(cost<Math.min(650,variance*.42+22))pairs.push({x,y,u:x+bx,v:y+by})
 }
 if(pairs.length<4)return null
 // 从分散的匹配点对提出旋转、缩放与平移假设，用最多一致点重估。
 let best=[],residual=Infinity
 for(let i=0;i<pairs.length;i++)for(let j=0;j<i;j++){
   const p=pairs[i],q=pairs[j],x=q.x-p.x,y=q.y-p.y,u=q.u-p.u,v=q.v-p.v,l=x*x+y*y
   if(l<.045*(w*w+h*h))continue
   const a=(x*u+y*v)/l,b=(x*v-y*u)/l
   if(Math.abs(b)>.24||a<.8||a>1.23)continue
   const tx=p.u-a*p.x+b*p.y,ty=p.v-b*p.x-a*p.y
   let err=0
   const inliers=[]
   for(const s of pairs){
     const d=(a*s.x-b*s.y+tx-s.u)**2+(b*s.x+a*s.y+ty-s.v)**2
     if(d<5){inliers.push(s);err+=d}
   }
   if(inliers.length>best.length||inliers.length===best.length&&err<residual){best=inliers;residual=err}
 }
 if(best.length<Math.max(4,ref.points.length*.20,pairs.length*.45))return null
 const avg=k=>best.reduce((s,p)=>s+p[k],0)/best.length
 const x=avg('x'),y=avg('y'),u=avg('u'),v=avg('v')
 let dot=0,cross=0,norm=0
 for(const p of best){
   const dx=p.x-x,dy=p.y-y
   dot+=dx*(p.u-u)+dy*(p.v-v);cross+=dx*(p.v-v)-dy*(p.u-u);norm+=dx*dx+dy*dy
 }
 const a=dot/norm,b=cross/norm
 return {a,b,x:u-a*x+b*y,y:v-b*x-a*y}
}
// 低角点场景用分散的背景边缘补充平移估计。只有多个区域同时重合才接受。
function edgeShift(ref,pixels,w,h){
 const samples=ref.edges
 if(samples.length<8)return null
 const radius=Math.min(24,Math.floor(Math.min(w,h)*.16))
 let error=Infinity,second=Infinity,dx=0,dy=0
 const scores=[]
 for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
   let cost=0,n=0
   for(const p of samples){
     if(p.x+x<2||p.y+y<2||p.x+x>=w-2||p.y+y>=h-2)continue
     const k=p.k+y*w+x
     const diff=Math.abs(p.gx-pixels[k+2]+pixels[k-2])+Math.abs(p.gy-pixels[k+2*w]+pixels[k-2*w])
     cost+=Math.min(1,diff/p.strength);n++
   }
   const score=n<samples.length*.65?1:cost/n+.00008*(x*x+y*y)
   scores.push(score)
   if(score<error){error=score;dx=x;dy=y}
 }
 if(error>.34)return null
 let i=0
 for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++,i++)
   if(Math.abs(dx-x)>2||Math.abs(dy-y)>2)second=Math.min(second,scores[i])
 return second-error>.085?{a:1,b:0,x:dx,y:dy}:null
}


function viewOverlap(m,w,h){
 let hits=0
 for(let j=0;j<8;j++)for(let i=0;i<10;i++){
   const p=project(m,w*(i+.5)/10,h*(j+.5)/8)
   if(p.x>=0&&p.y>=0&&p.x<w&&p.y<h)hits++
 }
 return hits/80
}
function sceneChange(f,base,texture=false){
 let changed=0,strong=0,struct=0
 const diff=f.mean-base.mean
 for(let i=0;i<f.grid.length;i+=3){
   let raw=0,relative=0
   for(let j=i;j<i+3;j++){
     const d=f.grid[j]-base.grid[j]
     raw+=Math.abs(d);relative+=Math.abs(d-diff)
   }
   if(raw>96)changed++
   if(raw>255)strong++
   if(relative>57)struct++
 }
 const n=f.grid.length/3
 if(texture)return struct/n>.36
 return (changed/n>.58&&struct/n>.4)||(strong/n>.72&&Math.abs(diff)>110)
}
export class Director{
 constructor(){this.reset()}
 reset(){
   this.prev=null;this.anchor=null;this.pending=null;this.drift=0
   this.pose=identityPose();this.ref=null;this.frames=0
 }
 // 保持原轮廓的形状，只按估计出的相机运动投影；不对坐标做屏幕边缘裁切。
 projected(goal,w,h){
   if(!goal)return null
   const m=this.pose,p=project(m,goal.x*w,goal.y*h)
   return {...goal,x:p.x/w,y:p.y/h,area:goal.area*(m.a*m.a+m.b*m.b),
     matrix:'matrix('+[m.a,m.b,-m.b,m.a,m.x,m.y].join(' ')+') '+goal.matrix}
 }
 step(frame,now,data){
   const {w,h,scene:f,valid}=frame
   this.drift=difference(f,this.prev);this.prev=f
   const gray=data?grayFrame(data):null
   if(!this.anchor){
     if(!valid)return 'missing'
     this.anchor=f
     if(gray)this.ref=referenceFrame(frame,gray,this.pose)
     return 'new'
   }
   let move=gray&&this.ref&&matchScene(this.ref,gray,w,h)
   if(!move&&gray&&this.ref)move=edgeShift(this.ref,gray,w,h)
   if(move){
     const m=composePose(move,this.ref.pose)
     const shift=Math.hypot(m.x-this.pose.x,m.y-this.pose.y)+Math.hypot(m.a-this.pose.a,m.b-this.pose.b)*Math.max(w,h)
     if(shift>.72)this.pose=m
     if(Math.hypot(move.x,move.y)>11||Math.abs(move.a-1)>.055||Math.abs(move.b)>.045){
       const next=referenceFrame(frame,gray,m)
       if(next.points.length>=Math.max(6,this.ref.points.length*.5))this.ref=next
     }
   }
   const noOverlap=viewOverlap(this.pose,w,h)<.22
   const textureLost=(this.ref?.points.length>=8||difference(f,this.anchor)>.28)&&f.spread>10&&this.anchor.spread>10&&difference(f,this.anchor)>.19&&sceneChange(f,this.anchor,true)
   const different=noOverlap||(!move&&(sceneChange(f,this.anchor)||textureLost))
   if(!different||this.drift>.12||f.spread<5||f.mean<7||f.mean>249){
     this.pending=null;this.frames=0
   }else{
     this.pending??=now
     if(++this.frames>=4&&now-this.pending>=700){
       this.reset()
       return 'cut'
     }
   }
   return valid?'track':'missing'
 }
}

// 按当前投影位置判断对齐。进入立即生效，离开用较宽的范围和短暂宽限，避免手持时来回提示。
export class ShotReadiness{
 constructor(){this.reset()}
 reset(){this.ready=false;this.awaySince=null;this.goal=null}
 update(frame,goal,projected,now,blocked=false){
   const p=frame.subject,t=projected
   if(!frame.valid||frame.pairLost||blocked||!goal||!t||!p||
      t.x<0||t.x>1||t.y<0||t.y>1||!(p.area>0&&t.area>0)){
     this.reset()
     return false
   }
   if(goal!==this.goal){this.reset();this.goal=goal}
   const offset=Math.max(Math.abs(t.x-p.x),Math.abs(t.y-p.y))
   const size=Math.sqrt(Math.min(p.area,t.area)/Math.max(p.area,t.area))
   if(!this.ready){
     this.ready=offset<=.09&&size>=(offset<=.055 ? .58 : .68)
   }else if(offset<=.14&&size>=.52){
     this.awaySince=null
   }else{
     this.awaySince??=now
     if(now-this.awaySince>=350){this.ready=false;this.awaySince=null}
   }
   return this.ready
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




