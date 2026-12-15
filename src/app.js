import {labPage} from './lab.js'
import {localNima} from './aesthetic.js'
import {candidates,pick,applyScores,networks,bounds} from './experiment.js'
import {Director,explain,instruction} from './director.js'
import {analyze,clamp,defaults,kernel,target,recommend,shape,follow} from './vision.js'
import {autoTone,curve,geometry,looks,controls,grade,initial,processPhoto} from './edit.js'
export function mount(root,sheet,makeWorker,loadCV){
 const $=id=>root.querySelector('#'+id), $$=q=>Array.from(root.querySelectorAll(q))
 const modes=[['自动','Auto','分析主体与线条，选择构图'],['人像','Portrait','关注人物位置与视线留白'],['街拍','Street','寻找街道与建筑的方向'],['风景','Landscape','观察地平线与空间层次'],['静物','Still life','控制物体大小与边缘距离']]
 const rules=[
 ['三分法','Rule of thirds','把主体靠近三分线，让另一侧的环境也参与叙事。'],
 ['中心与对称','Center & symmetry','先让主体居中，再观察两侧的线条与明暗是否平衡。'],
 ['留白','Negative space','在主体一侧留出干净空间。拍人时，试着沿视线方向留白。'],
 ['对角线','Diagonal','让斜向结构穿过画面，沿它安排主体。'],
 ['引导线','Leading lines','找到道路、栏杆或阴影的延伸方向，把主体放在视线汇聚处。'],
 ['框架式','Frame within a frame','把门窗或枝叶作为前景边界，检查四周是否遮挡主体。'],
 ['黄金分割','Golden section','用 0.382 与 0.618 分割画面，给主体略多一点中心空间。'],
 ['三角形','Triangle','让三个视觉重点落在三角形顶点附近，主体靠近上部。'],
 ['前景层次','Layers','用前景承托主体，给中景和远景留出空间。'],
 ['S 形曲线','S-curve','寻找弯曲的小路或河流，沿弧线安排主体。'],
 ['重复与节奏','Rhythm','寻找重复的结构，让主体成为节奏中的变化点。'],
 ['填充画面','Fill the frame','缩小主体周围的留白，突出材质和细节，保留重要边缘。']]
 const names=['首页','拍摄模式','实时取景','构图图鉴','后期暗房','视觉分析','实验室']
 const desc=['','MODE SELECT','LIVE STUDIO','COMPOSITION STUDIES','PHOTO LAB','VISUAL ANALYSIS']
 let page=0,mode=0,style=-1,side=0,src=null,title='',seed=null,o=initial(),history=[],future=[],tab=0
 let opt={...defaults},dest=4,seq=0,disposed=()=>{},worker=null,busy=null,cv=null
 const canvas=(w,h)=>{let c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
 const g=c=>c.getContext('2d',{willReadFrequently:true})
 const scaled=(s,max)=>{let w=s.videoWidth||s.naturalWidth||s.width,h=s.videoHeight||s.naturalHeight||s.height,k=Math.min(1,max/Math.max(w,h));let c=canvas(w*k,h*k);g(c).drawImage(s,0,0,c.width,c.height);return c}
 const pix=c=>g(c).getImageData(0,0,c.width,c.height).data
 const put=(c,r)=>{c.width=r.w;c.height=r.h;g(c).putImageData(new ImageData(new Uint8ClampedArray(r.data),r.w,r.h),0,0)}
 const fmt=v=>Math.round(v*1000)/10+'%'
 const point=(e,c)=>{let r=c.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}}
 const lines=(n=3)=>Array.from({length:n-1},(_,i)=>{let v=(i+1)*100/n;return `M${v} 0V100 M0 ${v}H100`}).join(' ')
 const gridPath=[lines(),'M50 0V100 M0 50H100','M26.5 0V100 M73.5 0V100','M0 100L100 0','M0 100L50 43L100 100 M0 70L50 43L100 70','M12 14H88V86H12Z','M38.2 0V100 M61.8 0V100 M0 38.2H100 M0 61.8H100','M12 82L50 17L88 82Z','M0 32H100 M0 68H100','M70 0C0 34 100 64 28 100',lines(5),'M4 4H96V96H4Z']
 const grid=i=>`<svg class="overlay guides" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${gridPath[i]}"/></svg>`
 const num=i=>String(i+1).padStart(2,'0')
 const picture=i=>`<span class="plate p${i}" role="img" aria-label="${modes[i]?.[0]||'人像'}示例"></span>`
 const go=(p,label,cls='')=>`<button class="${cls}" data-go="${p}">${label}</button>`
 const btn=(id,label,cls='')=>`<button id="${id}" class="${cls}">${label}</button>`
 const op=(list,val)=>list.map((v,i)=>`<option value="${i}" ${i===val?'selected':''}>${v[0]}</option>`).join('')
 const styleSelect=()=>`<select id="style" aria-label="构图策略"><option value="-1">自动推荐</option>${op(rules,style)}</select>`
 const modesList=()=>`<div class="modes">${[1,2,3,4,0].map(i=>`<button data-mode="${i}" class="mode">${i?picture(i):'<span class="auto">⌖<small>AUTO DETECT</small></span>'}<strong>${modes[i][0]}<small>${modes[i][1]}</small></strong><span>${modes[i][2]}</span></button>`).join('')}</div>`
 const note=t=>{const el=$('toast');if(!el)return;el.textContent=t;el.hidden=false;clearTimeout(note.tm);note.tm=setTimeout(()=>el.hidden=true,3600)}
 function stopWorker(){if(worker)worker.terminate();worker=null;if(busy){busy.reject(new Error('已取消'));busy=null}}
 function job(payload){
  const token=seq
  const local=()=>payload.edit?processPhoto(payload):analyze(payload.d,payload.w,payload.h,payload.opt,payload.seed,payload.mode,!!payload.detail)
  if(!worker)try{worker=makeWorker()}catch{}
  if(!worker)return Promise.resolve().then(local)
  return new Promise((resolve,reject)=>{
    busy={reject}
    worker.onmessage=e=>{busy=null;e.data.error?reject(Error(e.data.error)):resolve(e.data)}
    worker.onerror=e=>{e.preventDefault();worker?.terminate();worker=null;busy=null;if(token===seq)try{resolve(local())}catch(e){reject(e)}else reject(Error('已取消'))}
    worker.postMessage(payload)
  })
 }
 let importSeq=0,needsTone=false
 // 草稿仅在用户开启后写入当前浏览器，原图只编码一次。
 let autosave=false,draftTimer,photoBlob,serial=0
 function transact(task){
   return new Promise((resolve,reject)=>{
     const req=indexedDB.open('frameLab20',1)
     req.onupgradeneeded=()=>req.result.createObjectStore('draft')
     req.onerror=()=>reject(req.error)
     req.onsuccess=()=>{
       const db=req.result,tx=db.transaction('draft','readwrite')
       const op=task(tx.objectStore('draft'))
       tx.oncomplete=()=>{db.close();resolve(op.result)}
       tx.onabort=()=>{db.close();reject(tx.error)}
     }
   })
 }
 function storeEdit(delay=450){
   if(!autosave||!src)return
   const key=++serial
   clearTimeout(draftTimer)
   draftTimer=setTimeout(async()=>{
     try{
       photoBlob??=new Promise((resolve,reject)=>src.toBlob(b=>b?resolve(b):reject(Error()),'image/png'))
       const blob=await photoBlob
       if(!autosave||serial!==key)return
       await transact(s=>s.put({blob,o,history,future,title,mode,opt},'current'))
       if($('draftState'))$('draftState').textContent='已保存到此浏览器'
     }catch{if($('draftState'))$('draftState').textContent='保存失败，请导出照片'}
   },delay)
 }
 async function restore(){
   const id=++importSeq
   try{
     const data=await transact(s=>s.get('current'))
     if(!data)return note('这个浏览器中还没有草稿')
     const img=await createImageBitmap(data.blob)
     if(id!==importSeq){img.close();return}
     const c=canvas(img.width,img.height);g(c).drawImage(img,0,0);img.close()
     serial++;clearTimeout(draftTimer);src=c;photoBlob=Promise.resolve(data.blob)
     ;({o,history,future,title,mode,opt}=data)
     seed=o.seed;needsTone=false;autosave=true;tab=0;navigate(4)
   }catch{note('读取失败，请确认此浏览器允许本地存储')}
 }


 function reset(c,name,p,s=null){
  serial++;clearTimeout(draftTimer);autosave=false;photoBlob=null;needsTone=true;src=c;title=name;seed=s;o=initial();o.seed=s;tab=0;history=[];future=[]
  navigate(p)
 }
 const sheetImg=new Image()
 sheetImg.src=sheet
 root.style.setProperty('--plates',`url("${sheet}")`)
 async function sample(i,p){
  const id=++importSeq
  try{
   await sheetImg.decode()
   if(id!==importSeq)return
   const w=Math.floor(sheetImg.naturalWidth/2),c=canvas(w-4,w-4)
   g(c).drawImage(sheetImg,((i-1)%2)*w+2,Math.floor((i-1)/2)*w+2,w-4,w-4,0,0,w-4,w-4)
   mode=i;reset(c,modes[i][0]+'示例',p)
  }catch{note('示例载入失败，可导入本地图片')}
 }
 function upload(p){dest=p;$('file').click()}
 async function readFile(file,p,isShot=false){
  if(!file)return
  let url=URL.createObjectURL(file),img=new Image(),id=++importSeq
  try{
   img.src=url;await img.decode()
   if(id!==importSeq)return
   let max=Math.min(8192,Math.sqrt(16000000/(img.width*img.height))*Math.max(img.width,img.height))
   const c=scaled(img,max)
   reset(c,isShot?'系统相机':file.name,p)
   if(isShot)note('照片已载入 · 可保存原片或调整后导出')
   if(c.width<img.width)note('大图已按设备内存限制缩至 '+c.width+' × '+c.height)
  }catch{note('图片无法读取，请改用 JPEG、PNG 或 WebP')}finally{URL.revokeObjectURL(url)}
 }
 function save(c,type='image/jpeg',quality=.95){
  c.toBlob(b=>{
   if(!b)return note('导出失败，请尝试较小的图像')
   let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='FrameLab-'+Date.now()+(type==='image/png'?'.png':'.jpg');a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),45000)
  },type,quality)
 }
 const header=()=>`<header><button data-go="0" class="logo">FrameLab<span>.</span></button><nav>${names.map((n,i)=>go(i,n,i===page?'active':'')).join('')}</nav><button class="upload primary" data-file="4">＋ 导入照片</button></header>`
 const intro=(i,txt)=>`<div class="intro"><div><small>FrameLab &nbsp; / &nbsp; ${num(i-1)}</small><h1>${desc[i]}</h1></div><p>${txt}</p></div>`
 function home(){
  return `<section class="hero"><div class="story"><small><b class="red">●</b> &nbsp; Edition 3.0　 /　摄影构图工作室</small><h1>The Art of<br><span>Composition</span></h1><h2>让每一次取景，都有迹可循。</h2><p>观察光线、线条与留白，跟随提示调整镜头。<br>换景自动更新构图，拍下后再精调光色。</p><div class="row"><button class="primary" data-live="on">开启相机　↗</button><button class="outline" data-file="4">导入照片</button><button data-go="6" class="link">构图实验室 ↗</button></div><p class="openInfo" id="envHint" hidden></p><button data-sample="4" data-next="2" class="link">无需相机 · 试试构图指导　→</button> <button class="link" id="restore">打开本地草稿</button></div>
   <button class="cover" data-sample="1" data-next="4">${picture(1)}<span class="caption"><small>Plate 01 &nbsp; / &nbsp; Portrait</small>自然光人像 · 试调这张照片 ↗</span></button></section>
   <div class="sectionTitle"><h2>拍摄模式 <small>Photography modes</small></h2>${go(1,'全部模式 →')}</div>${modesList()}
   <div class="spread"><div><small>Composition studies · 12</small><h2>Visual Order &amp;<br><i>Spatial Rhythm</i></h2>${go(3,'浏览构图图鉴　→','link')}</div>${[0,2,4].map((r,i)=>`<button data-study="${r}"><span class="frame">${picture([1,3,2][i])}${grid(r)}</span><small>${num(r)}　${rules[r][0]}</small></button>`).join('')}</div>`
 }
 function studies(){
  return intro(3,'选择一种构图，将参考线带到取景器。复杂的空间关系需要你结合现场判断。')+`<div class="gallery">${rules.map(([n,en,t],i)=>`<article><div class="frame">${picture([1,4,3,2,2,1,3,4,3,2,2,4][i])}${grid(i)}</div><small>${num(i)} · ${en}</small><h3>${n}</h3><p>${t}</p><button class="link" data-study="${i}">${[5,7,8,9,10].includes(i)?'使用参考模板':'应用到取景'} →</button></article>`).join('')}</div>`
 }
 const empty=p=>`<div class="empty"><h2>${p===5?'选择要分析的照片':'选择一张照片'}</h2><div class="row"><button class="primary" data-file="${p}">导入照片</button>${go(2,'实时拍摄','outline')}</div><p>也可以从示例开始</p><div class="sampleBar">${[1,2,3,4].map(i=>`<button data-sample="${i}" data-next="${p}">${picture(i)}${modes[i][0]}</button>`).join('')}</div></div>`
 function navigate(p){
  disposed();disposed=()=>{};stopWorker();seq++;importSeq++;page=p
  root.className='fl page'+p
  root.innerHTML=header()+`<main id="main"></main><footer><b>FrameLab.</b><span>本地处理 · 照片不上传</span><small>Edition 3.0</small></footer><input type="file" accept="image/*" id="file" hidden><div role="status" id="toast" hidden></div>`
  const main=$('main')
  if(p===0){
    main.innerHTML=home();$('restore').onclick=restore
    if(window.top!==window.self||!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
     $('envHint').textContent='预览环境可能限制相机。请下载 ZIP 并解压，在独立浏览器打开 index.html，或使用 HTTPS 网站。'
     $('envHint').hidden=false
    }
  }
  if(p===1)main.innerHTML=intro(1,'选择适合当前场景的模式，系统会调整主体占比和构图推荐。')+modesList()+`<p class="quiet">相机需要授权。你也可以在取景器内载入示例或已有照片。</p>`
  if(p===2)live(main)
  if(p===3)main.innerHTML=studies()
  if(p===6)disposed=labPage(main,{canvas,g,pix,scaled,rules,modes,op,slider,job,source:src,title,initialMode:mode,note,
    openPhoto(c,name,m,pt){mode=m;reset(c,name,4,pt)},
    async sample(){
      await sheetImg.decode()
      const w=Math.floor(sheetImg.naturalWidth/2),c=canvas(w-4,w-4)
      g(c).drawImage(sheetImg,w+2,w+2,w-4,w-4,0,0,w-4,w-4)
      return c
    }})
  if(p===4||p===5){
   if(!src)main.innerHTML=intro(p,'支持 JPEG、PNG、WebP。所有处理均在此设备完成。')+empty(p)
   else if(p===4)editor(main);else analysis(main)
  }
  $('file').onchange=e=>{readFile(e.target.files?.[0],dest);e.target.value=''}
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{e.preventDefault();readFile(e.dataTransfer.files[0],page===5?5:page===2?2:4)}
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||!root.contains(b))return
    const d=b.dataset
    if(d.live){navigate(2);$('start').click();return}
    if(d.go!=null)navigate(+d.go)
    if(d.file!=null)upload(+d.file)
    if(d.sample!=null)sample(+d.sample,+d.next)
    if(d.mode!=null){mode=+d.mode;style=-1;side=0;navigate(2);$('start')?.click()}
    if(d.study!=null){style=+d.study;side=0;navigate(2)}
  }
  window.scrollTo?.(0,0)
 }
 function overlays(a,t,show=true){
   const {w,h,subject:p}=a
   const rule=t?.style??(style<0?recommend(a,mode)[0]:style)
   return (show?grid(rule):'')+`<svg class="overlay shapes" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${a.valid?`<path d="${p.path}" class="current"/>${t?`<path class="goal" d="${t.source.path}" transform="${t.matrix}"/>`:''}`:''}</svg>`
 }
 function params(){
  return `<label>分割方法<select id="algo">${[['自动','auto'],['Otsu 阈值','otsu'],['种子区域生长','grow'],['K-means 聚类','cluster']].map(([t,k])=>`<option value="${k}" ${opt.method===k?'selected':''}>${t}</option>`).join('')}</select></label>`+
   slider('tol','生长容差',10,155,opt.tol,1)
 }
 function slider(k,name,min,max,v,step=1){
  return `<label class="range"><span>${name}</span><output id="n${k}">${+Number(v).toFixed(2)}</output><input aria-label="${name}" id="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"></label>`
 }
 function bindParams(refresh){
  $('algo').onchange=e=>{opt.method=e.target.value;refresh()}
  for(const k of ['tol','sigma','lo','hi'])if($(k))$(k).oninput=e=>{
    opt[k]=+e.target.value
    if(opt.lo>=opt.hi){if(k==='lo')opt.hi=opt.lo+1;else opt.lo=opt.hi-1}
    for(const i of ['tol','sigma','lo','hi'])if($(i)){$(i).value=opt[i];$('n'+i).textContent=opt[i]}
    refresh()
  }
 }
 function actualSeed(s){return s||(opt.method==='grow'?{x:.5,y:.5}:null)}
 function inspect(s,pt,detail=true,max=320){
  const c=scaled(s,max)
  return analyze(pix(c),c.width,c.height,opt,actualSeed(pt),mode,detail)
 }

function live(main){
 main.innerHTML=`<div class="studio"><div class="studioTop"><small>Live Studio</small><select id="modePick" aria-label="拍摄模式">${op(modes,mode)}</select>${btn('start','开启相机','primary')}${btn('flip','切换镜头')}<select id="lookDir" aria-label="人物朝向" hidden><option value="0">朝向未指定</option><option value="-1">人物朝左</option><option value="1">人物朝右</option></select>${btn('gridToggle','辅助线 ✓')}<button data-file="2">载入图片</button></div>
 <div class="stage"><div id="screen"><video muted autoplay playsinline webkit-playsinline id="video" hidden></video><canvas id="still" hidden></canvas><div id="marks"></div></div><div id="welcome"><h2 id="cameraHeading">实时取景</h2><p id="cameraNote">允许相机访问，或先用静物示例练习构图。</p><div class="row">${btn('enable','启用摄像头','primary')}<button id="native" class="outline">系统拍摄 / 选图</button><button id="resume" hidden>返回原图</button></div></div><div id="cue" hidden></div><div class="legend" id="legend" hidden><span>━━ 实际主体</span>　<span>┄┄ 目标位置</span></div></div>
 <input type="file" id="takeFile" accept="image/*" capture="environment" hidden><div role="status" id="sourceState">点击开启相机。电脑使用系统拍摄入口时将打开文件选择器。</div>
 <div class="shoot"><div><small id="liveLabel">选择构图</small><div class="row">${styleSelect()}${btn('mirror','留白换侧')}</div></div><button id="shutter" aria-label="开启相机">开启</button><div><small>当前建议</small><div id="advice" role="status">点选画面中的主体</div></div></div>
 <section id="coach" hidden><div><small id="phase"></small><strong id="reason"></strong></div><div id="plans" aria-label="候选取景预览"></div></section><div class="row utilities"><label id="fullRes" hidden><input id="hq" type="checkbox"> 高清拍照</label>${btn("holdAim","锁定构图","outline")}${btn('system','系统拍摄 / 选图')}${btn('relock','重新推荐')}${btn('unseed','自动选主体')}${btn('pair','添加第二主体')}${btn('alt','备选方案')}${btn('analyseLive','分析当前帧')}<button data-sample="4" data-next="2">静物示例</button></div>
 <div class="modelBar"><select id="liveEngine" aria-label="评价方式"><option value="0">传统算法</option><option value="1">混合增强</option><option value="2">对照实验</option></select><span id="modelState">传统算法独立运行 · 不加载模型</span><button data-go="6" class="link">构图实验室 ↗</button></div>
 <div id="pan" hidden><p>照片练习 · 调整取景后按快门。实拍时换景会自动更新目标。</p>${slider('z','放大',1,2.6,1,.01)}${slider('px','水平',0,1,.5,.01)}${slider('py','垂直',0,1,.5,.01)}</div>
 <details><summary>主体分割与构图说明</summary><div class="row">${params()}</div><p id="why">自动结合亮度与边界色差。点击可用颜色区域生长，复杂背景可切换聚类。若主体丢失，请点选或重新推荐。</p></details></div>`
 const screen=$('screen'),video=$('video'),still=$('still'),welcome=$('welcome')
  const director=new Director(),nima=localNima()
 let result=null,waitingAI=false,round=0
 function resetModel(){
   round++;result=null;waitingAI=false
   $('modelState').textContent=+$('liveEngine').value?'等待稳定主体':'传统算法独立运行 · 不加载模型'
 }
 $('liveEngine').onchange=()=>{nima.stop();style=-1;side=0;$('style').value=-1;refresh()}
 function assess(c,a,base){
   const engine=+$('liveEngine').value
   if(!engine||result||waitingAI||nima.busy||hold||style>=0||!a.valid||!base)return
   const id=round,rows=candidates(a,mode)
   waitingAI=true;$('modelState').textContent='本地 NIMA 评分中，传统指导继续运行'
   nima.run(networks(c,rows)).then(out=>{
     if(dead||round!==id||base!==aim||hold||style>=0)return
     const scored=applyScores(rows,out),winner=pick(scored,engine===1)
     result={scored,winner,engine}
     const fmt=v=>v.toFixed(1)
     $('modelState').textContent=(engine===1?'混合首选 ':'传统首选 ')+rules[winner.i][0]+' · 传统 / NIMA / 混合　'+scored.map(r=>rules[r.i][0]+' '+[r.classic,r.ai,r.combined].map(fmt).join(' / ')).join('　')
     if(engine===1&&winner.i!==base.style){
       aim=null;stableSince=0;streak=0;planKey=''
     }
     schedule()
   }).catch(()=>{if(!dead&&id===round){result={};$('modelState').textContent='模型不可用，本次沿用传统方案'}})
     .finally(()=>{if(id===round)waitingAI=false;else if(!dead&&!stream)schedule()})
 }
 $('lookDir').hidden=mode!==1
 $('lookDir').onchange=()=>{side=0;style=-1;$('style').value=-1;refresh()}
 let hold=false,options=[],planKey='',stableSince=0,second=null,adding=false,previewAt=0,wideGuide=false
 function pairOff(){second=null;adding=false;$('pair').textContent='添加第二主体'}
 function release(){hold=false;$('holdAim').textContent='锁定构图';$('holdAim').setAttribute('aria-pressed','false')}
 function resetUI(){
   resetModel()
   $('cue').hidden=$('coach').hidden=true;$('shutter').classList.remove('ready')
   $('liveLabel').textContent='观察画面';$('advice').textContent='正在分析…'
   planKey='';options=[];stableSince=0
 }
 function drop(){
   pairOff()
   aim=null;streak=0;previous=null;mark=null;stableSince=0
   if(style<0)side=0
   $('marks').innerHTML='';$('shutter').classList.remove('ready')
 }
 function cue(text,ready=false){
   $('cue').hidden=false
   for(const el of [$('advice'),$('cue')])if(el.textContent!==text)el.textContent=text
   $('shutter').classList.toggle('ready',ready)
   $('cue').classList.toggle('good',ready)
 }

 let stream=null,facing='environment',timer=0,current=null,aim=null,last=null,show=true,streak=0,dead=false,running=false,rev=0,request=0
 let connecting=false,mark=seed,zoom=1,dx=.5,dy=.5,previous=null
 function stop(){
  stopTracks(stream)
  stream=null;video.srcObject=null;video.hidden=true;clearTimeout(timer)
 }
 const leave=()=>{dead=true;request++;nima.stop();stop()}
 const hidden=()=>{if(!dead&&(stream||connecting))close()}
 window.addEventListener('pagehide',hidden)
 disposed=()=>{leave();window.removeEventListener('pagehide',hidden)}
 function clear(){
  aim=last=previous=null;streak=0;rev++;$('marks').innerHTML='';director.reset();release();resetUI()
 }
 function redraw(){
  if(!last)return
  if(wideGuide){
    $('marks').innerHTML=show?grid(0):''
    return
  }
  let t=aim
  if(stream&&aim&&last.valid&&!hold){
    const p=last.subject,s=Math.min(Math.sqrt(aim.area/p.area),.95/(p.right-p.left),.95/(p.bottom-p.top))
    t={...aim,source:p,matrix:'translate('+aim.x*last.w+' '+aim.y*last.h+') scale('+s+') translate('+(-p.x*last.w)+' '+(-p.y*last.h)+')'}
  }
  $('marks').innerHTML=overlays(last,t,show)
 }
 function layout(s){
  let w=s.videoWidth||s.width,h=s.videoHeight||s.height
  screen.style.aspectRatio=w+'/'+h
  screen.style.width='min(100%, calc(var(--vh) * '+w/h+'))'
  welcome.hidden=true;$('legend').hidden=false;$('shutter').disabled=false
 }
 function frame(max){
   if(current===video)return scaled(video,max)
   const c=scaled(src,max),w=src.width/zoom,h=src.height/zoom
   g(c).drawImage(src,(src.width-w)*dx,(src.height-h)*dy,w,h,0,0,c.width,c.height)
   return c
 }
 function schedule(delay=0){clearTimeout(timer);if(!dead&&current)timer=setTimeout(tick,delay)}
 async function tick(){
  if(!current||dead)return
  if(running){schedule(40);return}
  running=true
  const v=rev
  try{
   if(current===video&&video.readyState<2){schedule(100);return}
   const c=frame(288),d=pix(c),w=c.width,h=c.height
   if(current===video&&previous){
     if(mark)mark=follow(previous,d,w,h,mark)
     if(second)second=follow(previous,d,w,h,second)
   }
   previous=d
   const a=await job({d,w,h,opt:{...opt,second},seed:actualSeed(mark),mode})
   if(dead||v!==rev)return
   if(last&&(last.w!==w||last.h!==h)){clear();pairOff();mark=null;showLive(current);return}
   if(stream&&last?.valid&&a.valid&&a.w===last.w&&a.h===last.h){
     // 只平滑近邻帧边缘，不为丢失的主体生造轮廓
     const p=last.subject,r=a.subject
     if(Math.hypot(p.x-r.x,p.y-r.y)<.005&&Math.abs(r.area-p.area)<.005){
       let diff=0
       for(let i=0;i<a.mask.length;i++)if(a.mask[i]!==last.mask[i])diff++
       if(diff/a.mask.length<.003){a.subject=p;a.mask=last.mask}
     }
   }
   a.scene.gaze=mode===1?+$('lookDir').value:0
   const now=performance.now()
   const phase=stream?director.step(a,now,hold,aim):'still'
   const motion=last&&a.valid&&last.valid?Math.hypot(last.subject.x-a.subject.x,last.subject.y-a.subject.y):0
   last=a
   if(phase==='cut'||phase==='wait'||phase==='lost'){
     drop();resetUI()
     cue(phase==='lost'?'主体离开，重新寻找':'换景中，稍停一下')
     return
   }
   if(phase==='reframe'||phase==='new'&&!hold){
     resetModel()
     aim=null;streak=0;stableSince=0
     if(style<0)side=0
   }
   const list=aim&&options.length?options:recommend(a,mode),idx=style<0?(result?.winner?.i??list[0]):style
   const wide=!!stream&&mode===3&&a.scene.horizon!=null&&(!a.valid||a.subject.area>.36)&&!mark&&!hold&&style<0
   if(wide&&!wideGuide)resetModel();wideGuide=wide; if(wide)aim=null
   if(a.valid&&!aim&&!wide){
     aim=target(a,idx,mode,side);options=list.slice(0,3)
     aim.reason=second&&!a.pairLost?'按两处选区的整体范围安排取景':style<0?explain(a,idx):rules[idx][2]

     if(!stream){
       // 已有照片没有画面外像素。在可通过裁剪达到的位置锁定引导线。
       const p=a.subject,box=bounds(p,aim)
       const scale=aim.s=1/box.size
       aim.x=(p.x-box.x)*scale;aim.y=(p.y-box.y)*scale
       aim.area=p.area*scale*scale
       aim.matrix='translate('+aim.x*w+' '+aim.y*h+') scale('+scale+') translate('+(-p.x*w)+' '+(-p.y*h)+')'
     }
   }
   if(style<0)assess(c,a,aim)
   else if(+$('liveEngine').value)$('modelState').textContent='已手选策略，选择自动推荐后恢复评分'
   const key=wide?0:(aim?.style??idx)
   const f=a.scene
   const canGuide=wide||a.valid&&!!aim
   const readyText=stream?'✓ 保持机位，可以拍摄':'✓ 可以取景'
   let tip=instruction(a,aim,mode,!stream,wide)
   if(a.pairLost)tip='第二主体不清晰，请重新点选'
   if(!wide&&!a.valid)tip='未找到主体，请点选'
   if(!stream&&zoom===1&&/滑块|垂直取景值/.test(tip))tip='先放大取景'
   if(!tip&&waitingAI&&+$('liveEngine').value===1)tip='保持机位，比较候选'
   if(!tip&&stream&&(motion>.035||director.drift>.09||director.pending!=null))tip='稍停一下，稳住镜头'
   if(!tip&&canGuide){stableSince||=now;streak++}else{stableSince=0;streak=0}
   const ready=!!stableSince&&(!stream||now-stableSince>330&&streak>=3)
   cue(ready?readyText:tip||'保持稳定',ready)
   $('liveLabel').textContent=wide?'地平线 · 推荐':!canGuide?'观察画面':rules[key][0]+(hold?' · 锁定':style<0?' · 推荐':' · 已选')
   $('coach').hidden=false
   $('phase').textContent=hold?'手动锁定':!stream?'照片练习':!canGuide?'寻找主体':ready?'建议拍摄':'动态指导'
   $('reason').textContent=wide?(f.skyDetail?'上方细节丰富，地平线靠下':'下方细节丰富，地平线靠上'):!canGuide?'点选主体可减少自动选区跳动':aim.reason
   $('why').textContent=(a.valid?'主体占比 '+fmt(a.subject.area)+' · ':'')+'左右明暗相似度 '+fmt(f.mirror)+' · 高亮占比 '+fmt(f.bright)+(f.horizon!=null?' · 水平候选偏角 '+f.angle+'°':'')+'。实线为当前边界，虚线为目标参考。'
   const menu=canGuide&&!wide?[key,...options.filter(i=>i!==key)].slice(0,3):[]
   const nextKey=menu.join(',')+'|'+style
   if(nextKey!==planKey){
     planKey=nextKey
     $('plans').innerHTML=menu.map((i,j)=>'<button data-plan="'+i+'" class="'+(j?'':'chosen')+'"><canvas width="126" height="84"></canvas>'+rules[i][0]+'</button>').join('')
   }

   if(now-previewAt>450||!stream||$('plans').firstElementChild?.title===''){
     previewAt=now
     for(const b of $$('#plans button')){
       const plan=+b.dataset.plan,t=plan===key?aim:target(a,plan,mode,side)
       const mini=b.querySelector('canvas'),ctx=g(mini)
       const box=bounds(a.subject,t)
       mini.width=Math.round(84*w/h);ctx.drawImage(c,box.x*w,box.y*h,w*box.size,h*box.size,0,0,mini.width,84)
       b.title='画内裁剪示意 · '+explain(a,plan)
     }
   }
   redraw()
  }catch(e){if(!dead){drop();resetUI();cue('暂时无法分析，请重新选择主体')}}
  finally{running=false;if(!dead&&stream)schedule(24)}
 }
 function refresh(){clear();schedule()}
 function stillView(){
   stop();current=still;still.hidden=false;$('pan').hidden=false
   const c=frame(1400);still.width=c.width;still.height=c.height;g(still).drawImage(c,0,0)
   showLive(still);schedule()
 }
function cameraSupport(){
 const policy=document.permissionsPolicy||document.featurePolicy
 if(!window.isSecureContext)return '当前页面不是安全地址。请用 HTTPS 打开已部署的网站，或在电脑上用本机启动器。'
 if(policy?.allowsFeature&&!policy.allowsFeature('camera'))return '当前预览或网站策略禁止摄像头。请下载网页后，用独立浏览器打开，或访问 FrameLab 的 HTTPS 地址。'
 if(!navigator.mediaDevices?.getUserMedia)return '当前浏览器没有提供实时相机接口。请切换到独立浏览器，或使用系统拍摄。'
 return ''
}
function why(e){
 const msg={
  NotAllowedError:'未取得相机权限。请在浏览器地址栏的网站设置里允许摄像头，并检查系统的相机权限。内嵌预览请改用独立浏览器。',
  SecurityError:'浏览器禁止当前网页访问相机。请在独立浏览器中打开 HTTPS 网站。',
  NotFoundError:'没有找到可用摄像头。请检查相机连接，或选择手机系统拍摄。',
  NotReadableError:'相机无法读取。请关闭可能占用镜头的程序，检查镜头开关和系统权限后重试。',
  AbortError:'摄像头启动中断，请重新连接相机。',
  OverconstrainedError:'设备不支持请求的拍摄参数，请更换镜头。'
 }
 return msg[e.name]||e.message||'相机启动失败，请重新连接设备。'
}
function setStatus(text,alert=false){
 const info=$('sourceState')
 info.textContent=text
 info.classList.toggle('warning',alert)
}
function waiting(text,heading='开启实时相机'){
 welcome.hidden=false
 $('cameraHeading').textContent=heading
 $('cameraNote').textContent=text
 $('legend').hidden=true
 $('shutter').disabled=false
 $('shutter').textContent='开启'
 $('shutter').setAttribute('aria-label','开启相机')
 $('start').textContent='开启相机'
 $('enable').textContent='启用摄像头'
 $('advice').textContent='拍照前请允许相机访问'
 $('flip').disabled=true
}
function stopTracks(s){
 for(const t of s?.getTracks()||[]){t.onended=null;t.stop()}
}
function showLive(s){
 layout(s)
 const liveNow=s===video
 $('fullRes').hidden=!liveNow||!window.ImageCapture||!window.ImageCapture.prototype.takePhoto
 if($('fullRes').hidden)$('hq').checked=false
 $('shutter').textContent=liveNow?'拍照':'取景'
 $('shutter').setAttribute('aria-label',liveNow?'拍照':'使用取景结果')
 $('flip').disabled=!liveNow
 $('start').textContent=liveNow?'关闭相机':'开启相机'
 setStatus(liveNow?'● 实时相机　'+video.videoWidth+' × '+video.videoHeight+'　·　点画面选主体，按「拍照」进入暗房':'照片练习　·　当前显示静态照片。要实拍，请点「开启相机」。')
}
function failure(msg){
 stream=null;current=null;clear();video.srcObject=null;video.hidden=true;still.hidden=true
 $('pan').hidden=true
 waiting(msg,'相机尚未开启')
 $('enable').textContent='重试相机'
 $('advice').textContent='也可以直接导入照片'
 $('resume').hidden=!src
 setStatus('无法实时取景 · 请按画面提示处理',true)
}
async function start(){
 if(connecting||dead)return
 const key=++request
 stop();current=null;clear()
 $('pan').hidden=true;still.hidden=true
 const message=cameraSupport()
 if(message){failure(message);return}
 connecting=true
 waiting('请在浏览器弹窗中允许使用摄像头。不会请求麦克风权限。','正在连接摄像头')
 $('start').textContent='取消连接';$('enable').textContent='取消连接'
 $('shutter').disabled=true;$('shutter').textContent='等待'
 setStatus('等待授权和首帧画面…')
 let s=null,alarm=0
 try{
   const valid=()=>!dead&&key===request
   async function acquire(){
     let feed
     try{
      feed=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:3840},height:{ideal:2160}}})
     }catch(err){
      if(!valid()||!['OverconstrainedError','NotFoundError','TypeError'].includes(err.name))throw err
      feed=await navigator.mediaDevices.getUserMedia({audio:false,video:true})
     }
     if(!valid()){stopTracks(feed);return}
     s=feed
     stream=feed
     video.srcObject=feed
     video.muted=true;video.playsInline=true;video.hidden=false
     await video.play()
     if(!valid())return
     let expires=Date.now()+6000
     while(valid()&&(video.readyState<2||video.videoWidth<16||video.videoHeight<16)){
       if(Date.now()>expires)throw Error('相机已连接，但没有返回可拍摄的画面。请检查设备或换用系统拍摄。')
       await new Promise(r=>setTimeout(r,70))
     }
   }
   await Promise.race([acquire(),new Promise((_,fail)=>{alarm=setTimeout(()=>fail(Error('等待相机超时。请检查浏览器权限提示，或改用系统拍摄。')),18000)})])
   if(!valid()){stopTracks(s);return}
   if(!s?.getVideoTracks().some(t=>t.readyState==='live'))throw Error('摄像头连接已结束，请重试。')
   current=video;pairOff();mark=null;clear();showLive(video);schedule()
   s.getVideoTracks()[0].onended=()=>{if(valid()){stop();failure('摄像头已断开。请检查后重新连接。')}}
 }catch(e){
   stopTracks(s)
   if(dead||key!==request)return
   ++request;connecting=false;stop();failure(why(e))
 }finally{clearTimeout(alarm);if(key===request)connecting=false}
}
function close(){
 request++;connecting=false;stop();current=null;clear();still.hidden=true
 waiting('请重新启用摄像头，或直接导入照片。','相机已关闭')
 setStatus('相机已关闭')
 if(src){pairOff();mark=seed;stillView()}
}
function nativeCapture(){
 if(stream||connecting)close()
 const input=$('takeFile')
 input.setAttribute('capture',facing)
 input.value='';input.click()
}
 $('start').onclick=()=>stream||connecting?close():start()
 $('enable').onclick=()=>connecting?close():start()
 $('system').onclick=$('native').onclick=nativeCapture
 $('takeFile').onchange=e=>readFile(e.target.files?.[0],4,true)
 $('resume').onclick=close
 video.onresize=()=>{if(current===video&&video.videoWidth>15&&video.videoHeight>15)layout(video)}
 $('flip').disabled=true
 $('flip').onclick=()=>{facing=facing==='environment'?'user':'environment';start()}
 $('modePick').onchange=e=>{mode=+e.target.value;$('lookDir').hidden=mode!==1;style=-1;side=0;$('style').value=-1;refresh()}
 $('style').onchange=e=>{style=+e.target.value;side=0;refresh()}
 $('holdAim').onclick=()=>{
   if(hold){release();refresh();return}
   if(!aim||!last?.valid)return note('请先点选需要锁定的主体')
   resetModel();hold=true;$('modelState').textContent='目标已锁定';$('holdAim').textContent='解除锁定';$('holdAim').setAttribute('aria-pressed','true');schedule()
 }
 function choose(i){style=i;side=0;$('style').value=style;refresh()}
 $('plans').onclick=e=>{if(e.target.dataset.plan!=null)choose(+e.target.dataset.plan)}
 $('alt').onclick=()=>{
   if(!aim||!options.length)return note('请先选定主体')
   choose(options[(options.indexOf(aim.style)+1)%options.length])
 }

 $('gridToggle').onclick=()=>{show=!show;$('gridToggle').textContent='辅助线'+(show?' ✓':'');redraw()}
 $('mirror').onclick=()=>{if(aim&&style<0){style=aim.style;$('style').value=style}side=aim?(aim.x>=.5?-1:1):1;refresh()}
 $('relock').onclick=()=>{style=-1;side=0;$('style').value=-1;refresh()}
 $('unseed').onclick=()=>{pairOff();mark=null;opt.method='auto';$('algo').value='auto';refresh()}
 bindParams(refresh)
 $('pair').onclick=()=>{
   if(!mark)return note('先在画面中点选第一主体')
   if(adding||second){pairOff();refresh();return}
   adding=true;$('pair').textContent='取消添加';note('点选画面中的第二主体')
 }
 screen.onclick=e=>{
   if(!current)return
   if(adding){second=point(e,screen);adding=false;$('pair').textContent='移除第二主体'}
   else{pairOff();mark=point(e,screen)}
   refresh()
 }
 for(const k of ['px','py','z'])$(k).oninput=()=>{
  const oldZoom=zoom,oldX=dx,oldY=dy
  let sx=mark?mark.x/zoom+dx*(1-1/zoom):0,sy=mark?mark.y/zoom+dy*(1-1/zoom):0
  dx=+$('px').value;dy=+$('py').value;zoom=+$('z').value
  if(second)second={x:clamp((second.x/oldZoom+oldX*(1-1/oldZoom)-dx*(1-1/zoom))*zoom),y:clamp((second.y/oldZoom+oldY*(1-1/oldZoom)-dy*(1-1/zoom))*zoom)}
  if(mark)mark={x:clamp((sx-dx*(1-1/zoom))*zoom),y:clamp((sy-dy*(1-1/zoom))*zoom)}
  $('n'+k).textContent=$(k).value;rev++;stillView()
 }
async function capture(p){
 if(!current){if(!connecting)start();return}
 if(current===video&&(video.readyState<2||video.videoWidth<16||!stream?.getVideoTracks().some(t=>t.readyState==='live'))){
   note('暂时未收到有效画面，请等待画面恢复或重开相机');return
 }
 let shot
 try{
   shot=frame(5000)
   if(shot.width<1||shot.height<1)throw Error('empty')
 }catch{note('无法获取本帧，请重试或换用系统拍摄');return}
 const taken=current===video,shotSeed=mark
 let fallback=''
 if(taken&&p===4&&$('hq').checked&&window.ImageCapture){
   const session=request
   $('shutter').disabled=true
   let alarm
   try{
     const photo=new ImageCapture(stream.getVideoTracks()[0])
     const blob=await Promise.race([photo.takePhoto(),new Promise((_,reject)=>{alarm=setTimeout(reject,3800)})])
     const img=await createImageBitmap(blob)
     if(Math.abs(img.width/img.height/(shot.width/shot.height)-1)<.045&&img.width>shot.width){
       shot=scaled(img,Math.min(8192,Math.sqrt(16000000/(img.width*img.height))*Math.max(img.width,img.height)))
     }else fallback='高清画幅或像素不适合，已保留取景帧'
     img.close()
   }catch{fallback='高清拍照不可用，已保留取景帧'}
   finally{clearTimeout(alarm)}
   if(dead||session!==request)return
   $('shutter').disabled=false
 }
 reset(shot,taken?'实时拍摄':'重新取景',p,shotSeed)
 if(taken&&p===4)note(fallback||'已自动优化 · 点「上一步」还原原片')
}
 $('shutter').onclick=()=>capture(4);$('analyseLive').onclick=()=>capture(5)
 if(src)stillView()
 else if(cameraSupport())failure(cameraSupport())
 else if(window.top!==window.self)setStatus('内嵌预览可能不能使用相机。请下载后用独立浏览器打开。',true)
}
function analysis(main){
 main.innerHTML=`<div class="sectionTitle"><h2>视觉分析 <small>Visual analysis</small></h2><div class="row">${go(4,'返回暗房','primary')}<button data-file="5">更换图片</button></div></div>
 <div class="analysis"><aside><small>01　Segmentation</small>${params()}${slider('sigma','高斯 σ',0,4,opt.sigma,.1)}
 <small>02　Hysteresis</small>${slider('lo','低阈值',1,220,opt.lo)}${slider('hi','高阈值',10,350,opt.hi)}
 <label>构图策略${styleSelect()}</label>${btn('clear','重置分析参数','outline')}<p>点击任意一幅图指定种子点。这里显示原片的分析结果，手绘修正与调色保留在暗房。</p>
 ${btn('cv','对照 OpenCV.js 边缘','link')}<div id="cvstatus"></div></aside>
 <div><div id="metrics"></div><div id="pipeline"></div><p id="insight"></p></div></div>`
 let pic=scaled(src,420),w=pic.width,h=pic.height,d=pix(pic),xseq=seq
 let current,lib=null
 function update(){
  const a=analyze(d,w,h,opt,actualSeed(seed),mode,true),rule=style<0?recommend(a,mode)[0]:style
  current=a
  const p=a.subject,t=target(a,rule,mode,side)
  $('metrics').innerHTML=`<div><small>Subject</small>${a.valid?fmt(p.area):'待选择'}</div><div><small>Otsu</small>${a.t}</div><div><small>背景边缘密度</small>${fmt(a.noise)}</div><div><small>水平候选偏角</small>${a.horizon?(a.horizon.deg-90)+'°':'—'}</div>`
  const steps=[['原片',null],['灰度',a.gray],['高斯卷积',a.soft],['Sobel 梯度',a.grad],['Canny 边缘',a.edge],['Otsu 基线',a.binary],['主体掩码 · '+a.method,a.mask],['Hough 直线',null],['目标轮廓',null]]
  if(lib)steps.push(['OpenCV.js Canny',lib])
  $('pipeline').innerHTML=steps.map(([n],i)=>`<button class="step"><span class="frame"><canvas id="step${i}"></canvas>${i===8?overlays(a,t):''}</span><span><small>${num(i)}</small> ${n}</span></button>`).join('')
  steps.forEach(([,values],i)=>{
   const c=$('step'+i);c.width=w;c.height=h
   let ctx=g(c)
   if(values){
    const image=ctx.createImageData(w,h)
    for(let j=0;j<w*h;j++){image.data.fill(values[j],4*j,4*j+3);image.data[4*j+3]=255}
    ctx.putImageData(image,0,0)
   }else ctx.drawImage(pic,0,0)
   if(i===7)for(let l of a.lines){
    const x=l.rho*l.a,y=l.rho*l.b
    ctx.beginPath();ctx.moveTo(x-900*l.b,y+900*l.a);ctx.lineTo(x+900*l.b,y-900*l.a);ctx.lineWidth=2;ctx.strokeStyle='#f9cf61';ctx.stroke()
   }
   c.onclick=e=>{seed=point(e,c);o.seed=seed;o.strokes=[];lib=null;update()}
  })
  const k=kernel(opt.sigma)
  $('insight').textContent=(a.valid?rules[rule][0]+' · '+rules[rule][2]+' 实际质心 ('+fmt(p.x)+', '+fmt(p.y)+')，目标 ('+fmt(t.x)+', '+fmt(t.y)+')。':'未找到可靠主体。请点选并调整分割容差。')+' 分析尺寸 '+w+' × '+h+'。高斯一维核 ['+k.map(v=>v.toFixed(3)).join(', ')+']，先横向再纵向卷积。'
 }
 $('style').onchange=e=>{style=+e.target.value;update()}
 $('clear').onclick=()=>{opt={...defaults};seed=null;o.seed=null;o.strokes=[];navigate(5)}
 bindParams(()=>{lib=null;update()})
 if(!loadCV)$('cv').hidden=true
 $('cv').onclick=async()=>{
   $('cvstatus').textContent='正在加载本地 WASM 组件…'
   let m,b
   try{
    cv=cv||await loadCV()
    if(seq!==xseq)return
    m=cv.matFromArray(h,w,cv.CV_8UC1,current.soft);b=new cv.Mat()
    cv.Canny(m,b,opt.lo,opt.hi,3,true);lib=new Uint8Array(b.data);update()
    $('cvstatus').textContent='同一平滑图和阈值下的库函数结果见末图。'
   }catch{if(seq===xseq)$('cvstatus').textContent='本地库不可用，仍可使用自主实现的 Canny。'}finally{m?.delete();b?.delete()}
 }
 update()
}
function editor(main){
 main.innerHTML=`<div class="bar"><strong>Photo Lab</strong><span id="fileName"></span><div class="row">${['实时拍摄','系统相机'].includes(title)?btn('directSave','保存原片','outline')+btn('retake','重拍'):''}${btn('reset','全部复位')}${go(5,'视觉分析')}${btn('export','导出　↗','primary')}</div></div>
 <div class="timeline"><button id="undo">↶ 上一步</button><button id="redo">↷ 重做</button><select id="steps" aria-label="编辑历史"></select><button id="enhance">自动优化</button><span id="toneInfo"></span></div>
<div class="darkroom"><section class="bench"><div class="mat"><div id="paper"><canvas id="result"></canvas><canvas id="before" class="overlay"></canvas><canvas id="paint" class="overlay" hidden></canvas><div class="overlay" id="cropMark"></div><i id="divider" hidden></i></div></div>
 <div class="row strip">${btn('hold','按住看原片')}${btn('split','划动对比')}${btn('minus','−')}${btn('fit','100%')}${btn('plus','＋')}<span id="size"></span><span id="progress" role="status"></span></div></section>
 <aside class="tools"><div class="tooltabs">${['光影','色彩','细节','景深','预设','构图'].map((n,i)=>`<button data-tab="${i}">${n}</button>`).join('')}</div>
 <div class="draftbar"><label><input type="checkbox" id="autosave"> 自动保存本机草稿</label><button id="forget">清除草稿</button><span id="draftState"></span></div><canvas id="hist" width="320" height="69" aria-label="RGB直方图"></canvas><div id="adjust"></div></aside></div><dialog id="dialog"><form method="dialog"><div class="sectionTitle"><h2>导出照片</h2><button aria-label="关闭">✕</button></div><label>文件格式<select id="type"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select></label>${slider('quality','JPEG 质量',55,100,95)}<div id="resolution"></div><p>保存调整后的成片，不包含辅助线或遮罩。</p><div class="row"><button type="button" id="original" class="outline">导出原片</button><button type="button" class="primary" id="save">保存成片</button></div></form></dialog>`
 if($('directSave')){
  $('directSave').onclick=()=>save(src)
  $('retake').onclick=()=>{navigate(2);$('start').click()}
 }
 $('fileName').textContent=title+' · '+src.width+' × '+src.height
 const small=scaled(src,1050),fast=scaled(src,560),before=$('before'),paper=$('paper'),result=$('result'),paint=$('paint'),token=seq
 const data=new Map([[small,pix(small)],[fast,pix(fast)]])
 let work=false,next=null,timer=0,version=0,zoom=1,tx=0,ty=0,compare=false,split=.5,held=false,drag=null
 let special='',brush='pick',radius=.04,a=null,mask=null,autoKey='',locked=false,dirty=false
 const explanations=['曝光以 2 的 EV 次幂缩放亮度。Gamma 改变中间调，均衡化按灰度累计分布重映射亮度。','以亮度为中轴调节色差，曲线通过三个可调节点分段线性插值。','中值滤波抑制孤立噪点。双边滤波同时比较颜色和位置。USM 增强原图与高斯平滑图的差值。','选区来自前景分割。用高斯卷积平滑边缘，按掩码混合清晰前景和虚化背景。','预设中的调色参数按强度叠加。所有变换始终从原片重新计算。','通过单应矩阵把四边形校正到矩形。裁剪和旋转使用逆向映射与双线性插值。']
 $('autosave').checked=autosave
 $('draftState').textContent=autosave?'已启用本机草稿':'开启后覆盖本浏览器上一份草稿'
 $('autosave').onchange=e=>{
   autosave=e.target.checked
   $('draftState').textContent=autosave?'保存中…':'已暂停，不会清除已有草稿'
   storeEdit(0)
 }
 $('forget').onclick=async()=>{
   if(!confirm('清除本浏览器保存的 FrameLab 草稿？当前编辑不会改变。'))return
   autosave=false;serial++;$('autosave').checked=false
   try{await transact(s=>s.delete('current'));$('draftState').textContent='草稿已清除'}
   catch{note('清除失败')}
 }
 function updateHistory(){
   $('undo').disabled=!history.length;$('redo').disabled=!future.length
   const states=history.concat(o,future.slice().reverse())
   $('steps').innerHTML=states.map((s,i)=>'<option value="'+i+'" '+(i===history.length?'selected':'')+'>'+i+' · '+(s.action||'原片')+'</option>').join('')
   $('toneInfo').textContent=o.action?'曝光 '+(o.ev>0?'+':'')+o.ev+' EV　高光 '+o.high+'　阴影 '+(o.shade>0?'+':'')+o.shade:'原片 · 未调整'
 }
 function remember(name='手动调整'){
   if(locked)return
   history.push(structuredClone(o));if(history.length>40)history.splice(1,1)
   future=[];o.action=name;updateHistory()
 }
 function change(fn,label=['光影','色彩','细节','景深','预设','构图'][tab]){
   if(!locked){remember(label);fn();o.action=label;panel();render()}
 }
 function back(from,to,n=1){
   if(!from.length||locked)return
   while(n--&&from.length){to.push(o);o=from.pop()}
   seed=o.seed;special='';autoKey='';panel();render()
 }
 $('steps').onchange=e=>{
   const diff=+e.target.value-history.length
   if(diff>0)back(future,history,diff)
   else back(history,future,-diff)
 }
 $('undo').onclick=()=>back(history,future);$('redo').onclick=()=>back(future,history)
 $('reset').onclick=()=>change(()=>{special='';o=initial();seed=null;autoKey='';fit()},'恢复原片')
 function enhance(){
   const values=autoTone(data.get(fast),fast.width,fast.height)
   change(()=>{Object.assign(o,values);special='';tab=0},'自动优化')
 }
 $('enhance').onclick=enhance
 function shortcut(e){
   if(!(e.ctrlKey||e.metaKey)||$('dialog').open||locked)return
   const k=e.key.toLowerCase()
   if(k==='z'||k==='y'){e.preventDefault();(k==='y'||e.shiftKey?$('redo'):$('undo')).click()}
 }
 window.addEventListener('keydown',shortcut)
 if(needsTone){
    needsTone=false
    history.push(structuredClone(o));Object.assign(o,autoTone(data.get(fast),fast.width,fast.height),{action:'自动优化'})
 }

 function hist(d){
  const ctx=g($('hist')),bins=Array.from({length:3},()=>new Uint32Array(128))
  for(let i=0;i<d.length;i+=16)for(let k=0;k<3;k++)bins[k][d[i+k]>>1]++
  ctx.clearRect(0,0,320,69)
  let max=Math.max(1,...bins.flatMap(b=>Array.from(b)))
  bins.forEach((b,i)=>{
    ctx.fillStyle=['#b6464a82','#577e6380','#3d679d75'][i];ctx.beginPath();ctx.moveTo(0,69)
    b.forEach((v,x)=>ctx.lineTo(x*2.5,69-Math.sqrt(v/max)*67));ctx.lineTo(320,69);ctx.fill()
  })
 }
 function baseMask(){
  let id=JSON.stringify([o.seed,opt,mode])
  if(autoKey!==id){
   a=inspect(src,o.seed,false,420);autoKey=id
   mask=canvas(a.w,a.h)
   const buf=g(mask).createImageData(a.w,a.h)
   for(let j=0;j<a.mask.length;j++){buf.data[j*4]=255;buf.data[j*4+1]=85;buf.data[j*4+2]=55;buf.data[j*4+3]=a.valid?a.mask[j]:0}
   g(mask).putImageData(buf,0,0)
  }
  let c=canvas(a.w,a.h),ctx=g(c);ctx.drawImage(mask,0,0)
  for(const s of o.strokes){
    ctx.globalCompositeOperation=s.erase?'destination-out':'source-over';ctx.strokeStyle='#ff5537'
    ctx.lineWidth=s.r*Math.min(a.w,a.h)*2;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath()
    s.pts.forEach(([x,y],i)=>i?ctx.lineTo(x*a.w,y*a.h):ctx.moveTo(x*a.w,y*a.h))
    const [x,y]=s.pts.at(-1);ctx.lineTo(x*a.w+.01,y*a.h);ctx.stroke()
  }
  return c
 }
 function maskFor(w,h){
  if(!o.blur&&!o.front&&!o.back)return null
  const m=baseMask()
  if(!a.valid&&!o.strokes.some(s=>!s.erase))return null
  if(!pix(m).some((v,i)=>i%4===3&&v))return null
  let c=canvas(w,h);g(c).drawImage(m,0,0,w,h)
  const p=pix(c),alpha=new Uint8Array(w*h)
  for(let i=0;i<alpha.length;i++)alpha[i]=p[i*4+3]
  return alpha
 }
 const showSize=()=>{
  const r=geometry(src.width,src.height,o)
  $('size').textContent=Math.round(r.cw)+' × '+Math.round(r.ch);$('resolution').textContent=$('size').textContent+' px'
 }
 function layout(){
  const box=paper.parentElement
  const k=Math.min(box.clientWidth/result.width,box.clientHeight/result.height)
  paper.style.width=Math.max(1,k*result.width)+'px';paper.style.height=Math.max(1,k*result.height)+'px'
  tx=clamp(tx,-box.clientWidth*(zoom-1)/2,box.clientWidth*(zoom-1)/2)
  ty=clamp(ty,-box.clientHeight*(zoom-1)/2,box.clientHeight*(zoom-1)/2)
  paper.style.transform=`translate(${tx}px,${ty}px) scale(${zoom})`
  $('fit').textContent=Math.round(zoom*100)+'%'
 }
 const resize=new ResizeObserver(layout);resize.observe(paper.parentElement)
 function fit(){zoom=1;tx=ty=0;layout()}
 $('fit').onclick=fit;$('minus').onclick=()=>{zoom=Math.max(1,zoom-.5);layout()};$('plus').onclick=()=>{zoom=Math.min(4,zoom+.5);layout()}
 function comparison(){
  before.hidden=!!special||(!compare&&!held)
  before.style.clipPath=held?'none':`inset(0 ${(1-split)*100}% 0 0)`
  $('divider').hidden=!compare||!!special||held;$('divider').style.left=split*100+'%'
  $('split').classList.toggle('active',compare)
 }
 $('split').onclick=()=>{if(special)return note('请先完成选区或透视编辑');compare=!compare;comparison()}
 $('hold').onpointerdown=e=>{
   if(special)return
   e.currentTarget.setPointerCapture(e.pointerId);held=true
   before.width=small.width;before.height=small.height;g(before).drawImage(small,0,0)
   before.style.objectFit='contain';before.style.background='#191918';comparison()
 }
 $('hold').onlostpointercapture=()=>{held=false;before.style.background='';before.style.objectFit='';comparison();render()}
 function overlay(){
  $('cropMark').innerHTML=tab===5&&!special?grid(style<0?0:style):''
  paint.hidden=!special
  if(!special)return
  paint.width=small.width;paint.height=small.height
  const ctx=g(paint),w=paint.width,h=paint.height
  if(special==='mask'){
    ctx.globalAlpha=.48;ctx.drawImage(baseMask(),0,0,w,h)
  }else{
    ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath()
    o.quad.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.closePath();ctx.stroke()
    for(const [x,y] of o.quad){ctx.fillStyle='#853b3e';ctx.beginPath();ctx.arc(x*w,y*h,Math.min(w,h)*.027,0,7);ctx.fill();ctx.stroke()}
  }
 }
 function render(quick=false){
  if(token!==seq||locked)return
  storeEdit();version++;showSize()
  if(special){
   next=null;result.width=small.width;result.height=small.height;g(result).drawImage(small,0,0)
   overlay();comparison();layout();$('progress').textContent=special==='mask'?'原片选区':'原片四角';return
  }
  next={quick,id:version};$('progress').textContent='处理中';pump()
 }
 async function pump(){
  if(!next||work||locked||seq!==token)return
  const {quick,id}=next;next=null;work=true
  try{
   const c=quick?fast:small,w=c.width,h=c.height,m=maskFor(w,h)
   const r=await job({edit:true,d:data.get(c).slice(),w,h,o:structuredClone(o),mask:m,preview:true})
   if(token!==seq||special||(!quick&&id!==version&&next))return
   put(result,r.result);if(!held)put(before,r.original)
   hist(r.result.data);overlay();comparison();layout()
   $('progress').textContent=(!m&&(o.blur||o.front||o.back))?'请先标记前景':''
  }catch(e){if(seq===token){note(e.message);$('progress').textContent='处理失败'}}
  finally{work=false;if(next&&token===seq)pump()}
 }
 function handleSlider(input,key,start){
  let changed=false
  input.oninput=()=>{
    if(!changed){remember(controls.flat().find(v=>v[0]===key)?.[1]||'取景参数');changed=true}
    o[key]=+input.value;$('n'+key).textContent=input.value;render(true)
    if(tab===1)graph()
  }
  input.onchange=()=>{changed=false;updateHistory();render()}
  input.parentNode.ondblclick=()=>change(()=>o[key]=start)
 }
 function graph(){
  let ctx=g($('curve'));ctx.clearRect(0,0,256,100);ctx.beginPath()
  for(let x=0;x<256;x++)ctx.lineTo(x,99-curve(o,x)*.38)
  ctx.strokeStyle='#71363b';ctx.lineWidth=2;ctx.stroke()
 }
 const ratios=[['原比例',0],['1:1',1],['3:2',1.5],['4:3',4/3],['16:9',16/9],['4:5',.8],['9:16',9/16],['自由',-1]]
 function panel(){
  updateHistory()
  $$('[data-tab]').forEach(b=>b.classList.toggle('active',+b.dataset.tab===tab))
  let html='',list=controls[tab]||[]
  if(tab===1)html='<canvas id="curve" width="256" height="100" aria-label="色调曲线"></canvas>'
  if(tab===3){
   html=`<div class="row">${btn('maskEdit',special?'应用选区':'查看与修正前景','primary')}${btn('autoMask','自动选区')}</div>`
   if(special){
    html+=`<p>在原片上点击主体，橙色为前景。用画笔补选或擦除。</p><div class="row">${[['pick','点选'],['add','补选'],['erase','擦除']].map(([k,n])=>`<button data-brush="${k}" class="${brush===k?'active':''}">${n}</button>`).join('')}</div>${slider('brush','笔刷大小',1,15,Math.round(radius*100))}${params()}`
    list=[]
   }
  }
  if(tab===4)html=`<div class="looks">${Object.keys(looks).map((name,i)=>`<button class="${name===o.look?'selected':''}" data-look="${name}"><canvas id="look${i}"></canvas>${name}</button>`).join('')}</div>`
  if(tab===5){
   let idx=ratios.findIndex(r=>r[1]===o.ratio)
   html=`<label>画幅<select id="ratio">${op(ratios,idx<0?7:idx)}</select></label>${styleSelect()}
    <div class="row">${btn('smart','智能裁剪','primary')}${btn('turn','旋转 90°')}${btn('quad',special?'应用透视':'四点透视')}${btn('clearCrop','还原裁剪')}</div>`
   list=[...(idx<0||o.custom?[['ratio','自由宽高比',.25,4,1,.01]]:[]),['zoom','取景放大',1,4,1,.01],['cx','水平中心',0,1,.5,.005],['cy','垂直中心',0,1,.5,.005],['angle','水平校正 °',-45,45,0,.1]]
   if(special){html+='<p>按住四个角点向内拖动，框住要展平的平面。</p>';list=[]}
   else html+='<p>放大后直接拖动画面定位。智能裁剪会优先保留主体。</p>'
  }
  $('adjust').innerHTML=html+list.map(([k,n,min,max,v,step])=>slider(k==='ratio'?'customRatio':k,n,min,max,o[k],step)).join('')+
   `<details><summary>算法原理 · ${['光影','色彩','细节','景深','预设','几何变换'][tab]}</summary><p>${explanations[tab]}</p>${go(5,'查看处理过程 →','link')}</details><p class="hint">双击参数恢复默认值</p>`
  for(let [k,n,min,max,v] of list){
    const key=k==='ratio'?'customRatio':k
    handleSlider($(key),k,v??0)
    if(k==='ratio')$('ncustomRatio').id='nratio'
  }
  if(tab===1)graph()
  if(tab===3){
    $('maskEdit').onclick=()=>{special=special?'':'mask';fit();panel();render()}
    $('autoMask').onclick=()=>change(()=>{o.seed=seed=null;o.strokes=[];opt.method='auto';autoKey=''})
    if(special){
     $$('[data-brush]').forEach(b=>b.onclick=()=>{brush=b.dataset.brush;panel()})
     $('brush').oninput=e=>{radius=e.target.value/100;$('nbrush').textContent=e.target.value}
     bindParams(overlay)
    }
  }
  if(tab===4){
   const t=scaled(small,120)
   $$('[data-look]').forEach((b,i)=>{
     let state={...initial(),look:b.dataset.look}
     put($('look'+i),{data:grade(pix(t),state,null,t.width,t.height),w:t.width,h:t.height})
     b.onclick=()=>change(()=>o.look=b.dataset.look)
   })
  }
  if(tab===5){
   $('ratio').onchange=e=>change(()=>{o.custom=+e.target.value===7;o.ratio=o.custom?1.01:ratios[+e.target.value][1]})
   $('style').onchange=e=>{style=+e.target.value;overlay()}
   $('turn').onclick=()=>change(()=>{special='';o.turn=(o.turn+1)%4})
   $('quad').onclick=()=>{special=special?'':'quad';fit();panel();render()}
   $('clearCrop').onclick=()=>change(()=>{special='';for(let k of ['ratio','zoom','cx','cy','angle','turn','quad','custom'])o[k]=initial()[k]})
   $('smart').onclick=()=>{
    const c=baseMask(),alpha=pix(c).filter((_,i)=>i%4===3),p=shape(alpha,c.width,c.height)
    if(!p.area)return note('未找到主体，请先在景深页指定前景')
    change(()=>{
      special='';o.turn=0;o.angle=0;o.quad=initial().quad
      const t=target({...a,subject:p},style<0?recommend(a,mode)[0]:style,mode,side)
      const geom=geometry(src.width,src.height,{...o,zoom:1}),rw=geom.cw/src.width,rh=geom.ch/src.height
      o.zoom=clamp(Math.min(.945*rw/(p.right-p.left),.945*rh/(p.bottom-p.top),Math.max(1.13,t.s)),1,3.7)
      let dw=rw/o.zoom,dh=rh/o.zoom
      const pos=(mid,goal,lo,hi,len)=>clamp(clamp(mid+(.5-goal)*len,hi-.49*len,lo+.49*len),len*.5,1-len*.5)
      o.cx=pos(p.x,t.x,p.left,p.right,dw);o.cy=pos(p.y,t.y,p.top,p.bottom,dh)
      if(dw<p.right-p.left||dh<p.bottom-p.top)note('画幅过窄，建议更换裁剪比例')
    })
   }
  }
 }
 $$('[data-tab]').forEach(b=>b.onclick=()=>{special='';tab=+b.dataset.tab;panel();render()})
 paper.onpointerdown=e=>{
   if(locked)return
   paper.setPointerCapture(e.pointerId)
   const p=point(e,paper)
   drag={p,x:e.clientX,y:e.clientY,tx,ty,cx:o.cx,cy:o.cy}
   if(special==='mask'){
    remember('前景选区')
    if(brush==='pick'){o.seed=seed=p;o.strokes=[];drag=null}
    else o.strokes.push({erase:brush==='erase',pts:[[p.x,p.y]],r:radius})
    overlay()
   }else if(special==='quad'){
    remember('透视校正');let distances=o.quad.map(([x,y])=>Math.hypot(x-p.x,y-p.y));drag.i=distances.indexOf(Math.min(...distances))
   }else if(compare){split=p.x;comparison()}
   else if(tab===5&&zoom===1)remember('裁剪位置')
 }
 paper.onpointermove=e=>{
   if(!drag)return
   const p=point(e,paper)
   if(special==='mask'){o.strokes.at(-1).pts.push([p.x,p.y]);overlay()}
   else if(special==='quad'){
     let q=o.quad.slice();q[drag.i]=[p.x,p.y]
     if(q.every(([x,y],i)=>{let [u,v]=q[(i+1)%4],[a,b]=q[(i+2)%4];return (u-x)*(b-y)-(v-y)*(a-x)>.01})){o.quad=q;overlay()}
   }else if(compare){split=p.x;comparison()}
   else if(tab===5&&zoom===1){
     const r=geometry(src.width,src.height,o)
     o.cx=clamp(drag.cx+(drag.p.x-p.x)*r.cw/r.W);o.cy=clamp(drag.cy+(drag.p.y-p.y)*r.ch/r.H)
     for(let k of ['cx','cy']){$(k).value=o[k];$('n'+k).textContent=o[k].toFixed(2)}
     render(true)
   }else{tx=drag.tx+e.clientX-drag.x;ty=drag.ty+e.clientY-drag.y;layout()}
 }
 paper.onlostpointercapture=()=>{drag=null;render()}
 $('export').onclick=()=>{$('dialog').showModal()}
 $('type').onchange=e=>$('quality').parentNode.hidden=e.target.value==='image/png'
 $('quality').oninput=e=>$('nquality').textContent=e.target.value
 $('original').onclick=()=>save(src,$('type').value,+$('quality').value/100)
 $('save').onclick=async()=>{
   if(locked)return
   if(work||next){note('等待预览完成后再导出');return}
   locked=true;$('save').disabled=true;$('save').textContent='正在生成…'
   try{
    const w=src.width,h=src.height
    const r=await job({edit:true,w,h,d:pix(src),o,mask:maskFor(w,h)})
    if(token!==seq)return
    const c=canvas(1,1);put(c,r.result);save(c,$('type').value,+$('quality').value/100);$('dialog').close()
   }catch(e){if(token===seq)note('内存不足或导出失败，请缩小原图后重试')}
   finally{locked=false;if(token===seq){$('save').disabled=false;$('save').textContent='保存成片'}}
 }
 disposed=()=>{resize.disconnect();clearTimeout(timer);window.removeEventListener('keydown',shortcut)}
 panel();render()
}
 navigate(0)
 return ()=>{disposed();stopWorker();seq++;root.replaceChildren()}
}


