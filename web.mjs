import './build.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const html=await readFile('dist/index.html','utf8')
const tag='<script type="text/plain" id="inference">'
const a=html.indexOf(tag),b=html.indexOf('</script>',a)
if(a<0||b<a)throw new Error('Missing model')
const data=html.slice(a+tag.length,b)
const target='web/'
await mkdir(target,{recursive:true})
const files=[]
for(let i=0;i<4;i++){
 const file='nima-'+i+'.txt'
 await writeFile(target+file,data.slice(Math.floor(i*data.length/4),Math.floor((i+1)*data.length/4)))
 files.push(file)
}
const web=(html.slice(0,a)+html.slice(b+9)).replace("function embeddedNima(){return document.getElementById('inference').textContent}", "async function embeddedNima(){return (await Promise.all("+JSON.stringify(files)+".map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('无法载入模型');return r.text()}))).join('')}")
await writeFile(target+'index.html',web)

