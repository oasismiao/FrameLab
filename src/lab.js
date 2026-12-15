import {candidates,applyScores,pick,paintCrop,networks,highlights,lapVariance,exportCSV} from './experiment.js'
import {actionIcon} from './camera.js'
import {defaults,kernel} from './vision.js'
import {explain} from './director.js'
import {localNima} from './aesthetic.js'
export function labPage(main,tools){
 const {canvas,g,pix,scaled,rules,modes,op,slider,job,source,title,initialMode,note,openPhoto,sample}=tools
 const $=id=>main.querySelector('#'+id)
 const names=['输入原图','灰度','高斯平滑','Sobel 梯度','Canny 边缘','Otsu 二值图','主体掩码','霍夫直线','显著性','RGB 直方图','目标位置','推荐裁剪']
 const engines=['传统算法','混合增强','对照实验']
 main.innerHTML=`<section class="lab">
 <div class="labTitle"><div><small>FrameLab　/　05　·　Methods</small><h1>算法实验室</h1></div>
 <div class="row"><button id="cam" class="primary">开启摄像头</button><button id="freeze" disabled>冻结帧</button><button id="files" class="outline">导入图片 / 数据集</button><input hidden id="batch" type="file" multiple accept="image/*"><button id="demo">示例</button></div></div>
 <div class="labInfo"><strong id="inputName"></strong><span id="stat" role="status"></span></div>
 <div class="labBody"><aside>
 <h3>实验设置</h3>
 <label>拍摄场景<select id="scene">${op(modes,initialMode)}</select></label>
 <label>评价方式<select id="engine">${op(engines.map(x=>[x]),0)}</select></label>
 <p id="engineTip">仅运行传统算法。点选过程图可更换主体。</p>
 <div id="alphaRow" hidden>${slider('alpha','模型权重 %',0,50,30)}</div>
 <label>主体分割<select id="method"><option value="auto">自动</option><option value="otsu">Otsu 阈值</option><option value="grow">区域生长</option><option value="cluster">K-means 聚类</option></select></label>
 ${slider('sigma','高斯 σ',.4,3,defaults.sigma,.1)}${slider('lo','Canny 低阈值',1,180,defaults.lo)}${slider('hi','Canny 高阈值',2,255,defaults.hi)}${slider('tol','生长容差',10,155,defaults.tol)}
 <div class="row"><button id="clearSeed">清除选点</button><button id="restoreParams">复位参数</button></div>
 <button id="editLab" class="outline" disabled>将输入送入暗房 →</button><button id="proof" class="primary" disabled>导出过程图 PNG${actionIcon('download')}</button>
 </aside>
 <section class="analysisBoard">
 <div id="process">${names.map((n,i)=>'<button data-panel="'+i+'"><canvas></canvas><span><i>'+String(i+1).padStart(2,'0')+'</i>'+n+'</span></button>').join('')}</div>
 <div id="readings"></div><div class="stepNote"><button id="stepOpen" class="outline" disabled>逐步查看原理${actionIcon('next')}</button><span id="centers"></span></div></section></div>
 <section class="decision"><div class="labSub"><h2>候选取景 <small>Comparison</small></h2><span id="winner"></span></div>
 <div id="compare"></div><p id="formula"></p>
 <details><summary>查看评分依据与计算方式</summary><div id="terms"></div><p>传统分由构图依据、左右干扰、移动成本、画面平衡和视线留白五项相加，限制在 0～100。评分是规则偏好，不是百分制考试分数。NIMA 根据 10 档概率求期望，再将 1～10 映射到 0～100。混合分按设置的权重线性组合。对照模式保持传统排序。最多展示三种不同的画内取景，近似裁剪只保留一项。</p></details>
 </section>
 <section class="dataset"><div class="labSub"><h2>数据集测试 <small>Batch</small></h2><div class="row"><button id="run" class="primary" disabled>批量运行</button><button id="csv" disabled>导出 CSV</button><button id="json" disabled>导出 JSON</button></div></div>
 <p id="batchMsg">多选本地图片或拖入图片。批量分析使用当前设置，每张图自动选主体。单图导出保留手动选点。</p>
 <div id="queue"></div></section>
 <p class="attribution">辅助模型使用 idealo MobileNet NIMA / AVA。<button class="link" id="license">第三方许可</button></p>
 <dialog id="stepsViewer" aria-labelledby="stepLabel"><div class="sheetTitle"><h2 id="stepLabel"></h2><form method="dialog"><button aria-label="关闭步骤">✕</button></form></div><canvas id="stepPhoto"></canvas><p id="principle"></p><div id="stepMeasure"></div><div class="sheetTitle"><button id="prevStep" class="outline">← 上一步</button><button id="nextStep" class="primary">下一步 →</button></div></dialog><dialog id="licenses"><form method="dialog"><button>关闭</button></form><pre></pre></dialog>
 </section>`
 const all=s=>Array.from(main.querySelectorAll(s))
 const panels=all('#process canvas'),ai=localNima()
 let data=[],records=[],single=null,point=tools.initialPoint||null,other=tools.initialSecond||null,gaze=tools.initialGaze||0,still=source,video=document.createElement('video'),stream=null,paused=false,dead=false,rev=0,jobPending=false,again=false,timer=0,running=false,stop=false,latest=null,serial=0,fps=0,lastTick=0,fileID=0,camID=0
 let name=title||'静物示例',index=-1
 const fmt=n=>Number.isFinite(n)?n.toFixed(1):'—'
 if(tools.initialOpts){
   const init=tools.initialOpts
   for(const k of ['sigma','lo','hi','tol'])$('n'+k).textContent=$(k).value=init[k]??defaults[k]
   $('method').value=init.method||'auto'
 }
 function deselect(){point=null;other=null;gaze=0}
 // 将同一帧的 12 张中间结果及其参数拷贝到逐步查看器，避免切步时混入下一帧。
 let pageIndex=0,frozen=null
 const steps=[
   '所有步骤来自同一输入帧。关闭此窗口后可以在原图中点击主体，查看重新分割后的结果。',
   '灰度按 0.299R + 0.587G + 0.114B 计算，保留亮度结构。',
   '归一化高斯核沿水平方向和垂直方向各卷积一次。增大 σ 可以抑制噪声，也会削弱细节。',
   'Sobel 分别估计横纵梯度。亮度越高代表局部灰度变化越明显。',
   '先在梯度方向抑制非极大值，再按高低阈值保留强边缘和与其相连的弱边缘。',
   'Otsu 寻找类间方差最大的阈值。此图展示全局阈值基线，实际选区可能采用其他方法。',
   '对白色前景像素的横纵坐标分别求均值得到质心。主体选错时，可以在输入图上重新点选。',
   '边缘点在角度和距离组成的参数空间中投票。高票直线是透视或水平参考，未必对应真实地平线。',
   '积分图计算中心和周围的亮度差，再加入颜色偏离量。亮色代表局部反差大，不能直接等同于主体。',
   '把三个颜色通道分别统计为 256 档，纵轴按对数缩放，观察暗部和高光密集区。',
   '白线表示当前主体，金色虚线指示推荐位置和大小。目标根据画面线条、背景干扰、构图规则及移动成本生成。',
   '仅用已拍到的像素模拟推荐取景，尽量保留主体边界。真实移机后出现的新景物无法预览。'
 ]
 function displayStep(i){
   if(!frozen)return
   pageIndex=i
   const r=frozen.record,p=r.params,frame=frozen.images[i]
   const enlarged=$('stepPhoto')
   enlarged.width=frame.width;enlarged.height=frame.height;g(enlarged).drawImage(frame,0,0)
   $('stepLabel').textContent=String(i+1).padStart(2,'0')+' / 12　'+names[i]
   $('principle').textContent=steps[i]
   const extra=[
     r.name+' · '+r.width+' × '+r.height+' → '+p.analysis.join(' × '),
     '取值范围 0～255',
     'σ '+p.sigma+' · 一维核 ['+r.kernel.map(n=>n.toFixed(4)).join(', ')+']',
     '梯度幅值在预览中截断到 0～255',
     '低阈值 '+p.lo+'　高阈值 '+p.hi,
     '本帧阈值 '+r.threshold,
     '方法 '+r.method+'　主体占比 '+fmt(100*r.area)+'%',
     '候选直线 '+r.lines+' 条　'+(r.angle==null?'未找到稳定水平线':'水平参考偏角 '+r.angle+'°'),
     '中心邻域 5 × 5　周围半径 '+Math.max(3,Math.round(Math.min(...p.analysis)/9))+' px',
     '红、绿、蓝通道独立统计',
     r.center?'主体质心 '+coords(r.center)+' → 目标 '+coords(r.target):'主体未明确，暂无目标',
     r.choice?r.choice+'　'+r.engine:'没有可用选区，显示完整输入'
   ]
   $('stepMeasure').textContent=extra[i]
   $('prevStep').disabled=i===0;$('nextStep').disabled=i===11
 }
 function coords(value){return '('+value.map(x=>fmt(x*100)+'%').join(', ')+')'}
 function stepOpen(i){
   if(!single||running)return
   frozen={record:single,images:panels.map(pic=>{const c=canvas(pic.width,pic.height);g(c).drawImage(pic,0,0);return c})}
   displayStep(i);$('stepsViewer').showModal()
 }
 $('stepsViewer').onclose=()=>{frozen=null}
 $('prevStep').onclick=()=>displayStep(Math.max(0,pageIndex-1))
 $('nextStep').onclick=()=>displayStep(Math.min(11,pageIndex+1))
 $('stepsViewer').onkeydown=e=>{
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();$(e.key==='ArrowLeft'?'prevStep':'nextStep').click()
   }
 }
 $('stepOpen').onclick=()=>stepOpen(0)
 all('[data-panel]').forEach((b,i)=>b.onclick=e=>{
   if(e.target!==panels[i]||i===9||i===11)stepOpen(i)
 })

 const read=()=>({mode:+$('scene').value,engine:+$('engine').value,weight:$('engine').value==='0'?0:+$('alpha').value/100,opt:{sigma:+$('sigma').value,lo:+$('lo').value,hi:+$('hi').value,tol:+$('tol').value,method:$('method').value}})
 const asCanvas=async file=>{
   const im=await createImageBitmap(file)
   try{const c=scaled(im,Math.min(5000,Math.sqrt(16000000/(im.width*im.height))*Math.max(im.width,im.height)))
     c.original=[im.width,im.height];return c
   }finally{im.close()}
 }
 const stopCam=()=>{
   camID++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;paused=false
   $('cam').textContent='开启摄像头';$('freeze').disabled=true;$('freeze').textContent='冻结帧'
 }
 function draw(i,c,a,values,hot=false){
   const dest=panels[i],ctx=g(dest),w=dest.width=c.width,h=dest.height=c.height
   if(!values){ctx.drawImage(c,0,0);return ctx}
   const image=ctx.createImageData(w,h)
   for(let k=0;k<values.length;k++){
     const v=values[k],j=4*k
     image.data[j]=hot?2*v:v;image.data[j+1]=hot?1.6*v-70:v;image.data[j+2]=hot?96-v*.52:v;image.data[j+3]=255
   }
   ctx.putImageData(image,0,0);return ctx
 }
 function plots(c,a,d,rows,best){
   const {w,h}=a
   for(const [i,v] of [null,a.gray,a.soft,a.grad,a.edge,a.binary,a.mask].entries())draw(i,c,a,v)
   const line=draw(7,c,a)
   for(const l of a.lines){
     const x=l.rho*l.a,y=l.rho*l.b
     line.beginPath();line.moveTo(x-l.b*900,y+l.a*900);line.lineTo(x+l.b*900,y-l.a*900)
     line.strokeStyle='#ffd966';line.lineWidth=2;line.stroke()
   }
   draw(8,c,a,highlights(d,a.gray,w,h),true)
   const hist=draw(9,c,a);hist.fillStyle='#171919';hist.fillRect(0,0,w,h)
   const bins=Array.from({length:3},()=>new Uint32Array(256))
   for(let k=0;k<d.length;k+=4)for(let j=0;j<3;j++)bins[j][d[k+j]]++
   hist.globalCompositeOperation='screen'
   const peak=Math.log1p(Math.max(...bins.flatMap(x=>Array.from(x))))
   bins.forEach((b,j)=>{hist.fillStyle=['#e54948','#30bd80','#4973da'][j];b.forEach((v,k)=>hist.fillRect(k*w/256,h,Math.max(1,w/256),-h*Math.log1p(v)/peak))})
   const goal=draw(10,c,a);draw(11,c,a)
   if(best){
     const path=new Path2D(a.subject.path)
     goal.strokeStyle='#fff';goal.lineWidth=1.6;goal.stroke(path)
     const t=best.t
     goal.translate(t.x*w,t.y*h);goal.scale(t.s,t.s);goal.translate(-a.subject.x*w,-a.subject.y*h)
     goal.strokeStyle='#ffca62';goal.setLineDash([4,3]);goal.lineWidth=2/t.s;goal.stroke(path)
     paintCrop(c,panels[11],best.crop)
   }
   if(point){
     const ctx=g(panels[0]);ctx.beginPath();ctx.arc(point.x*w,point.y*h,6,0,Math.PI*2);ctx.strokeStyle='#ffc84a';ctx.lineWidth=3;ctx.stroke()
   }
 }
 function decision(c,a,rows,best,s,error){
   $('winner').textContent=best?'采用 '+rules[best.i][0]+'　·　'+explain(a,best.i):'请在原图上点选主体'
   $('compare').replaceChildren()
   for(const r of rows){
     const card=document.createElement('article'),pic=canvas(c.width,c.height)
     paintCrop(c,pic,r.crop)
     card.className=r===best?'selected':''
     card.innerHTML='<div><strong>'+rules[r.i][0]+'</strong><span>传统　'+fmt(r.classic)+'</span>'+(s.engine?'<span>NIMA　'+fmt(r.ai)+'</span><span>混合　'+fmt(r.combined)+'</span>':'<span>裁剪 '+fmt(r.crop.size*100)+'%</span>')+'</div>'
     card.prepend(pic);$('compare').append(card)
   }
   $('formula').textContent=error||(!s.engine?'传统模式 · 模型未加载':!best?'未生成候选，不计算模型分':(s.engine===2?'对照实验 · 保留传统首选':'混合增强 · 采用混合首选')+'　传统 '+Math.round(100-100*s.weight)+'% ＋ NIMA '+Math.round(100*s.weight)+'%')
   $('terms').innerHTML=rows.map(r=>'<div><b>'+rules[r.i][0]+'</b>　'+['规则','左右干扰','移动成本','平衡','视线'].map((v,i)=>v+' '+fmt(r.terms[i]*100)).join('　')+'</div>').join('')
 }
 function later(delay=0){
   clearTimeout(timer);if(!dead&&!running)timer=setTimeout(refresh,delay)
 }
 function invalidate(){
   rev++;single=null;records=[];downloads()
   if(data.length)$('batchMsg').textContent='设置或输入已变更，批量运行可生成新记录。'
   if(!running)later()
 }
 function downloads(){
   $('stepOpen').disabled=running||!single
   $('proof').disabled=running||!single
   $('csv').disabled=$('json').disabled=running||(!single&&!records.length)
 }
 async function process(input,label,seed,id,display=true){
   const start=performance.now(),s=read(),c=scaled(input,288),w=c.width,h=c.height,d=pix(c)
   if(other&&seed)s.opt.second=other
   const a=await job({d,w,h,opt:s.opt,mode:s.mode,seed:seed||(s.opt.method==='grow'?{x:.5,y:.5}:null),detail:true})
   if(id!==rev||dead)return
   a.scene.gaze=(s.mode===1?gaze:0)||a.scene.gaze
   const options=candidates(a,s.mode)
   let predictions=null,error=''
   if(s.engine&&options.length){
     $('stat').textContent='本地 NIMA 正在评价候选取景…'
     try{predictions=await ai.run(networks(c,options.concat({crop:{x:0,y:0,size:1}})))}catch(e){error='模型不可用，已保留传统结果。'+e.message.slice(0,100)}
     if(id!==rev||dead)return
   }
   const rows=applyScores(options,predictions,s.weight),best=pick(rows,s.engine===1)
   const [width,height]=input.original||[input.videoWidth||input.width,input.videoHeight||input.height]
   const baseline=predictions?(predictions[options.length].mean-1)*100/9:null
   const record={center:a.valid?[a.subject.x,a.subject.y]:null,target:best?[best.t.x,best.t.y]:null,kernel:kernel(s.opt.sigma),lines:a.lines.length,angle:a.scene.horizon==null?null:a.scene.angle,inputAI:baseline,name:label,width,height,mode:modes[s.mode][0],params:{...s.opt,gaze:a.scene.gaze,seed,analysis:[w,h]},method:a.method,area:a.subject.area,threshold:a.t,sharpness:lapVariance(a.gray,w,h),engine:engines[s.engine],weight:s.weight,
     rows:rows.map(({i,classic,ai,combined,crop,terms,distribution,t})=>({name:rules[i][0],classic,ai,combined,crop,terms,distribution,target:[t.x,t.y,t.s]})),choice:best?rules[best.i][0]:null,status:error||(best?'完成':'主体不明确')}
   if(display){
     plots(c,a,d,rows,best);decision(c,a,rows,best,s,error)
     if(predictions){
       const tr=pick(rows,false),hy=pick(rows,true)
       $('formula').textContent+='　·　原图 NIMA '+fmt(baseline)+'　·　传统首选 '+rules[tr.i][0]+'　·　混合首选 '+rules[hy.i][0]
     }
     const now=performance.now()
     if(stream&&lastTick&&now>lastTick)fps=.6*fps+.4*1000/(now-lastTick)
     lastTick=now
     $('inputName').textContent=label+'　'+width+' × '+height
     $('stat').textContent=(stream?(paused?'已冻结 · ':'分析 '+fmt(fps)+' 帧/秒 · '):'')+w+' × '+h+'　'+Math.round(now-start)+' ms'
     $('readings').textContent='分割 '+a.method+'　·　Otsu '+a.t+'　·　主体 '+fmt(a.subject.area*100)+'%　·　直线 '+a.lines.length+'　·　拉普拉斯方差 '+fmt(record.sharpness)
     $('centers').textContent=record.center?'质心 '+coords(record.center)+' → 目标 '+coords(record.target):'点选输入图以指定主体'
     latest=c;single=record;$('editLab').disabled=running;downloads()
   }
   return record
 }
 async function refresh(){
   if(dead||running)return
   if(jobPending){again=true;return}
   const input=stream&&!paused?video:still
   if(!input)return
   jobPending=true;again=false
   const id=rev
   try{await process(input,name,point,id)}catch(e){if(!dead&&rev===id)$('stat').textContent='分析失败 · '+e.message}
   finally{jobPending=false;if(again||stream&&!paused)later(again?0:75)}
 }
 function apply(){
   const s=read()
   $('alphaRow').hidden=!s.engine
   $('engineTip').textContent=['仅运行传统算法。点选原图可更换主体。','原图仅作参照。按候选的混合分排序。','对比两种排序，最终采用传统方案。'][s.engine]
   if(!s.engine)ai.stop()
   invalidate()
 }
 all('aside select').forEach(el=>el.onchange=apply)
 all('aside input[type=range]').forEach(el=>el.oninput=()=>{
   if(+$('lo').value>=+$('hi').value){
     if(el.id==='lo')$('hi').value=+$('lo').value+1
     else $('lo').value=+$('hi').value-1
   }
   for(const k of ['sigma','lo','hi','tol','alpha'])$('n'+k).textContent=$(k).value
   invalidate()
 })
 $('restoreParams').onclick=()=>{
   for(const key of ['sigma','lo','hi','tol','alpha'])$('n'+key).textContent=$(key).value=key==='alpha'?30:defaults[key]
   $('method').value='auto';deselect();apply()
 }
 $('clearSeed').onclick=()=>{deselect();invalidate()}
 panels.forEach((canvas,i)=>{
   if(i===9||i===11)return
   canvas.onclick=e=>{
     if(running)return
     const rect=canvas.getBoundingClientRect()
     other=null;point={x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}
     invalidate()
   }
 })
 $('cam').onclick=async()=>{
   if(stream){if(!paused)still=scaled(video,1920);stopCam();name='摄像头截帧';invalidate();return}
   const id=++camID;fileID++;$('cam').disabled=true
   try{
     if(!navigator.mediaDevices?.getUserMedia)throw Error('需要独立浏览器或 HTTPS')
     const feed=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}})
     if(dead||id!==camID){feed.getTracks().forEach(t=>t.stop());return}
     video.muted=true;video.playsInline=true;stream=feed;video.srcObject=stream;await video.play()
     if(dead||id!==camID)return
     feed.getVideoTracks()[0].onended=()=>{if(dead||id!==camID)return;stopCam();name='摄像头已断开';still=latest;invalidate()}
     $('cam').textContent='关闭摄像头';$('freeze').disabled=false
     name='本机摄像头';deselect();lastTick=0;fps=0;invalidate()
   }catch(e){if(!dead&&id===camID){stopCam();note('相机不可用，可导入图片 · '+e.message)}}
   finally{if(!dead)$('cam').disabled=false}
 }
 $('freeze').onclick=()=>{
   paused=!paused
   if(paused)still=scaled(video,1920)
   $('freeze').textContent=paused?'恢复实时':'冻结帧';lastTick=0;invalidate()
 }
 $('editLab').onclick=()=>{if(!running)openPhoto(stream&&!paused?scaled(video,4096):still,name,read().mode,point)}
 async function selectFile(i){
   const id=++fileID
   try{
     const photo=await asCanvas(data[i])
     if(dead||id!==fileID||running)return
     stopCam();still=photo;name=data[i].name;deselect();index=i
     all('#queue button').forEach((b,j)=>b.classList.toggle('active',i===j))
     rev++;single=null;downloads();later()
   }catch{if(!dead)note('无法解码，请选择 JPEG、PNG 或 WebP')}
 }
 function accept(files){
   if(running)return
   const list=Array.from(files).filter(f=>/^image\/(jpeg|png|webp|bmp|avif)$/.test(f.type))
   if(!list.length)return note('未找到可用图片')
   records=[];data=list;downloads()
   $('run').disabled=false;$('queue').replaceChildren()
   data.forEach((file,i)=>{
     const b=document.createElement('button')
     b.textContent=(i+1)+'　'+file.name;b.onclick=()=>selectFile(i);$('queue').append(b)
   })
   $('batchMsg').textContent='已选 '+data.length+' 张 · 点击批量运行逐张分析，默认自动选主体。'
   selectFile(0)
 }
 main.ondrop=e=>{e.stopPropagation();e.preventDefault();accept(e.dataTransfer.files)}
 $('files').onclick=()=>$('batch').click()
 $('batch').onchange=e=>{accept(e.target.files);e.target.value=''}
 $('demo').onclick=async()=>{
   const id=++fileID
   const c=await sample()
   if(!dead&&id===fileID){stopCam();still=c;name='静物示例';deselect();invalidate()}
 }
 $('run').onclick=async()=>{
   if(running){stop=true;$('run').textContent='正在停止…';return}
   if(!data.length)return
   fileID++;if(stream)stopCam()
   stop=false;running=true;clearTimeout(timer);const id=++rev
   const controls=all('aside button,aside input,aside select,.labTitle button,#queue button')
   controls.forEach(b=>b.disabled=true);records=[];single=null;downloads();deselect()
   $('run').textContent='停止运行'
   while(jobPending&&!dead)await new Promise(r=>setTimeout(r,30))
   for(let i=0;i<data.length&&!dead&&!stop;i++){
     const file=data[i]
     $('batchMsg').textContent='正在处理 '+(i+1)+' / '+data.length+'　'+file.name
     try{
       const c=await asCanvas(file)
       if(dead)break
       still=c;name=file.name
       const r=await process(c,name,null,id)
       if(!r)break
       records.push(r)
     }catch{records.push({name:file.name,rows:[],status:'解码或处理失败'})}
     if(dead)break
     const row=$('queue').children[i],r=records.at(-1)
     row.textContent=(i+1)+'　'+file.name+'　·　'+(r.choice||r.status)
     await new Promise(r=>setTimeout(r,0))
   }
   if(dead)return
   running=false;controls.forEach(b=>b.disabled=false);$('freeze').disabled=true
   $('run').textContent='批量运行'
   $('batchMsg').textContent='已处理 '+records.length+' / '+data.length+'　·　有效推荐 '+records.filter(r=>r.choice).length+' 张　·　导出本批次全部记录'
   downloads()
 }
 function proof(){
   if(!single)return
   const r=single,board=canvas(1760,1530),ctx=g(board)
   const put=(label,x,y,size,color='#1c1b19',weight=400,max=1630)=>{
     ctx.fillStyle=color;ctx.font=weight+' '+size+'px "FrameLab Song", "Microsoft YaHei", Arial, SimSun, "Songti SC", serif';ctx.fillText(label,x,y,max)
   }
   ctx.fillStyle='#f3f0e8';ctx.fillRect(0,0,board.width,board.height)
   put('FrameLab  /  04',56,56,25,'#71363b',700)
   put('构图分析记录',56,120,47,'#1c1b19',700)
   put(r.name+'    '+r.width+' × '+r.height,480,110,26,'#625e59',400,1180)
   const fit=(pic,x,y,w,h)=>{
     const scale=Math.min(w/pic.width,h/pic.height),u=pic.width*scale,v=pic.height*scale
     ctx.fillStyle='#20201e';ctx.fillRect(x,y,w,h)
     ctx.drawImage(pic,x+(w-u)/2,y+(h-v)/2,u,v)
   }
   panels.forEach((pic,i)=>{
     const x=56+i%4*418,y=155+Math.floor(i/4)*289
     fit(pic,x,y,394,236);put(String(i+1).padStart(2,'0')+'    '+names[i],x,y+269,22)
   })
   put($('readings').textContent,56,1060,23,'#625e59')
   put(r.engine+'    /    '+(r.choice||'暂无可用主体'),56,1128,32,'#71363b',700)
   all('#compare canvas').forEach((pic,i)=>{
     const x=56+i*557,v=r.rows[i]
     fit(pic,x,1160,255,170);put(v.name,x+273,1192,23,'#1c1b19',600)
     put('传统   '+fmt(v.classic),x+273,1235,22)
     if(r.weight||v.ai!=null)put('NIMA   '+fmt(v.ai),x+273,1275,22)
     else put('裁剪 '+fmt(v.crop.size*100)+'%',x+273,1275,22)
     if(v.combined!=null)put('混合   '+fmt(v.combined),x+273,1315,22)
   })
   put('高斯 σ '+r.params.sigma+'    Canny '+r.params.lo+' / '+r.params.hi+'    生长容差 '+r.params.tol+'    模型权重 '+Math.round(100*r.weight)+'%    分析尺寸 '+r.params.analysis.join(' × '),56,1400,23)
   put($('formula').textContent,56,1462,22,'#625e59')
   board.toBlob(b=>{
     if(!b)return note('过程图导出失败')
     const link=document.createElement('a');link.href=URL.createObjectURL(b);link.download='FrameLab-Analysis-'+Date.now()+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),15000)
   })
 }
 $('proof').onclick=proof

 function saveReport(json){
   const result=records.length?records:[single]
   const body=json?JSON.stringify({version:'4.6',model:'idealo NIMA AVA MobileNet 0.07',results:result},null,2):exportCSV(result)
   const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([body],{type:json?'application/json':'text/csv;charset=utf-8'}))
   link.download='FrameLab-'+Date.now()+(json?'.json':'.csv');link.click();setTimeout(()=>URL.revokeObjectURL(link.href),15000)
 }
 $('csv').onclick=()=>saveReport(false);$('json').onclick=()=>saveReport(true)
 $('license').onclick=()=>{$('licenses').querySelector('pre').textContent=document.getElementById('legal')?.textContent||'请查看源码包 vendor 目录的许可文件。';$('licenses').showModal()}
 if(!source)$('demo').click();else later()
 return ()=>{dead=true;rev++;clearTimeout(timer);stopCam();ai.stop();main.ondrop=null}
}
