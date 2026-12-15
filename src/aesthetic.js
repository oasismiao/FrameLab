// 仅在用户主动选择对照或混合时创建。所有资源来自内联数据或随包的 vendor 目录。
export function localNima(){
 let worker=null,URLsrc,active=null,count=0
 const stop=()=>{
   worker?.terminate();worker=null
   if(URLsrc)URL.revokeObjectURL(URLsrc)
   URLsrc=null
   if(active){clearTimeout(active.timer);active.reject(Error('推理已停止'));active=null}
 }
 const run=async images=>{
   if(active)throw Error('上一组取景仍在评分')
   if(!worker){
     const code=typeof embeddedNima==='function'?await embeddedNima():await fetch('./vendor/inference.js').then(r=>r.text())
     URLsrc=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
     worker=new Worker(URLsrc)
     worker.onerror=e=>{e.preventDefault();stop()}
     worker.onmessage=({data})=>{
       if(!active||active.id!==data.id)return
       const task=active;active=null;clearTimeout(task.timer)
       if(data.error){stop();task.reject(Error(data.error))}
       else task.resolve(data.values)
     }
   }
   return new Promise((resolve,reject)=>{
     const id=++count
     active={resolve,reject,id,timer:setTimeout(stop,40000)}
     worker.postMessage({id,images},images.map(x=>x.buffer))
   })
 }
 return {run,stop,get busy(){return !!active}}
}

