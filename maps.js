// AMap's official key-free iframe. Only coordinates and short public labels enter its URL.
import {I} from './icons.js?v=2'
const root='https://www.amap.com/ssr/embed/'
const place=(p,label=p.name)=>[...p.pos,label.replace(/[|,]/g,' ')].join(',')
function page(path,params){
  const url=new URL(root+path)
  for(const [k,v] of Object.entries({...params,platform:'pc',src:'jinju-map'}))url.searchParams.set(k,v)
  return url.toString()
}
export const direction=(from,to,ride=false)=>page('dir',{from:place(from),to:place(to,to.exit?to.name+'站'+to.exit:to.name),type:ride?'ride':'walk',...(ride?{ride_type:'elebike'}:{})})
export function locations(points,color='007c64',zoom){
 if(!points.length)return page('view',{center:'116.459,39.940',zoom:'13'})
 if(points.length>10)throw Error('单页最多 10 个地图点')
 const tight=matchMedia('(max-width:800px)').matches||points.length>=9
 const dpr=window.devicePixelRatio||1
 const size=dpr>2.3?'large':dpr>1.5?(tight?'medium':'large'):dpr>1.1?(tight?'small':'medium'):tight?'mini':'small'
 return page('marker',{markers:points.map(v=>place(v,v.label||v.name)).join('|'),simple:'1',order:'1',card:'floating',pin:'default-' + size + '-#'+color,...(zoom?{zoom}:{})})
}
export function mapRent(r){return (r.estimate&&!r.fromPrice?'约':'')+'¥'+r.rent+(r.fromPrice?'+':'')}
export function groupPins(rows,mode){
 const pins=new Map()
 for(const x of rows){
   const loc=mode==='metro'?x.stop:mode==='kindergarten'?x.g:x.place
   const id=mode==='home'?x.area:loc.id
   if(!pins.has(id))pins.set(id,{...loc,number:pins.size+1,items:[],key:id})
   pins.get(id).items.push(x)
 }
 for(const p of pins.values()){
   const n=p.items.length
   const low=Math.min(...p.items.map(x=>x.rent))
   const item=p.items.find(x=>x.rent===low)
   const rent=mapRent(item)+(n>1&&!item.fromPrice?'起':'')
   const home=matchMedia('(max-width:800px)').matches?rent+' · '+p.name:p.name+' · '+rent+(n>1?' · '+n+'组':'')
   p.label=mode==='home'?home:mode==='metro'?p.name+'站 '+p.exit+' · '+n+'组':p.name+' · '+n+'组'
 }
 return [...pins.values()]
}
export const mapTabs=[['home','home','房源'],['metro','subway','地铁站'],['kindergarten','school','公办园']]
export const mapColor={home:'007C64',metro:'176BB2',kindergarten:'A56613'}
let serial=0,previous=null,timeout,delay
export function drawFrame(src,title,force=false){
 if(src===previous&&!force)return
 previous=src
 const box=document.querySelector('#frames'),hint=document.querySelector('#maphint')
 const num=++serial
 clearTimeout(timeout)
 clearTimeout(delay)
 box.querySelectorAll('.wait').forEach(e=>e.remove())
 box.setAttribute('aria-busy','true')
 if(!src){
   box.replaceChildren()
   hint.hidden=false
   hint.replaceChildren()
   box.setAttribute('aria-busy','false')
   return
 }
 hint.hidden=true
 delay=setTimeout(()=>{
   if(num!==serial)return
   const frame=document.createElement('iframe')
   frame.title=title
   frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin')
   frame.setAttribute('allowfullscreen','')
   frame.className='wait'
   frame.addEventListener('load',()=>{
     if(num!==serial)return
     clearTimeout(timeout)
     hint.hidden=true
     frame.className='shown'
     box.setAttribute('aria-busy','false')
     box.querySelectorAll('iframe').forEach(v=>{if(v!==frame)v.remove()})
   },{once:true})
   timeout=setTimeout(()=>{
     if(num!==serial)return
     hint.hidden=false
     hint.innerHTML=I('map',30)+'<p>地图响应较慢，房源仍可查看</p><button class="soft" data-do="reload-map">重新加载</button>'
   },13000)
   frame.src=src
   box.appendChild(frame)
 },box.querySelector('iframe')?165:0)
}
export function retryMap(){
 if(previous)drawFrame(previous,'高德地图',true)
}
