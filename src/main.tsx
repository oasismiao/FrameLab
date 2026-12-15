import React,{useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {mount} from './app.js'
// 可选扩展入口。按需加载 OpenCV 用于和自写的 Canny 对照。
async function loadCV(){
 const {default:mod}=await import('@techstark/opencv-js')
 return await mod
}
function FrameLab(){
 const el=useRef<HTMLDivElement>(null)
 useEffect(()=>mount(el.current!, './plates.jpg',()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),loadCV),[])
 return <div ref={el}/>
}
createRoot(document.getElementById('studio')!).render(<FrameLab/>)
