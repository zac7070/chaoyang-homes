import {I} from './icons.js?v=2'
const viewer=document.querySelector('#lightbox')
const body=viewer.querySelector('.stage')
const text=viewer.querySelector('#photo-title')
const bar=viewer.querySelector('#photobar')
const label=p=>p.cover?'视频封面':'原帖配图'
let row,index=0,returnTo
const arrow=(n,icon,title)=>'<button data-do="photo-shift" aria-label="'+title+'" data-key="'+n+'" class="photo-step">'+I(icon,20)+'</button>'
const alt=(p,i)=>label(p)+' '+(i+1)
const picture=(p,i)=>'<img src="'+p.src+'" alt="'+alt(p,i)+'" decoding="async" loading="lazy">'
export function photo(r,mode){
 const photos=r.photos||[]
 if(!photos.length)return mode==='detail'?'':'<div class="no-shot" aria-label="暂无房图">'+I('image',23)+'<span>暂无房图</span></div>'
 if(mode==='small')return picture(photos[0],0)
 const t=mode==='detail'
 const thumbs=t&&photos.length>1?'<div class="thumbs">'+photos.map((p,i)=>'<button data-do="photos" data-id="'+r.id+'" data-index="'+i+'" aria-label="放大'+alt(p,i)+'">'+picture(p,i)+'</button>').join('')+'</div>':''
 return '<div class="shots '+(t?'album':'')+'"><div class="shot">'+
   '<button class="photo-open" data-do="photos" data-id="'+r.id+'" data-index="0" aria-label="查看原帖图片">'+picture(photos[0],0)+'</button>'+
   '<span class="shot-count">'+I('image',14)+(photos[0].cover?'视频封面':(photos.length>1?'1 / '+photos.length:'原帖配图'))+'</span>'+
   (photos.length>1?arrow(-1,'prev','上一张')+arrow(1,'next','下一张'):'')+
   '</div>'+thumbs+'</div>'
}
function adjacent(photos,i,delta){return (i+delta+photos.length)%photos.length}
function thumb(button,photos,n){
 const image=button.querySelector('img')
 button.dataset.index=n
 image.src=photos[n].src;image.alt=alt(photos[n],n)
 const el=button.closest('.shot')
 el.classList.remove('unavailable')
 el.querySelector('.shot-count').innerHTML=I('image',14)+(n+1)+' / '+photos.length
}
function display(){
 const pics=row.photos,p=pics[index]
 text.textContent=row.place.name+' · '+label(p)
 const original=row.sources.find(s=>s.xhs===p.xhs)
 body.innerHTML=(pics.length>1?arrow(-1,'prev','上一张'):'')+picture(p,index)+(pics.length>1?arrow(1,'next','下一张'):'')
 body.classList.remove('unavailable')
 bar.innerHTML='<span class="credit"></span><span>'+(index+1)+' / '+pics.length+'</span>'
 const el=bar.firstElementChild
 if(original?.xhs){
   const a=document.createElement('a');a.textContent='小红书 · '+original.title
   if(matchMedia('(pointer:coarse)').matches){
     a.href='xhsdiscover://item/'+original.xhs
     a.title='在小红书应用中打开原帖'
   }else{
     a.href='https://www.xiaohongshu.com/search_result?keyword='+encodeURIComponent(original.title)+'&type=51'
     a.title='在小红书按原帖标题搜索'
     a.rel='noopener noreferrer';a.target='_blank'
   }
   el.append(a)
 }else el.textContent='房源图片'
}
export function zoom(r,n,b){
 if(!r?.photos?.[n])return
 row=r;index=n;returnTo=b
 if(!viewer.open)viewer.showModal()
 display()
}
export function shift(button,d,homes){
 if(viewer.open){index=adjacent(row.photos,index,d);display();return}
 const opener=button.closest('.shot')?.querySelector('.photo-open')
 if(!opener)return
 const photos=homes.find(h=>h.id===opener.dataset.id)?.photos
 if(photos?.length)thumb(opener,photos,adjacent(photos,+opener.dataset.index,d))
}
viewer.addEventListener('close',()=>{
 body.replaceChildren()
 if(returnTo?.isConnected)returnTo.focus({preventScroll:true})
 row=returnTo=null
})
viewer.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();shift(null,e.key==='ArrowLeft'?-1:1)}
})
viewer.addEventListener('click',e=>{if(e.target===body||e.target===viewer)viewer.close()})
let start
document.addEventListener('touchstart',e=>{
 const root=e.target.closest('.stage,.shot')
 start=root&&e.touches.length===1?{root,x:e.touches[0].clientX,y:e.touches[0].clientY}:null
},{passive:true})
document.addEventListener('touchend',e=>{
 if(!start||!e.changedTouches.length)return
 const {root,x,y}=start;start=null
 const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.6)root.querySelector('[data-key="'+(dx<0?'1':'-1')+'"]')?.click()
},{passive:true})
document.addEventListener('error',e=>{
 if(e.target?.tagName!=='IMG')return
 const area=e.target.closest('.shot,.stage,.mini-image,.thumbs>button')
 if(area)area.classList.add('unavailable')
},true)
