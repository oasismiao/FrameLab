import {mount} from './app.js'
mount(document.getElementById('studio'),'./plates.jpg',()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),null)
