// 单一画幅计算同时用于预览、分析、取景导出与高清回退。
export function windowBox(width,height,ratio=0,z=1,x=.5,y=.5){
 const w=(ratio?Math.min(width,height*ratio):width)/z
 const h=(ratio?Math.min(height,width/ratio):height)/z
 return {x:(width-w)*x,y:(height-h)*y,w,h}
}
export function translatePoint(pt,from,to){
 if(!pt)return null
 const x=(pt.x*from.w+from.x-to.x)/to.w,y=(pt.y*from.h+from.y-to.y)/to.h
 return x<0||x>=1||y<0||y>=1?null:{x,y}
}
export function sceneAngle(lines,w,h){
 const horizontals=lines.filter(l=>Math.abs(l.deg-90)<=12&&l.votes>=w*.34&&Math.abs((l.rho-l.a*w/2)/l.b/h-.5)<.39)
 if(!horizontals.length)return null
 return horizontals[0].deg-90
}
const glyphs={
 tune:'M4 7h6m4 0h6M4 17h10m4 0h2M14 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 flip:'M4 9a8.7 8.7 0 0 1 14-3l2 2M20 3v5h-5M20 15a8.7 8.7 0 0 1-14 3l-2-2M4 21v-5h5M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 camera:'M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 5 5 4-4 4 4M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
 refresh:'M20 10a8.5 8.5 0 1 0-1 7M20 4v6h-6',
 mirror:'M12 3v18M9 7l-7 5 7 5V7m6 0 7 5-7 5V7',
 shine:'M10 3c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9M19 2v6m-3-3h6',
 close:'M6 6l12 12M6 18 18 6',
 aim:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 arrow:'M4 12h16m-7-7 7 7-7 7',
 next:'M9 6l6 6-6 6',
 download:'M12 4v11m-4-4 4 4 4-4M5 16v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3',
 stop:'M6 6h12v12H6z'
}
export function glyph(key){
 return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[key]}"/></svg>`
}
export function actionIcon(key){return '<span class="actionIcon actionIcon--'+key+'">'+glyph(key)+'</span>'}
export function lensButton(id,key,text,label=false){
 return `<button type="button" id="${id}" class="lensBtn" aria-label="${text}" title="${text}">${glyph(key)}${label?'<span>'+text+'</span>':''}</button>`
}
export function cameraTemplate({modes,styleSelect,params,slider,enhanced}){
 const icon=lensButton
 const check=(id,name,checked=true)=>`<label class="switchline">${name}<input type="checkbox" id="${id}" ${checked?'checked':''}></label>`
 return `<section class="viewfinder" data-status="idle">
 <div class="cameraTop">
   <button id="start"><i></i><span>开启相机</span></button>
   <span id="sourceState" role="status">准备取景</span>
   <div class="topTools"><button id="aspect" title="切换画幅" aria-label="切换画幅">原幅</button>
   <button id="liveEngine" class="lensBtn" role="switch" aria-checked="false" aria-label="美学增强" title="美学增强" ${enhanced?'':'hidden'}>${glyph('shine')}美学增强</button>
   ${icon('settings','tune','拍摄设置')}</div>
 </div>
 <div class="stage">
   <div id="screen" hidden><video id="video" muted autoplay playsinline webkit-playsinline hidden></video><canvas id="still" hidden></canvas><div id="marks"></div><div id="tapRing" hidden></div></div>
   <div id="welcome">
     <div class="corners" aria-hidden="true"></div>
     <div class="hello">${glyph('aim')}<h2 id="cameraHeading">准备取景</h2>
     <p id="cameraNote">开启相机获得实时指导，或从相册选择一张照片练习。</p>
     <div class="row"><button id="enable" class="primary">开启相机</button><button id="pickPhoto">相册 / 系统拍摄</button><button id="resume" hidden>返回原图</button></div></div>
   </div>
   <div id="level" hidden><div><i></i></div><span></span></div>
   <div id="evidence" hidden></div>
   <div id="cue" hidden role="status"><i id="motionIcon">${glyph('arrow')}</i><span id="advice"></span></div>
   <div id="reframeTools" hidden>${icon('relock','refresh','重新推荐') }${icon('mirror','mirror','留白换侧')}</div>
 </div>
 <section id="rail">
   <div id="coach" hidden>
    <div class="intent"><small id="phase"></small><strong id="liveLabel"></strong><p id="reason"></p></div>
    <div id="plans" aria-label="候选取景预览"></div>
   </div>
   <div id="pan" hidden>${slider('z','放大',1,2.6,1,.01)}${slider('px','水平',0,1,.5,.01)}${slider('py','垂直',0,1,.5,.01)}<button id="fitPlan">应用当前取景</button><button id="resetPan">还原</button></div>
 </section>
 <div class="captureDock">
    <div id="modePick" role="group" aria-label="拍摄模式">${[1,2,0,3,4].map(i=>'<button data-scene="'+i+'">'+modes[i][0]+'</button>').join('')}</div>
    <div class="actions">${icon('album','photo','相册',true)}<button id="shutter" aria-label="开启相机"><span>开启</span></button>${icon('flip','flip','翻转',true)}</div>
 </div>
 <input type="file" id="takeFile" accept="image/*" capture="environment" hidden>
 <dialog id="picker" class="camSheet"><div class="sheetTitle"><h2>照片来源</h2>${icon('dismissPicker','close','关闭')}</div>
  <button id="library" class="sourceChoice">${glyph('photo')}<span>从相册选择<small>载入照片，在原图内练习取景</small></span></button>
  <button id="native" class="sourceChoice">${glyph('camera')}<span>系统拍摄或选图<small>直接进入暗房，系统相机中不显示辅助线</small></span></button>
 </dialog>
 <dialog id="prefs" class="camSheet">
   <div class="sheetTitle"><h2>拍摄设置</h2>${icon('dismiss','close','完成')}</div>
   <div class="option"><label>画幅<select id="ratioPick"><option value="0">原始画幅</option><option value="1">1:1</option><option value="1.3333333333333333">4:3</option><option value="0.75">3:4</option><option value="1.7777777777777777">16:9</option><option value="0.5625">9:16</option></select></label><label>构图策略${styleSelect()}</label></div>
   <label id="gazeRow">人像朝向<select id="lookDir"><option value="0">未指定</option><option value="-1">人物朝左</option><option value="1">人物朝右</option></select></label>
   <div class="camChecks">${check('gridToggle','构图辅助线')}${check('contours','主体与目标轮廓')}${check('levelToggle','画面水平参考')}<div id="fullRes" hidden>${check('hq','高清拍照',false)}</div></div>
   <p>自动和人像模式会检测人脸与直立行人。未识别时可点选人物，侧脸朝向可手动修正。美学增强用 NIMA 对最多 6 幅不同取景评分，缩略图数字为美学分。参考传统分和同组美学分差重新排序，手选构图时暂停评分。</p><p>拖动照片可调整取景。原幅没有移动空间时会放大至 1.2 倍，点「还原」恢复。</p><p>白色实线标记当前主体，金色虚线标出场景中的建议位置。主体接近虚线时，快门变绿并显示「推荐拍摄」。轻微移动时虚线跟随背景，换景稳定后重新推荐。水平参考来自画面中的长直线。</p>
   <div id="subjectTools"><h3>主体选择</h3><div class="row"><button id="unseed">自动选择主体</button><button id="pair">添加第二主体</button></div></div>
   <details><summary>高级选区设置</summary>${params()}<p id="why"></p></details>
   <button id="analyseLive" class="openAnalysis" disabled>在算法实验室查看这一帧${actionIcon('next')}</button>
 </dialog>
 </section>`
}
