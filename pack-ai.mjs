import {readFile} from 'node:fs/promises'
const data=async name=>(await readFile('vendor/'+name)).toString('base64')
export async function bundle(){
 const parts={graph:await data('nima.onnx'),wasm:await data('ort-wasm-simd-threaded.wasm'),module:await data('ort-wasm-simd-threaded.mjs')}
 const ort=(await readFile('vendor/ort.wasm.min.js','utf8')).replace(/\/\/# sourceMappingURL=.*/g,'')
 return ort+'\nlet files='+JSON.stringify(parts)+'\n'+await readFile('src/inference.js','utf8')
}
