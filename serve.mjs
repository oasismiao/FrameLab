import './build.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const types={js:'text/javascript',css:'text/css',jpg:'image/jpeg',html:'text/html'}
const port=Number(process.env.PORT||5173)
createServer(async(req,res)=>{
 try{
 const raw=new URL(req.url,'http://localhost').pathname
 const name=raw.endsWith('/')?'index.html':raw.split('/').pop()
 if(!/^[a-z0-9-]+\.(js|css|jpg|html)$/.test(name))throw Error()
 const data=await readFile('dist/'+name)
 res.writeHead(200,{'Content-Type':types[name.split('.').pop()],'Cache-Control':'no-store'})
 res.end(data)
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(port,'127.0.0.1',()=>console.log('FrameLab http://127.0.0.1:'+port+'/'))
