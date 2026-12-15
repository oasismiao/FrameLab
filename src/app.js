import {glyph,actionIcon,windowBox,translatePoint,sceneAngle,cameraTemplate} from './camera.js'
import {labPage} from './lab.js'
import {localNima} from './aesthetic.js'
import {candidates,aestheticOrder,networks,bounds} from './experiment.js'
import {Director,ShotReadiness,explain,instruction} from './director.js'
import {analyze,clamp,defaults,target,recommend,shape,follow} from './vision.js'
import {autoTone,curve,geometry,looks,controls,grade,initial,processPhoto} from './edit.js'
export function mount(root,sheet,makeWorker,works){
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
 const names=['首页','','智能拍摄','构图学堂','后期暗房','','算法实验室']
 const desc=['','','LIVE STUDIO','构图学堂','后期暗房','','算法实验室']
 const hasModel=true
 const preferences={ai:false,grid:true,outline:true,level:true,ratio:0}
 let liveSnapshot=null
 let page=0,mode=0,style=-1,side=0,src=null,title='',seed=null,o=initial(),history=[],future=[],tab=0
 let opt={...defaults},dest=4,seq=0,disposed=()=>{},worker=null,busy=null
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
   if(p===2){style=-1;side=0}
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
 const header=()=>`<header><button data-go="0" class="logo">FrameLab<span>.</span></button><nav>${[0,2,3,4,6].map(i=>go(i,names[i],i===page?'active':'')).join('')}</nav>${page===2?'<span class="studioMark">CAMERA　/　04</span>':'<button class="upload primary" data-file="4">＋ 导入照片</button>'}</header>`
 const intro=(i,txt)=>`<div class="intro"><div><small>FrameLab &nbsp; / &nbsp; ${num(i-1)}</small><h1>${desc[i]}</h1></div><p>${txt}</p></div>`
 function home(){
  return `<section class="hero"><div class="story"><small><b class="red">●</b> &nbsp; Edition 4.6　 /　摄影构图工作室</small><h1>The Art of<br><span>Composition</span></h1><h2>让每一次取景，都有迹可循。</h2><p>观察光线、线条与留白，跟随提示调整镜头。<br>换景自动更新构图，拍下后再精调光色。</p><div class="row"><button class="primary" data-live="on">开启相机${actionIcon('arrow')}</button><button class="outline" data-file="4">导入照片</button><button data-go="6" class="link">算法实验室${actionIcon('next')}</button></div><p class="openInfo" id="envHint" hidden></p><button data-sample="4" data-next="2" class="link">无需相机 · 试试构图指导${actionIcon('next')}</button> <button class="link" id="restore">打开本地草稿</button></div>
   <button class="cover" data-sample="1" data-next="4">${picture(1)}<span class="caption"><small>Plate 01 &nbsp; / &nbsp; Portrait</small>自然光人像 · 试调这张照片${actionIcon('next')}</span></button></section>
   <div class="sectionTitle"><h2>拍摄模式 <small>Photography modes</small></h2>${go(2,'进入智能拍摄 →')}</div>${modesList()}
   <div class="spread"><div><small>Composition studies · 12</small><h2>Visual Order &amp;<br><i>Spatial Rhythm</i></h2>${go(3,'进入构图学堂　→','link')}</div>${[0,2,4].map((r,i)=>`<button data-study="${r}"><span class="frame">${studyPhoto(r)}</span><small>${num(r)}　${rules[r][0]}</small></button>`).join('')}</div>`
 }
 // 参考线相对完整照片定位，缩略图与练习页共用。三分图本身已有白色网格。
 const studyLines=[
  'M29.7 68.9a3.05 2.28 0 1 0 6.1 0a3.05 2.28 0 1 0 -6.1 0',
  'M0 59.6H100 M49 24.8L50.3 59.6L48.6 94.5',
  'M71 0V100 M16 40H59 M16 36V44 M59 36V44',
  'M0 37.5L100 73 M27 32L82 64.8',
  'M12 100Q31 82 43 71Q47.5 66 48 61L50 53L52.3 61Q53 66 57 71Q69 83 89 100 M0 89Q36 72 46 64L50 53L54 64Q66 72 100 89',
  'M28 38L42 34L56 32L66.4 27.5L66.6 77L50 74L29 71L23.8 62L26 48Z',
  gridPath[6],
  'M0 74.5Q28 47 49.7 11.4Q71 47 100 74.5 M5 100L49.7 26.8L94.5 100',
  'M27.9 0L26.2 51.5 Q19.3 55 20.2 69.2 Q21.1 84.4 28.9 85 M40 49V46H70V49 M40 88V91H70V88',
  'M100 70C82 64 44 51 44.6 47C45 42 88.6 42 89.1 37.2C89.7 34.2 54 33.5 54 30C54 28.5 69 27.1 78.4 26.9',
  'M22.8 16V29 M50 16V29 M77.5 16V29 M22.8 47V62 M77.5 47V62 M22.8 79V94 M50 79V94 M77.5 79V94 M42.4 48.6H58V61H42.4Z',
  'M15 18V5H24 M76 5H85V18 M15 82V95H24 M76 95H85V82'
 ]
 const subjects=['山谷公路上的旅行车','冰山前的红帆与倒影','雪地孤树','花坡与山峰','林荫道的尽头','木板破洞中的棕榈树','橙色天井与螺旋楼梯','层叠的尖顶屋檐','电话听筒与行人','雪地中的弯曲栅栏','白墙蓝窗与窗边的老人','向日葵与蜜蜂']
 const lessons=[
 '旅行车靠近左下交点，右侧公路把视线引向山谷深处。',
 '以船底的水线为轴，上下两片红帆在水面相映。',
 '孤树偏向右侧，大片雪地和天空衬出树的轮廓。',
 '花坡从左上斜向右下，与身后山脊的走向呼应。',
 '路缘和两排树干向远处收拢，让视线落在林荫道尽头。',
 '木板的破洞框住棕榈树，深色边缘衬出明亮的蓝天。',
 '楼梯向内收拢，天空最窄处靠近左上黄金分割点。',
 '两层屋檐的斜边分别汇向尖顶，形成嵌套的三角形。',
 '对焦近处的听筒，让身后的行人虚化，拉开空间距离。',
 '从右下沿栅栏绕过行人，顺着两道弯走向远处的树。',
 '九扇蓝窗等距排列，唯独中央开着窗，露出老人的身影。',
 '让花瓣伸出画面边缘，把注意力集中在蜜蜂与花蕊上。'
 ]
 const photoGuide=i=>`<svg aria-hidden="true" class="overlay guides lessonLines" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${studyLines[i]}"/></svg>`
 const studyPhoto=i=>{
   const {width,height,offset,src}=works[i],edge=Math.min(width,height)
   // 4.0 方形画框只裁显示区域，图像和 SVG 在同一坐标系内同步缩放。
   return `<span class="studyCrop"><span class="studyOriginal" style="width:${100*width/edge}%;height:${100*height/edge}%;left:${-100*(width>height?offset:0)/edge}%;top:${-100*(height>width?offset:0)/edge}%"><img class="studyPhoto" draggable="false" alt="${subjects[i]}" src="${src}">${photoGuide(i)}</span></span>`
 }

 async function studySample(i){
   const id=++importSeq,img=new Image()
   img.src=works[i].src
   try{
    await img.decode()
    if(id!==importSeq)return
    const c=scaled(img,2048)
    c.lesson=i
    mode=[3,3,3,3,3,2,2,2,2,3,2,4][i]
    preferences.ratio=0
    reset(c,subjects[i],2)
   }catch{note('未能载入示例照片')}
 }


 function studies(){
   return intro(3,'点图片切换标记，选「用示例练习」看全图。')+`<div class="gallery">${rules.map(([n,en,t],i)=>{
     return `<article><button class="frame studyPicture" aria-label="切换${n}${i===0?'落点标记':'参考线'}" aria-pressed="true" data-guides="${i}">${studyPhoto(i)}</button>
      <small>${num(i)} · ${en}</small><h3>${n}</h3><p>${lessons[i]}</p>
      <div class="row"><button class="link" data-practice="${i}">用示例练习</button><button class="link" data-study="${i}">带到相机${actionIcon('next')}</button></div></article>`
   }).join('')}</div>`
 }
 const empty=p=>`<div class="empty"><h2>${'选择一张照片'}</h2><div class="row"><button class="primary" data-file="${p}">导入照片</button>${go(2,'实时拍摄','outline')}</div><p>也可以从示例开始</p><div class="sampleBar">${[1,2,3,4].map(i=>`<button data-sample="${i}" data-next="${p}">${picture(i)}${modes[i][0]}</button>`).join('')}</div></div>`
 function navigate(p){
  let frameSource=null
  if(p===6&&liveSnapshot)try{frameSource=liveSnapshot()}catch{note('当前帧不可用，请等待画面恢复');return}
  disposed();disposed=()=>{};stopWorker();seq++;importSeq++;page=p
  root.className='fl page'+p
  root.innerHTML=header()+`<main id="main"></main><footer><b>FrameLab.</b><small>Edition 4.6</small></footer><input type="file" accept="image/*" id="file" hidden><div role="status" id="toast" hidden></div>`
  const main=$('main')
  if(p===0){
    main.innerHTML=home();$('restore').onclick=restore
    if(window.top!==window.self||!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
     $('envHint').textContent='预览环境可能限制相机。请在独立浏览器打开网页并允许相机权限。'
     $('envHint').hidden=false
    }
  }
  if(p===2)live(main)
  if(p===3)main.innerHTML=studies()
  if(p===6)disposed=labPage(main,{canvas,g,pix,scaled,rules,modes,op,slider,job,source:frameSource?.source||src,title:frameSource?.title||title,initialMode:mode,note,initialPoint:frameSource?frameSource.pt:seed,initialOpts:frameSource?.opts||opt,initialSecond:frameSource?.other,initialGaze:frameSource?.gaze,
    openPhoto(c,name,m,pt){
      mode=m
      if(c===src){
        if(JSON.stringify(seed)!==JSON.stringify(pt)){history.push(structuredClone(o));future=[];o.action='实验室选点';o.seed=seed=pt;o.strokes=[]}
        navigate(4)
      }else reset(c,name,4,pt)
    },
    async sample(){
      await sheetImg.decode()
      const w=Math.floor(sheetImg.naturalWidth/2),c=canvas(w-4,w-4)
      g(c).drawImage(sheetImg,w+2,w+2,w-4,w-4,0,0,w-4,w-4)
      return c
    }})
  if(p===4){
   if(!src)main.innerHTML=intro(p,'支持 JPEG、PNG、WebP。所有处理均在此设备完成。')+empty(p)
   else editor(main)
  }
  $('file').onchange=e=>{readFile(e.target.files?.[0],dest);e.target.value=''}
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{e.preventDefault();readFile(e.dataTransfer.files[0],page===2?2:4)}
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||!root.contains(b))return
    const d=b.dataset
    if(d.live){style=-1;side=0;navigate(2);$('start').click();return}
    if(d.go!=null&&+d.go!==page)navigate(+d.go)
    if(d.file!=null)upload(+d.file)
    if(d.sample!=null){style=-1;side=0;sample(+d.sample,+d.next)}
    if(d.mode!=null){mode=+d.mode;style=-1;side=0;navigate(2);$('start')?.click()}
    if(d.guides!=null)b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))
    if(d.practice!=null){preferences.grid=true;style=+d.practice;side=0;studySample(+d.practice)}
    if(d.study!=null){preferences.grid=true;style=+d.study;side=0;navigate(2);if(b.closest('.gallery'))$('start').click()}
  }
  window.scrollTo?.(0,0)
 }
 function overlays(a,t,show=true,guide=grid){
   const {w,h,subject:p}=a
   const rule=t?.style??(style<0?recommend(a,mode)[0]:style)
   return (show?guide(rule):'')+`<svg class="overlay shapes" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${a.valid?`<path d="${p.path}" class="current"/>`:''}${t?`<path class="goal" d="${t.source.path}" transform="${t.matrix}"/>`:''}</svg>`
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
 main.innerHTML=cameraTemplate({modes,styleSelect,params,slider,enhanced:hasModel})
 const screen=$('screen'),video=$('video'),still=$('still'),welcome=$('welcome')
 const sceneRoot=main.querySelector('.viewfinder'),stage=main.querySelector('.stage')
 const director=new Director(),shotReady=new ShotReadiness(),nima=localNima()
 let result=null,waitingAI=false,round=0,options=[],planKey='',stableSince=0,second=null,adding=false,previewAt=0,wideGuide=false
 let stream=null,facing='environment',timer=0,current=null,aim=null,last=null,show=preferences.grid,streak=0,dead=false,running=false,rev=0,request=0
 let connecting=false,mark=seed,zoom=1,dx=.5,dy=.5,previous=null,ratio=preferences.ratio
 let ringTimer=0,aspectW=0,aspectH=0,settledAngle=null,bufferedCue='',bufferedAt=0
 function setIcon(id,key,label){
   const el=$(id)
   el.setAttribute('aria-label',label);el.title=label
   el.innerHTML=glyph(key)+(id==='flip'?'<span>'+label+'</span>':'')
 }
 function mountScreen(){
   if(!aspectW||!aspectH||!current)return
   const k=Math.min(stage.clientWidth/aspectW,stage.clientHeight/aspectH)
   screen.style.width=Math.round(k*aspectW)+'px';screen.style.height=Math.round(k*aspectH)+'px'
 }
 const observer=new ResizeObserver(()=>{
   sceneRoot.style.setProperty('--head',main.getBoundingClientRect().top+scrollY+'px')
   mountScreen()
 })
 observer.observe(root.querySelector('header'));observer.observe(stage)
 function power(text){$('start').querySelector('span').textContent=text}
 function shutter(text){$('shutter').querySelector('span').textContent=text}
 function state(key,text){
   sceneRoot.dataset.status=key
   const active=key==='live'||key==='photo'
   screen.hidden=!active;welcome.hidden=active
   $('sourceState').textContent=text
   $('analyseLive').disabled=!active
   $('subjectTools').hidden=!active
   $('pan').hidden=key!=='photo'
   $('flip').disabled=key==='connecting'||(!active&&!src)
   setIcon('flip',key==='live'?'flip':'camera',key==='live'?'翻转':'相机')
   if(!active){
     $('fullRes').hidden=true
     $('why').textContent=''
       $('level').hidden=true
     $('tapRing').hidden=true
   }
 }
 // 人物检测单独限频运行，取景跟踪无需等待多尺度扫描。
 let detector=null,scanning=false,personHint=null,scanAt=0,misses=0,scanError=false
 let evidenceLostAt=null,scanDone=false
 function forgetPerson(){
   detector?.terminate();detector=null;scanning=false;scanDone=false;scanError=false
   personHint=null;scanAt=0;misses=0;evidenceLostAt=null
 }
 function scan(d,w,h){
   if(scanning||scanError||performance.now()<scanAt||mode>1||second||opt.method!=='auto')return
   try{
     detector??=makeWorker()
     const active=detector
     scanning=true
     const failed=()=>{if(active!==detector)return;scanError=true;scanning=false;scanDone=true;active.terminate();detector=null;personHint=null}
     active.onerror=failed
     active.onmessage=({data})=>{
       if(dead||active!==detector)return
       if(data.error)return failed()
       scanDone=true;scanning=false;scanAt=performance.now()+550
       if(data.person){
         const fresh=data.person
         if(personHint?.kind===fresh.kind&&Math.hypot(personHint.x-fresh.x,personHint.y-fresh.y)<.08){
           for(const key of ['x','y','width','height','eye'])fresh[key]=.4*personHint[key]+.6*fresh[key]
           if(!fresh.gaze)fresh.gaze=personHint.gaze
         }
         personHint=fresh;misses=0
       }else if(++misses>=2)personHint=null
     }
     active.postMessage({detect:true,d,w,h,seed:mark,mode})
   }catch{scanError=true;scanDone=true;scanning=false}
 }
 function portraitName(a,i){
   const names={0:'三分人像',1:'居中人像',2:a.scene.gaze?'视线留白':'环境人像',6:'黄金点人像',11:'近景特写'}
   return a.scene.portrait&&names[i]||rules[i][0]
 }
 function showEvidence(a){
   const f=a.scene,p=f.person
   const status=[]
   if(p)status.push(p.kind==='face'?(f.gaze?'人脸 · 朝'+(f.gaze<0?'左':'右'):'已检测到人脸'):'已检测到行人')
   else if(mode===1)status.push(mark?'已点选人物':scanError?'请点选人物':stream&&!scanDone?'正在检测人物':'未检测到人物，请点选')
   if(preferences.ai){
     if(style>=0)status.push('手选构图')
     else if(waitingAI)status.push('NIMA 评分中')
     else if(result)status.push('NIMA '+result.scored.length+' 幅 · '+(result.scored.length===1?'仅一幅可用':result.changed?'已改选':'保留首选'))
   }
   const label=$('evidence')
   label.hidden=!status.length
   label.textContent=status.join('　')
 }


 function syncMode(){
   for(const b of $$('#modePick button'))b.setAttribute('aria-pressed',String(+b.dataset.scene===mode))
   $('gazeRow').hidden=mode!==1
 }
 function aiBadge(){
   const el=$('liveEngine')
   el.setAttribute('aria-checked',String(preferences.ai));el.setAttribute('aria-busy',String(waitingAI))
   el.title='美学增强'+(preferences.ai?'已开启':'已关闭')
   el.setAttribute('aria-label',el.title)
 }
 function resetModel(){round++;result=null;waitingAI=false;aiBadge()}
 $('liveEngine').onclick=()=>{
   if(!hasModel)return
   preferences.ai=!preferences.ai;nima.stop();style=-1;side=0;$('style').value=-1;refresh()
   note(preferences.ai?'已开启美学增强，候选画面在本机评分':'已切换为传统构图推荐')
 }
 function assess(c,a,base){
   if(!preferences.ai||result||waitingAI||nima.busy||style>=0||!a.valid||!base)return
   const id=round,rows=candidates(a,mode,6)
   waitingAI=true;aiBadge()
   nima.run(networks(c,rows)).then(out=>{
     if(dead||round!==id||base!==aim||style>=0)return
     const scored=aestheticOrder(rows,out),winner=scored[0]
     result={winner,scored,changed:winner.i!==rows[0].i}
     options=scored.map(r=>r.i);planKey=''
     if(winner.i!==base.style){
       aim=stream?{...target(a,winner.i,mode,side),reason:explain(a,winner.i)}:null;stableSince=0;streak=0;planKey=''
     }
     schedule()
   }).catch(()=>{
     if(!dead&&id===round){
       preferences.ai=false;schedule()
       note('本机暂时无法加载美学模型，继续使用传统推荐')
     }
   }).finally(()=>{if(dead)return;if(id===round){waitingAI=false;aiBadge()}else if(!stream)schedule()})
 }
 syncMode();aiBadge()
 $('lookDir').onchange=()=>{side=0;style=-1;$('style').value=-1;refresh()}
 function pairOff(){second=null;adding=false;$('pair').textContent='添加第二主体'}
 function resetUI(){
   $('evidence').hidden=true;shotReady.reset()
   resetModel();bufferedCue='';bufferedAt=0;settledAngle=null
   $('cue').hidden=$('coach').hidden=$('reframeTools').hidden=$('level').hidden=true
   $('shutter').classList.remove('ready')
   $('plans').replaceChildren()
   $('phase').textContent=$('reason').textContent=$('liveLabel').textContent=$('advice').textContent=$('why').textContent=''
   planKey='';options=[];stableSince=0;$('fitPlan').disabled=true
 }
 function drop(){
   forgetPerson()
   pairOff();resetModel()
   aim=null;streak=0;previous=null;mark=null;stableSince=0
   if(style<0)side=0
   $('marks').replaceChildren();$('shutter').classList.remove('ready')
 }
 function cue(text,ready=false,instant=false){
   if(!current)return
   const now=performance.now()
   if(text!==bufferedCue){bufferedCue=text;bufferedAt=now}
   $('shutter').classList.toggle('ready',ready)
   const el=$('cue')
   if(!instant&&stream&&!ready&&!el.hidden&&!el.classList.contains('good')&&now-bufferedAt<105)return
   el.hidden=false
   const degrees={'←':180,'→':0,'↑':-90,'↓':90}
   const arrow=degrees[text[0]],symbol=$('motionIcon')
   symbol.hidden=arrow==null
   if(arrow!=null)symbol.style.transform='rotate('+arrow+'deg)'
   const message=arrow==null?text:text.slice(1).trim()
   if($('advice').textContent!==message)$('advice').textContent=message
   el.classList.toggle('good',ready)
 }
 function renderLevel(a){
   const meter=$('level')
   const value=sceneAngle(a.lines,a.w,a.h)
   meter.hidden=!preferences.level||value===null
   if(meter.hidden){settledAngle=null;return}
   settledAngle=stream&&settledAngle!=null?settledAngle*.6+value*.4:value
   meter.style.setProperty('--tilt',settledAngle+'deg')
   meter.classList.toggle('aligned',Math.abs(settledAngle)<1)
   meter.querySelector('span').textContent=(Math.round(settledAngle)>0?'+':'')+Math.round(settledAngle)+'°'
 }
 function rawSize(){
   const s=current===video?video:src
   return [s?.videoWidth||s?.width||1,s?.videoHeight||s?.height||1]
 }
 function viewBox(){return windowBox(...rawSize(),ratio,current===video?1:zoom,current===video ? .5 : dx,current===video ? .5 : dy)}
 function cropCanvas(s,box,max){
   const k=Math.min(1,max/Math.max(box.w,box.h))
   const c=canvas(box.w*k,box.h*k)
   g(c).drawImage(s,box.x,box.y,box.w,box.h,0,0,c.width,c.height)
   return c
 }
 function frame(max){return cropCanvas(current===video?video:src,viewBox(),max)}
 function snapshot(){
   if(!current||current===video&&video.readyState<2)return null
   return {source:frame(4096),title:stream?'拍摄取景帧':'照片取景',pt:mark,other:second,opts:{...opt},gaze:mode===1?+$('lookDir').value:0}
 }
 liveSnapshot=snapshot
 function stop(){
   stopTracks(stream)
   stream=null;video.srcObject=null;video.hidden=true;clearTimeout(timer)
 }
 const leave=()=>{dead=true;forgetPerson();request++;liveSnapshot=null;observer.disconnect();clearTimeout(ringTimer);nima.stop();stop()}
 const hidden=()=>{if(!dead&&(stream||connecting))close()}
 window.addEventListener('pagehide',hidden)
 disposed=()=>{leave();window.removeEventListener('pagehide',hidden)}
 function clear(){
   forgetPerson()
   aim=last=previous=null;streak=0;rev++;$('marks').replaceChildren();director.reset();wideGuide=false;resetUI()
 }
 function liveGuide(i){
   if(current===still&&src?.lesson===i&&zoom===1&&!ratio)return photoGuide(i)
   const vp=last?.scene.vp
   if(i!==4||!vp)return grid(i)
   const edge=ray=>100*(ray.x+.1*ray.dx)
   return '<svg class="overlay guides" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M'+edge(vp.left)+' 100 L'+vp.x*100+' '+vp.y*100+' L'+edge(vp.right)+' 100"/></svg>'
 }
 function redraw(){
   if(!last)return
   renderLevel(last)
   if(wideGuide){$('marks').innerHTML=show?grid(0):'';return}
   const t=stream?director.projected(aim,last.w,last.h):aim
   const display=stream&&waitingAI?null:t
   $('marks').innerHTML=preferences.outline?overlays(last,display,show,liveGuide):show?liveGuide(t?.style??0):''
 }
 function layout(){
   const box=viewBox()
   aspectW=box.w;aspectH=box.h
   $('shutter').disabled=false
   mountScreen()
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
     if(personHint){
       const xy=follow(previous,d,w,h,personHint)
       personHint={...personHint,x:xy.x,y:xy.y,eye:personHint.eye+xy.y-personHint.y}
     }
     if(mark)mark=follow(previous,d,w,h,mark)
     if(second)second=follow(previous,d,w,h,second)
   }
   previous=d
   if(stream)scan(d,w,h)
   const a=await job({d,w,h,opt:{...opt,second,...(stream?{personHint}: {})},seed:actualSeed(mark),mode})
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
   a.scene.gaze=(mode===1?+$('lookDir').value:0)||a.scene.gaze
   const now=performance.now()
   const personChanged=last&&a.scene.person?.kind!==last.scene.person?.kind
   const unsupported=style<0&&aim&&[3,4,7,8,10].includes(aim.style)&&!recommend(a,mode).includes(aim.style)
   if(unsupported)evidenceLostAt??=now;else evidenceLostAt=null
   if(stream&&style<0&&(personChanged||evidenceLostAt!=null&&now-evidenceLostAt>700)){
     // 只在检测类型改变或结构证据持续消失时更新，普通移动沿用原空间锚点。
     director.reset();resetModel();aim=null;options=[];evidenceLostAt=null;planKey=''
   }
   const phase=stream?director.step(a,now,d):'still'
   const motion=last&&a.valid&&last.valid?Math.hypot(last.subject.x-a.subject.x,last.subject.y-a.subject.y):0
   last=a
   if(phase==='cut'){
     drop();resetUI()
     wideGuide=false;cue('场景已变化，重新识别',false,true)
     return
   }
   if(phase==='new'){
     resetModel()
     aim=null;streak=0;stableSince=0
     if(style<0)side=0
   }
   const list=aim&&options.length?options:candidates(a,mode,6).map(row=>row.i)
   const idx=style<0?(result?.winner?.i??list[0]??0):style
   const wide=!!stream&&!aim&&mode===3&&a.scene.horizon!=null&&(!a.valid||a.subject.area>.36)&&!mark&&style<0
   if(wide&&!wideGuide)resetModel();wideGuide=wide; 
   if(a.valid&&!aim&&!wide){
     aim=target(a,idx,mode,side);options=result?.scored.map(r=>r.i)??list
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
   showEvidence(a)
   const key=wide?0:(aim?.style??idx)
   const f=a.scene
   const canGuide=wide||a.valid&&!!aim
   const readyText=stream?'推荐拍摄':'✓ 取景已就绪'
   const anchored=stream?director.projected(aim,w,h):aim
   let tip=instruction(a,anchored,mode,!stream,wide)
   if(stream&&anchored){
     if(anchored.x<0||anchored.x>1||anchored.y<0||anchored.y>1)tip='目标已在画外，向原场景取景'
     else if(tip.includes('镜头')&&!tip.includes('转动')){
       const x=anchored.x-a.subject.x,y=anchored.y-a.subject.y
       tip=Math.abs(x)>Math.abs(y)?(x>0?'→ 主体向右移':'← 主体向左移'):(y>0?'↓ 主体向下移':'↑ 主体向上移')
     }
   }
   if(a.pairLost)tip='第二主体不清晰，请重新点选'
   if(!wide&&!a.valid)tip='未找到主体，请点选'
   if(!stream&&zoom===1&&/滑块|垂直取景值/.test(tip))tip='先放大取景'
   if(waitingAI&&preferences.ai)tip='保持机位，比较候选'
   if(!tip&&stream&&(motion>.035||director.drift>.09||director.pending!=null))tip='稍停一下，稳住镜头'
   if(!stream&&tip==='放大取景'&&zoom>=2.59)tip='已到放大上限，试试重新推荐'
   if(adding)tip=mark?'点选第二个主体':'点选第一个主体'
   // 虚线引导优先判定接近，构图合适时不再追加移动、缩放、调平或测光指令。
   const guided=!!stream&&!!anchored&&!wide
   const near=shotReady.update(a,aim,anchored,now,!guided||adding||waitingAI||director.pending!=null)
   if(!guided&&!tip&&canGuide){stableSince||=now;streak++}else{stableSince=0;streak=0}
   const ready=guided?near:!!stableSince&&(!stream||now-stableSince>330&&streak>=3)
   cue(ready?readyText:tip||'保持稳定',ready,adding)
   $('fitPlan').disabled=!canGuide||!aim||ready
   $('reframeTools').hidden=!aim||!a.valid
   $('mirror').hidden=!aim||[1,4,5,7,11].includes(aim.style)
   $('liveLabel').textContent=wide?'地平线 · 推荐':!canGuide?'观察画面':portraitName(a,key)+(style<0?' · 推荐':' · 已选')
   $('coach').hidden=false
   $('phase').textContent=!canGuide?'寻找主体':ready?(stream?'推荐拍摄':'取景已就绪'):waitingAI?'比较方案':preferences.ai&&style<0?'美学增强':'取景指导'
   $('reason').textContent=wide?(f.skyDetail?'上方细节丰富，地平线靠下':'下方细节丰富，地平线靠上'):!canGuide?'点选主体可减少自动选区跳动':style===4&&!f.vp?'手动参考，未检测到可靠引导线':aim.reason
   $('why').textContent=(a.valid?'主体占比 '+fmt(a.subject.area)+' · ':'')+'左右明暗相似度 '+fmt(f.mirror)+' · 高亮占比 '+fmt(f.bright)+(f.horizon!=null?' · 水平候选偏角 '+f.angle+'°':'')+'。实线为当前边界，虚线为目标参考。'
   const eligible=stream&&canGuide?recommend(a,mode):list
   const menu=canGuide&&!wide?[key,...options.filter(i=>i!==key&&eligible.includes(i))]:[]
   const nextKey=menu.join(',')+'|'+style+'|'+!!a.scene.portrait+'|'+a.scene.gaze
   if(nextKey!==planKey){
     planKey=nextKey
     $('plans').classList.toggle('more',menu.length>3);$('plans').style.setProperty('--plans',Math.max(1,menu.length));$('plans').scrollLeft=0
     $('plans').innerHTML=menu.map((i,j)=>'<button data-plan="'+i+'" class="'+(j?'':'chosen')+'" aria-pressed="'+(!j)+'"><canvas width="126" height="84"></canvas><span>'+portraitName(a,i)+'</span></button>').join('')
   }

   if(now-previewAt>450||!stream||$('plans').firstElementChild?.title===''){
     previewAt=now
     for(const b of $$('#plans button')){
       const plan=+b.dataset.plan,t=plan===key?aim:target(a,plan,mode,side)
       const mini=b.querySelector('canvas'),ctx=g(mini)
       const box=bounds(a.subject,t)
       mini.width=Math.round(84*w/h);ctx.drawImage(c,box.x*w,box.y*h,w*box.size,h*box.size,0,0,mini.width,84)
       const scored=result?.scored.find(row=>row.i===plan)
       b.title=(scored?'NIMA '+scored.ai.toFixed(1)+' · ':'')+explain(a,plan)
       b.querySelector('span').textContent=portraitName(a,plan)+(scored?' '+scored.ai.toFixed(1):'')
     }
   }
   redraw()
  }catch(e){if(!dead&&v===rev&&current){if(!stream||!aim){director.reset();drop();resetUI()}cue('暂时无法分析，请重新选择主体',false,true)}}
  finally{running=false;if(!dead&&stream)schedule(24)}
 }
 function refresh(){clear();schedule()}
 function stillView(){
   stop();current=still;still.hidden=false;$('pan').hidden=false
   const c=frame(1400);still.width=c.width;still.height=c.height;g(still).drawImage(c,0,0)
   showLive(still);displayZoom();schedule()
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
function waiting(text,heading='准备取景'){
  state(connecting?'connecting':'idle',connecting?'请求授权':'')
  $('cameraHeading').textContent=heading;$('cameraNote').textContent=text
  $('shutter').disabled=connecting;shutter(connecting?'等待':'开启')
  $('shutter').setAttribute('aria-label','开启相机')
  power(connecting?'取消连接':'开启相机')
  $('enable').textContent=connecting?'取消连接':'开启相机'
  $('resume').hidden=!src||connecting
}
function stopTracks(s){
 for(const t of s?.getTracks()||[]){t.onended=null;t.stop()}
}
function showLive(s){
 const liveNow=s===video
 state(liveNow?'live':'photo',liveNow?'实时取景':'照片练习')
 $('fullRes').hidden=!liveNow||!window.ImageCapture||!window.ImageCapture.prototype.takePhoto
 if($('fullRes').hidden)$('hq').checked=false
 shutter(liveNow?'拍照':'取景')
 $('shutter').setAttribute('aria-label',liveNow?'拍照':'使用取景结果')
 power(liveNow?'关闭相机':'开启相机')
 layout()
}
function failure(msg){
 stop();current=null;connecting=false;clear();still.hidden=true
 waiting(msg,'无法实时取景')
 state('error','相机未连接')
 $('enable').textContent='重试相机'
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

 if(src){pairOff();mark=translatePoint(seed,windowBox(src.width,src.height),windowBox(src.width,src.height,ratio));zoom=1;dx=dy=.5;stillView()}
}
function nativeCapture(){
 if(stream||connecting)close()
 const input=$('takeFile')
 input.setAttribute('capture',facing)
 input.value='';input.click()
}
 function useSettings(id,key){
   $(id).checked=preferences[key]
   $(id).onchange=()=>{preferences[key]=$(id).checked;show=preferences.grid;redraw()}
 }
 useSettings('gridToggle','grid');useSettings('contours','outline');useSettings('levelToggle','level')
 $('settings').onclick=()=>$('prefs').showModal()
 $('dismiss').onclick=()=>$('prefs').close()
 $('album').onclick=()=>$('picker').showModal()
 $('dismissPicker').onclick=()=>$('picker').close()
 $('pickPhoto').onclick=()=>$('picker').showModal()
 $('library').onclick=()=>{$('picker').close();upload(2)}
 for(const id of ['prefs','picker'])$(id).onclick=e=>{
   if(e.target===$(id)){
     const r=e.target.getBoundingClientRect()
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()
   }
 }
 $('start').onclick=()=>stream||connecting?close():start()
 $('enable').onclick=()=>connecting?close():start()
 $('native').onclick=()=>{$('picker').close();nativeCapture()}
 $('takeFile').onchange=e=>readFile(e.target.files?.[0],4,true)
 $('resume').onclick=close
 video.onresize=()=>{
   if(current===video&&video.videoWidth>15&&video.videoHeight>15)layout()
 }
 $('flip').onclick=()=>{if(stream)facing=facing==='environment'?'user':'environment';start()}
 $('modePick').onclick=e=>{
   const b=e.target.closest('[data-scene]')
   if(!b||mode===+b.dataset.scene&&style<0)return
   mode=+b.dataset.scene;syncMode();style=-1;side=0;$('style').value=-1;refresh()
 }
 $('style').onchange=e=>{style=+e.target.value;side=0;refresh()}
 function choose(i){style=i;side=0;$('style').value=style;refresh()}
 $('plans').onclick=e=>{
   const card=e.target.closest('[data-plan]')
   if(!card)return
   const i=+card.dataset.plan
   if(i===aim?.style&&style===i){choose(-1);return}
   choose(i)
 }
 $('mirror').onclick=()=>{
   if(!aim)return
   if(style<0){style=aim.style;$('style').value=style}
   side=aim.x>=.5?-1:1;refresh()
 }
 $('relock').onclick=()=>{choose(-1);note('已重新推荐')}
 $('unseed').onclick=()=>{pairOff();mark=null;opt.method='auto';$('algo').value='auto';refresh();$('prefs').close()}
 bindParams(refresh)
 $('pair').onclick=()=>{
   $('prefs').close()
   if(adding||second){pairOff();refresh();return}
   adding=true;$('pair').textContent='取消添加'
   cue(mark?'点选第二个主体':'点选第一个主体',false,true)
 }
 let gesture=null,ignoreTap=false
 screen.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   ignoreTap=false
   if(current!==still)return
   screen.setPointerCapture(e.pointerId)
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY,zoom,dx,dy,rect:screen.getBoundingClientRect()}
 }
 screen.onpointermove=e=>{
   const p=gesture
   if(current!==still||p?.id!==e.pointerId)return
   const mx=e.clientX-p.x,my=e.clientY-p.y
   if(!ignoreTap&&Math.hypot(mx,my)<5)return
   ignoreTap=true
   screen.classList.add('moving')
   const b=windowBox(src.width,src.height,ratio,p.zoom)
   const needsRoom=(Math.abs(mx)>=Math.abs(my)?src.width-b.w:src.height-b.h)<.01
   if(needsRoom&&!p.extra)p.extra=1.2
   const z=Math.max(p.zoom,p.extra||1),box=windowBox(src.width,src.height,ratio,z)
   const x=src.width>box.w?p.dx-mx/p.rect.width*box.w/(src.width-box.w):.5
   const y=src.height>box.h?p.dy-my/p.rect.height*box.h/(src.height-box.h):.5
   setCrop(z,x,y)
 }
 screen.onlostpointercapture=()=>{gesture=null;screen.classList.remove('moving')}
 screen.onwheel=e=>{
   if(current!==still)return
   e.preventDefault()
   const pt=point(e,screen),b=viewBox(),z=clamp(zoom*Math.exp(-e.deltaY*.0014),1,2.6)
   const box=windowBox(src.width,src.height,ratio,z)
   setCrop(z,src.width>box.w?(b.x+pt.x*(b.w-box.w))/(src.width-box.w):.5,src.height>box.h?(b.y+pt.y*(b.h-box.h))/(src.height-box.h):.5)
 }
 screen.onclick=e=>{
   if(ignoreTap){ignoreTap=false;return}
   if(!current)return
   const p=point(e,screen),ring=$('tapRing')
   ring.style.left=(p.x*100)+'%';ring.style.top=(p.y*100)+'%';ring.hidden=false
   clearTimeout(ringTimer);ringTimer=setTimeout(()=>{ring.hidden=true},650)
   if(adding&&mark){second=p;adding=false;$('pair').textContent='移除第二主体'}
   else if(adding){mark=p;note('再点选第二个主体')}
   else{pairOff();mark=p}
   refresh()
 }
 function displayZoom(){
   for(const [id,val] of [['z',zoom],['px',dx],['py',dy]]){
     $(id).value=val;$('n'+id).textContent=id==='z'?val.toFixed(2)+'×':Math.round(val*100)+'%'
   }
   if(current===still){
     const box=viewBox()
     $('px').disabled=box.w>=src.width-.01;$('py').disabled=box.h>=src.height-.01
   }
 }
 function setCrop(z,x,y){
   const prev=viewBox()
   zoom=clamp(z,1,2.6);dx=clamp(x);dy=clamp(y)
   const nextBox=viewBox()
   mark=translatePoint(mark,prev,nextBox);second=translatePoint(second,prev,nextBox)
   if(!mark||(!second&&!adding))pairOff()
   displayZoom();rev++;stillView()
 }
 function aspectName(){
   $('ratioPick').value=String(ratio)
   $('aspect').textContent=ratio?$('ratioPick').selectedOptions[0].textContent:'原幅'
 }
 function aspectChange(){
   ratio=preferences.ratio=+$('ratioPick').value;aspectName()
   mark=null;pairOff();zoom=1;dx=dy=.5;displayZoom();clear()
   if(current===video){showLive(video);schedule()}
   else if(current)stillView()
 }
 $('aspect').onclick=()=>{const el=$('ratioPick');el.selectedIndex=(el.selectedIndex+1)%el.options.length;aspectChange()}
 $('ratioPick').onchange=aspectChange;aspectName()
 for(const k of ['px','py','z'])$(k).oninput=()=>setCrop(+$('z').value,+$('px').value,+$('py').value)
 $('fitPlan').onclick=()=>{
   if(!last?.valid||!aim||!current||stream)return
   const box=bounds(last.subject,aim),prev=viewBox(),[w,h]=rawSize(),z=Math.min(2.6,zoom/box.size)
   const nextBox=windowBox(w,h,ratio,z)
   const x=w-nextBox.w>.01?(prev.x+box.x*prev.w)/(w-nextBox.w):.5
   const y=h-nextBox.h>.01?(prev.y+box.y*prev.h)/(h-nextBox.h):.5
   setCrop(z,x,y)
 }
 $('resetPan').onclick=()=>{clear();setCrop(1,.5,.5)}
 displayZoom()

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
     if(Math.abs(img.width/img.height/(video.videoWidth/video.videoHeight)-1)<.045&&img.width>video.videoWidth){
       shot=cropCanvas(img,windowBox(img.width,img.height,ratio),Math.min(8192,Math.sqrt(16000000/(img.width*img.height))*Math.max(img.width,img.height)))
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
 $('shutter').onclick=()=>capture(4)
 $('analyseLive').onclick=()=>{if(current)navigate(6)}
 if(src){mark=translatePoint(seed,windowBox(src.width,src.height),windowBox(src.width,src.height,ratio));stillView()}
 else if(cameraSupport())failure(cameraSupport())
 else waiting('开启相机获得实时指导，或从相册选择一张照片练习。')
}
function editor(main){
 main.innerHTML=`<div class="bar"><strong>Photo Lab</strong><span id="fileName"></span><div class="row">${['实时拍摄','系统相机'].includes(title)?btn('directSave','保存原片','outline')+btn('retake','重拍'):''}${btn('reset','全部复位')}${go(6,'算法实验室'+actionIcon('next'))}${btn('export','导出'+actionIcon('download'),'primary')}</div></div>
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
  const limitX=(box.clientWidth+k*result.width*zoom)/2-Math.min(70,k*result.width*.4),limitY=(box.clientHeight+k*result.height*zoom)/2-Math.min(70,k*result.height*.4)
  tx=clamp(tx,-limitX,limitX)
  ty=clamp(ty,-limitY,limitY)
  paper.style.transform=`translate(${tx}px,${ty}px) scale(${zoom})`
  $('fit').textContent=Math.round(zoom*100)+'%'
 }
 const resize=new ResizeObserver(layout);resize.observe(paper.parentElement)
 function fit(){zoom=1;tx=ty=0;layout()}
 $('fit').title='居中并恢复预览';paper.ondblclick=()=>{if(!special&&!compare)fit()}
 paper.onwheel=e=>{if(special||compare)return;e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),1,4);layout()}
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
   `<details><summary>算法原理 · ${['光影','色彩','细节','景深','预设','几何变换'][tab]}</summary><p>${explanations[tab]}</p>${go(6,'查看原片分析 →','link')}</details><p class="hint">双击参数恢复默认值</p>`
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
   if(locked||!e.isPrimary||e.button!==0)return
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
   else if(tab===5&&zoom===1){const r=geometry(src.width,src.height,o);drag.cx=r.x;drag.cy=r.y}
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
     const rect=paper.getBoundingClientRect()
     if(!drag.moved){
       if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
       remember('裁剪位置');drag.moved=true
       const r=geometry(src.width,src.height,o)
       if(o.zoom===1&&(Math.abs(e.clientX-drag.x)>Math.abs(e.clientY-drag.y)?r.cw>=r.W-.01:r.ch>=r.H-.01)){
         o.zoom=1.2;$('zoom').value=o.zoom;$('nzoom').textContent='1.20'
       }
     }
     const r=geometry(src.width,src.height,o),mx=(drag.x-e.clientX)*r.cw/rect.width,my=(drag.y-e.clientY)*r.ch/rect.height
     o.cx=drag.cx+(mx*Math.cos(r.angle)-my*Math.sin(r.angle))/r.W
     o.cy=drag.cy+(mx*Math.sin(r.angle)+my*Math.cos(r.angle))/r.H
     const actual=geometry(src.width,src.height,o);o.cx=actual.x;o.cy=actual.y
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



