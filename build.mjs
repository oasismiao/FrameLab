import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {bundle} from './pack-ai.mjs'
await mkdir('dist',{recursive:true})
const read=path=>readFile(path,'utf8')
const js=async name=>(await read('src/'+name+'.js')).replace(/^import .+$/gm,'').replace(/^export /gm,'')
const css=await read('src/style.css')+'\n'+await read('src/camera.css')
const image=(await readFile('public/plates.jpg')).toString('base64')
const credits=JSON.parse(await read('src/credits.json'))
const works=await Promise.all(credits.map(async (c,i)=>({...c,src:'data:image/jpeg;base64,'+(await readFile('public/studies/'+i+'.jpg')).toString('base64')})))
const cv=await js('detectors')+'\n'+await js('people')+'\n'+await js('director')+'\n'+await js('vision')+'\n'+await js('edit')
const worker=cv+'\n'+await js('worker')
const program=await js('camera')+'\n'+cv+'\n'+await js('aesthetic')+'\n'+await js('experiment')+'\n'+await js('lab')+'\n'+await js('app')+'\n'+
 `function embeddedNima(){return document.getElementById('inference').textContent}
 const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:"text/javascript"}))
 mount(document.getElementById('studio'),'data:image/jpeg;base64,${image}',()=>new Worker(url),${JSON.stringify(works)})`
new Function(program)
new Function(worker)
const payload=await bundle()
const legal=(await Promise.all(['ATTRIBUTION.md','vendor/idealo.txt','vendor/ort-license.txt','vendor/detectors-license.txt','vendor/noto-serif-sc-OFL.txt'].map(read))).join('\n\n')
if(/<\/script/i.test(payload+legal+program))throw Error('Unexpected embedded closing tag')
const html=(await read('index.html')).replace('<link rel="stylesheet" href="./src/style.css">',()=>'<style>'+css+'</style>').replace(/<script type="module".*?<\/script>/,()=>'<script type="text/plain" id="legal">'+legal+'</script><script type="text/plain" id="inference">'+payload+'</script><script>\n"use strict";\n'+program+'\n</script>')
await writeFile('dist/index.html',html)
await writeFile('dist/.nojekyll','')
console.log('FrameLab offline build',Buffer.byteLength(html),'bytes')

