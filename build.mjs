// 从同一套 ESM 源文件构建单页。所有样图、CSS 和 Worker 均内联，支持双击与仓库子目录。
import {mkdir,readFile,writeFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
const read=path=>readFile(path,'utf8')
const js=async name=>(await read('src/'+name+'.js')).replace(/^import .+$/gm,'').replace(/^export /gm,'')
const css=await read('src/style.css')
const image=(await readFile('public/plates.jpg')).toString('base64')
const cv=await js('director')+'\n'+await js('vision')+'\n'+await js('edit')
const worker=cv+'\n'+await js('worker')
const program=cv+'\n'+await js('app')+'\n'+
 `const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:"text/javascript"}))
 mount(document.getElementById('studio'),'data:image/jpeg;base64,${image}',()=>new Worker(url),null)`
new Function(program)
new Function(worker)
const html=(await read('index.html')).replace('<link rel="stylesheet" href="./src/style.css">',()=>'<style>'+css+'</style>').replace(/<script type="module".*?<\/script>/,()=>'<script>\n"use strict";\n'+program+'\n</script>')
await writeFile('dist/index.html',html)
await writeFile('dist/.nojekyll','')
console.log('FrameLab offline build',Buffer.byteLength(html),'bytes')

