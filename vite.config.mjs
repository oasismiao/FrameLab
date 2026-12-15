import {bundle} from './pack-ai.mjs'
import {readFile} from 'node:fs/promises'
// 用于可选的 Vite 入口。离线单页由 build.mjs 直接内嵌相同载荷。
export default {plugins:[{
 name:'framelab-local-worker',
 configureServer(server){
  server.middlewares.use('/vendor/inference.js',async(req,res,next)=>{
   try{res.setHeader('Content-Type','text/javascript');res.end(await bundle())}
   catch(e){next(e)}
  })
 },
 async generateBundle(){
   this.emitFile({type:'asset',fileName:'vendor/inference.js',source:await bundle()})
   for(const f of ['ATTRIBUTION.md','vendor/idealo.txt','vendor/ort-license.txt','vendor/detectors-license.txt']){
     this.emitFile({type:'asset',fileName:f,source:await readFile(f)})
   }
 }
}]}
