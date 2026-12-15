import {analyze} from './vision.js'
import {processPhoto} from './edit.js'
self.onmessage=({data:p})=>{
 try{
   const answer=p.edit?processPhoto(p):analyze(p.d,p.w,p.h,p.opt,p.seed,p.mode,!!p.detail)
   const buffers=p.edit?[answer.result.data.buffer,...(answer.original?[answer.original.data.buffer]:[])]:[answer.mask.buffer]
   self.postMessage(answer,buffers)
 }catch(e){self.postMessage({error:e.message})}
}
