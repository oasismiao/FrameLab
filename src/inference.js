// Dedicated worker, one CPU thread. NHWC RGB pixels -> NCHW, range [-1,1].
let session
async function loadNima(){
 const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0))
 const libURL=URL.createObjectURL(new Blob([atob(files.module).replace('(new URL("ort-wasm-simd-threaded.wasm",import.meta.url)).href', '"inline.wasm"')],{type:'text/javascript'}))
 ort.env.wasm.numThreads=1
 ort.env.wasm.wasmPaths={mjs:libURL}
 ort.env.wasm.wasmBinary=bytes(files.wasm)
 const model=bytes(files.graph)
 files=null
 try{return await ort.InferenceSession.create(model,{executionProviders:['wasm']})}
 finally{URL.revokeObjectURL(libURL)}
}
self.onmessage=async({data:{id,images}})=>{
 try{
   session??=await loadNima()
   const values=[]
   for(const pixels of images){
     const n=224*224,x=new Float32Array(3*n)
     for(let i=0;i<n;i++)for(let c=0;c<3;c++)x[c*n+i]=pixels[4*i+c]/127.5-1
     const {scores}=await session.run({rgb:new ort.Tensor('float32',x,[1,3,224,224])})
     const probs=Array.from(scores.data)
     if(probs.length!==10||!probs.every(Number.isFinite)||Math.abs(probs.reduce((a,b)=>a+b,0)-1)>.001)throw Error('分布无效')
     values.push({probs,mean:probs.reduce((v,p,i)=>v+p*(i+1),0)})
   }
   self.postMessage({id,values})
 }catch(e){self.postMessage({id,error:e.message})}
}

