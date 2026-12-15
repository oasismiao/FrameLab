import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {bundle} from './pack-ai.mjs'
await mkdir('dist',{recursive:true})
const read=path=>readFile(path,'utf8')
const js=async name=>(await read('src/'+name+'.js')).replace(/^import .+$/gm,'').replace(/^export /gm,'')
const css=await read('src/style.css')
const image=(await readFile('public/plates.jpg')).toString('base64')
const cv=await js('director')+'\n'+await js('vision')+'\n'+await js('edit')
const worker=cv+'\n'+await js('worker')
const program=cv+'\n'+await js('aesthetic')+'\n'+await js('experiment')+'\n'+await js('lab')+'\n'+await js('app')+'\n'+
 `function embeddedNima(){return document.getElementById('inference').textContent}
 const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:"text/javascript"}))
 mount(document.getElementById('studio'),'data:image/jpeg;base64,${image}',()=>new Worker(url),null)`
new Function(program)
new Function(worker)
const payload=await bundle()
const legal=(await Promise.all(['ATTRIBUTION.md','vendor/idealo.txt','vendor/ort-license.txt'].map(read))).join('\n\n')
if(/<\/script/i.test(payload+legal+program))throw Error('Unexpected embedded closing tag')
const html=(await read('index.html')).replace('<link rel="stylesheet" href="./src/style.css">',()=>'<style>'+css+'</style>').replace(/<script type="module".*?<\/script>/,()=>'<script type="text/plain" id="legal">'+legal+'</script><script type="text/plain" id="inference">'+payload+'</script><script>\n"use strict";\n'+program+'\n</script>')
await writeFile('dist/index.html',html)
await writeFile('dist/.nojekyll','')
console.log('FrameLab offline build',Buffer.byteLength(html),'bytes')

// 另存不含推理引擎、权重或许可载荷的独立课堂演示。
const classic=html.replace('<script type="text/plain" id="legal">'+legal+'</script>','')
 .replace('<script type="text/plain" id="inference">'+payload+'</script>','')
 .replace('function localNima(){'+(await js('aesthetic')).split('function localNima(){')[1],
   'function localNima(){return {stop(){},busy:false}}\n')
 .replace("function embeddedNima(){return document.getElementById('inference').textContent}",'')
 .replace('<option value="1">混合增强</option><option value="2">对照实验</option>','')
 .replace('op(engines.map(x=>[x]),0)','op([[engines[0]]],0)')
 .replace('辅助模型使用 idealo MobileNet NIMA / AVA，浏览器本地推理。图像不会上传。','课堂版 · 仅使用传统图像处理，未包含模型和推理引擎。')
 .replace(/NIMA 根据 10 档概率.*?对照模式保持传统排序。/,'')
 .replace('class="link" id="license"','hidden id="license"')
 .replaceAll('Edition 3.0','Edition 3.0 · 课堂版')
 .replace('<title>FrameLab 3.0','<title>FrameLab 3.0 课堂版')
 .replace("model:'idealo NIMA AVA MobileNet 0.07'","model:null")
if(classic.length>1000000||classic.includes('ort.InferenceSession')||classic.includes('vendor/inference.js'))throw Error('Classroom bundle includes model code')
await writeFile('dist/classroom.html',classic)

