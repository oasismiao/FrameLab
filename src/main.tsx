import './camera.css'
import credits from './credits.json'
import React,{useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {mount} from './app.js'
function FrameLab(){
 const el=useRef<HTMLDivElement>(null)
 useEffect(()=>mount(el.current!, './plates.jpg',()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),credits.map((c,i)=>({...c,src:'./studies/'+i+'.jpg'}))),[])
 return <div ref={el}/>
}
createRoot(document.getElementById('studio')!).render(<FrameLab/>)

