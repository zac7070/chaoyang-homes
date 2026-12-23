import {photo,zoom,shift} from './photos.js?v=2'
import {I} from './icons.js?v=2'
import {defaults,wide,parsePayload,validate,merge,prepare,locate,query} from './model.js?v=3'
import {direction,locations,mapTabs,mapColor,groupPins,drawFrame,retryMap,mapRent} from './maps.js?v=3'
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
const E=s=>String(s??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
const price=n=>Number(n).toLocaleString('zh-CN')
const dist=m=>m>=1000?+(m/1000).toFixed(2)+' 公里':m+' 米'
const date=d=>d.slice(5).replace('-','.')
const uniq=a=>Array.from(new Set(a))
const compact=matchMedia('(max-width: 800px)')
const storage={read(k,fallback){try{return JSON.parse(localStorage.getItem('jj-v1-'+k))??fallback}catch{return fallback}},
  set(k,v){try{if(v==null)localStorage.removeItem('jj-v1-'+k);else localStorage.setItem('jj-v1-'+k,JSON.stringify(v));return true}catch{return false}}}
const perPage=10
const order={rank:'推荐排序',rent:'月租从低到高',latest:'最新发布',walk:'到地铁最快',ride:'骑行最快',kid:'到园最快',via:'送园到站最快',size:'面积从大到小'}
const dlg=$('#dialog'),pop=$('#pop'),results=$('#results'),main=$('#main')
const fav=new Set([storage.read('favs',[])].flat().filter(x=>typeof x==='string'))
let db,all=[],filtered=[],slice=[],pins=[],selected,sourceLocal=false,onlyFav=false,filters={...defaults},page=0,layer='home',trip='around',mode='map',focused=false,opened='',draft,backY=0,toastTimeout,dialogTrigger,searchTimeout
let shared=null,staged,railX=0,lastHome='',listY=0
const $click=(name,text,cls='',extra='')=>`<button data-do="${name}" class="${cls}" ${extra}>${text}</button>`
const ctl=(act,icon,title,extra='')=>$click(act,I(icon,19),'iconbtn',`title="${E(title)}" aria-label="${E(title)}" ${extra}`)
const ext=(url,l,cls='')=>`<a href="${E(url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${l}</a>`
const savedRows=()=>all.filter(r=>fav.has(r.id))
function say(s){const el=$('#toast');clearTimeout(toastTimeout);el.textContent=s;el.classList.add('active');toastTimeout=setTimeout(()=>el.classList.remove('active'),2600)}
function closePop(){pop.hidden=true;pop.innerHTML='';$$('[aria-expanded=true]').forEach(el=>el.setAttribute('aria-expanded','false'));opened='';draft=null}
function modal(title,content,wideBox=false){
 if(!dlg.open)dialogTrigger=opened==='menu'?$('#menu'):document.activeElement
 closePop()
 dlg.className=wideBox?'wide':''
 dlg.innerHTML=`<div class="modalhead"><h2 id="dialog-title">${E(title)}</h2>${ctl('close','x','关闭')}</div><div class="modalbody">${content}</div>`
 if(!dlg.open)dlg.showModal()
 $('.modalbody').scrollTop=0
}
dlg.addEventListener('close',()=>{if(dialogTrigger?.isConnected)dialogTrigger.focus({preventScroll:true})})
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}})
async function copy(text,msg='已复制'){
 try{await navigator.clipboard.writeText(text);say(msg)}
 catch{modal('复制内容',`<textarea id="clipboard" aria-label="选择复制" readonly>${E(text)}</textarea>`);$('#clipboard').select()}
}
let shareState
function shareDialog(){
 const url=viewLink()
 const title=selected?selected.place.name+' · '+quote(selected)+'/月':onlyFav||shared?'一起看看这 '+filtered.length+' 组房源':'朝阳两居整租 · '+filtered.length+' 组'
 const caption=selected?'扫码查看这组房源与路线':onlyFav||shared?'只分享所选房源，不会同步其他收藏':'扫码在手机上查看当前筛选结果'
 shareState={url,title:'近居 · '+title}
 modal('分享'+(selected?'房源':onlyFav||shared?'选中的房源':'找房地图'),`<section class="sharing">
 <h3>${E(title)}</h3>
 <div id="qrarea" aria-label="手机扫码打开" role="img"><span>生成二维码…</span></div>
 <p>${caption}</p><input type="text" aria-label="分享网址" id="shared-url" readonly value="${E(url)}">
 <div class="share-buttons">${navigator.share?$click('native-share',I('share',17)+'系统分享','soft'):''}${$click('share-confirm',I('copy',17)+'复制链接','primary')}</div></section>`)
 const holder=$('#qrarea')
 $('#shared-url').onclick=e=>e.target.select()
 import('./assets/qr/qrcode.js').then(({default:qrcode})=>{
   if(!holder.isConnected)return
   const qr=qrcode(0,'M')
   qr.addData(url)
   qr.make()
   const n=qr.getModuleCount(),size=n+8
   let d=''
   for(let row=0;row<n;row++)for(let col=0;col<n;col++){
     if(qr.isDark(row,col))d+='M'+(col+4)+' '+(row+4)+'h1v1h-1z'
   }
   holder.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size*12}" height="${size*12}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#113930"/></svg>`
 }).catch(()=>{holder.hidden=true;const note=$('.sharing p');if(note)note.textContent='请复制下方网址分享'})
}


function safeView(r){return locate(r,filters)||locate(r,wide)}
function applyData(data,isLocal){
 db=validate(data);sourceLocal=isLocal;all=prepare(db)
 if(selected){const r=all.find(h=>h.id===selected.id);selected=r?safeView(r):null}
}
async function remote(refresh=false){
 const u=new URL('./data/homes.json',document.baseURI)
 if(refresh)u.searchParams.set('v',Date.now())
 const res=await fetch(u,{cache:'no-cache'})
 if(!res.ok)throw Error('读取房源失败，HTTP '+res.status)
 return validate(parsePayload(await res.text()))
}
function viewLink(){
 const a=new URLSearchParams()
 if(!sourceLocal)for(const k in defaults)if(filters[k]!==defaults[k])a.set(k,typeof filters[k]==='boolean'?Number(filters[k]):filters[k])
 if(mode==='list')a.set('view','list')
 if(page)a.set('p',page+1)
 if(layer!=='home')a.set('layer',layer)
 if(onlyFav&&!selected)a.set('ids',filtered.map(h=>h.id).join(','))
 else if(shared&&!selected)a.set('ids',[...shared].join(','))
 if(selected){a.set('home',selected.id);a.set('leg',trip);a.set('station',selected.stop.id);a.set('garden',selected.g.id)}
 return location.origin+location.pathname+(a.size?'#'+a.toString():'')
}
function readURL(){
 const a=new URLSearchParams(location.hash.slice(1))
 filters={...defaults};onlyFav=false;shared=null;trip='around';selected=null;mode=a.get('view')==='list'?'list':'map';focused=false
 for(const k in filters){
   const s=a.get(k)
   if(s==null)continue
   if(typeof filters[k]==='number'){if(/^\d{1,6}$/.test(s))filters[k]=Number(s)}
   else if(typeof filters[k]==='boolean')filters[k]=s==='1'
   else if(s.length<=56)filters[k]=s
 }
 if(!Object.hasOwn(order,filters.sort))filters.sort='rank'
 if(!['all','check','normal'].includes(filters.scope))filters.scope='normal'
 if(filters.stop&&!Object.values(db.stops).some(e=>e.name===filters.stop))filters.stop=''
 if(filters.school&&!Object.hasOwn(db.schools,filters.school))filters.school=''
 if(a.get('ids'))shared=new Set(a.get('ids').split(',').filter(s=>all.some(r=>r.id===s)))
 layer=Object.hasOwn(mapColor,a.get('layer'))?a.get('layer'):'home';page=Math.max(0,(parseInt(a.get('p'),10)||1)-1)
 if(a.has('home')){
   const row=all.find(r=>r.id===a.get('home'))
   if(row){
    selected=safeView(row)
    selected.stop=row.stops.find(s=>s.id===a.get('station'))||selected.stop
    selected.g=row.gardens.find(g=>g.id===a.get('garden'))||selected.g
    selected.after=selected.g.after.find(s=>s.name===selected.stop.name)||selected.g.after[0]
    selected.via=selected.after?selected.after.min+selected.g.min:null
    const leg=a.get('leg')
    if(leg&&tripDefs(selected).some(x=>x[0]===leg))trip=leg
   }else say('这组房源已从当前数据中移除')
 }
 $('#query').value=filters.q
}
function favoriteButton(r){
 const on=fav.has(r.id)
 return $click('save',I('heart',20,on),'save iconbtn',`aria-pressed="${on}" data-id="${r.id}" title="${on?'取消收藏':'收藏'}" aria-label="${on?'取消收藏':'收藏'}${E(r.place.name)}"`)
}
function header(){
 const n=savedRows().length
 $('#favnum').textContent=n;$('#favnum').hidden=!n
 $('#favorites').setAttribute('aria-pressed',String(onlyFav))
 $('#list-title').textContent=onlyFav?'我的收藏':shared?'分享的房源':'朝阳两居整租'
 $('[data-do=clear-query]').hidden=!$('#query').value
 $$('#views button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===mode)))
 $('#query').placeholder=compact.matches?'搜小区、地铁站、公办园':'搜索小区、地铁站或公办园'
}
function rental(f){return f.min&&f.max?f.min+'–'+f.max:f.min?f.min+' 元以上':f.max?f.max+' 元内':'月租'}
function controls(){
 const f=filters
 const more=[f.lift,f.owner,f.low,f.size,f.age,f.school,f.source,f.scope==='check'].filter(Boolean).length
 const num=[f.walk,f.ride,f.kid,f.via].filter(Boolean).length
 const filterButton=(key,name,on,n=0)=>$click('filter',(key==='more'?I('filter',16):'')+E(name)+(n?`<b>${n}</b>`:'')+(key==='more'?'':I('down',14)),'filter-btn'+(on?' on':''),`data-type="${key}" aria-haspopup="dialog" aria-expanded="false"`)
 $('#filters').innerHTML=filterButton('price',rental(f),f.max||f.min)+filterButton('station',f.stop||'地铁站',f.stop)+filterButton('trip','通勤',num)+filterButton('more','更多',more,more)+
   $click('pics',I('image',16)+'只看有图','filter-btn img-filter'+(f.pics?' on':''),'aria-pressed="'+!!f.pics+'"')
 const quick=[['pics','只看有图'],['owner','房东自述直租'],['lift','有电梯'],['low','3 层及以下'],['size',f.size+'㎡ 以上'],['age','近 '+f.age+' 天'],['source',f.source],['school',db.schools[f.school]?.name]].filter(([k])=>f[k])
 if(f.scope==='check')quick.push(['scope','待核实'])
 if(onlyFav||shared)quick.unshift(['favorites',onlyFav?'我的收藏':'分享的房源'])
 for(const [k,t] of [['walk','地铁'],['ride','电动车'],['kid','到园'],['via','送园到站']])if(f[k]&&f[k]!==defaults[k])quick.push([k,t+' ≤ '+f[k]+' 分'])
 $('#selected').innerHTML=quick.map(([k,label])=>$click('remove',E(label)+I('x',13),'smalltag',`data-key="${k}"`)).join('')
 $('#selected').hidden=!quick.length
 const changed=Object.keys(defaults).some(k=>!['sort','q'].includes(k)&&f[k]!==defaults[k])
 $('#sortline').innerHTML=`<div class="result-count"><strong>${filtered.length}</strong> 组<span class="count-unit">房源</span>${$click(changed?'reset':'wide',changed?'恢复默认':'查看全部','inline-link')}</div><span class="asof" title="数据核对时间">${sourceLocal?'本机预览':date(db.updated)+' 更新'}</span>
 <label class="sort">${I('sort',17)}<span>${order[f.sort]}</span>${I('down',14)}
 <select aria-label="房源排序" id="sort">${Object.entries(order).map(([v,label])=>`<option value="${v}" ${v===filters.sort?'selected':''}>${label}</option>`).join('')}</select></label>`
}
const quote=r=>(r.estimate&&!r.fromPrice?'约':'')+price(r.rent)+'元'+(r.fromPrice?'以上':'')
const daySpan=(from,to,short=false)=>!from||from===to?(short?date(to):to):short?date(from)+'–'+(from.slice(0,7)===to.slice(0,7)?to.slice(8):date(to)):from+' 至 '+to
function money(r){return `<span class="money"><span>${r.estimate&&!r.fromPrice?'约 ':''}¥</span>${price(r.rent)}${r.fromPrice?'+':''}<small>/月</small></span>`}
function badge(r){return `<span class="tag ${r.owner?'landlord':''}">${E(r.role)}</span>`}
function fmtSpec(r){
 return E(r.spec.replace(' · 2027 年 1 月 16 日起','').replace(' · 12 月 27 日可住','').replace(/(\d) 层/g,'$1层').replace(/(\d) \/ /g,'$1/'))
}
function pinFor(r){return pins.find(p=>p.items.includes(r))}
function card(r){
 const additional=r.check?r.tag||'待核实':r.tag
 return `<article class="row ${r.id===lastHome?'recent':''}" data-id="${r.id}">
  <button class="row-active" data-do="show" data-id="${r.id}" aria-label="查看${E(r.place.name)}，月租${quote(r)}"></button>
  <div class="cover">${photo(r,'card')}${favoriteButton(r)}</div>
  <div class="card-copy">
   <div class="line1"><h2 title="${E(r.place.name)}">${E(r.place.name)}</h2>${money(r)}</div>
   <div class="spec" title="${E(r.spec)}">${fmtSpec(r)}</div>
   <div class="metrics">
    <span class="rail" title="步行到${E(r.stop.name+r.stop.exit)}">${I('subway',16)}${E(r.stop.name)} <b>${r.stop.min}</b>分</span>
    <span class="bike" title="电动车到${E(db.destination.name)}">${I('ride',18)}骑行 <b>${r.place.ride.min}</b>分</span>
    <span class="kg" title="步行至${E(r.g.name)}">${I('school',16)}公办园 <b>${r.g.min}</b>分</span>
   </div>
   <div class="row-end">${badge(r)}${additional?`<span class="tag ${r.check?'caution':''}">${E(additional)}</span>`:''}
    <span class="issued">${E(r.sources[0].site)}${r.sources.length>1?' · '+r.sources.length+'篇':''} · ${daySpan(r.latestFrom,r.latest,true)}</span></div>
  </div>
 </article>`
}
function smallCard(r){
 return `<article class="shortcut ${r.id===lastHome?'recent':''}" data-id="${r.id}">
   <button class="row-active" data-do="show" data-id="${r.id}" aria-label="查看${E(r.place.name)}，月租${quote(r)}"></button>
   <div class="mini-image">${photo(r,'small')}</div>
   <div class="mini-copy"><b><span class="pinno ${layer}">${pinFor(r).number}</span>${E(r.place.name)}</b>
    <div>${money(r)}${r.check?'<small>待核实</small>':''}</div>
    <p>${E(r.stop.name)} ${r.stop.min}分 · 骑行${r.place.ride.min}分 · 到园${r.g.min}分</p>
   </div>${favoriteButton(r)}
 </article>`
}
function pager(){
 const count=Math.ceil(filtered.length/perPage)
 return count<2?'':`<div class="pager">${ctl('prev','prev','上一页',page===0?'disabled':'')}<span>${page+1} / ${count}</span>${ctl('next','next','下一页',page===count-1?'disabled':'')}</div>`
}
function list(keep=false){
 const y=keep?results.scrollTop:0
 filtered=query(all,filters,db.updated,fav,onlyFav).filter(r=>!shared||shared.has(r.id))
 page=Math.min(page,Math.max(0,Math.ceil(filtered.length/perPage)-1))
 slice=filtered.slice(page*perPage,(page+1)*perPage)
 pins=groupPins(slice,layer)
 controls()
 let empty=onlyFav&&!savedRows().length?'还没有收藏房源':shared&&!shared.size?'分享的房源已下架':'没有符合条件的房源'
 results.innerHTML=slice.length?'<div class="cards">'+slice.map(card).join('')+'</div>'+`<div class="listend">${pager()}<p>仅整理公开招租线索，价格与在租状态待确认</p></div>`:
  `<div class="nothing">${I(onlyFav?'heart':'search',32)}<h3>${empty}</h3><p>${onlyFav&&!savedRows().length?'点房源上的爱心即可保存在本设备。':'试着放宽租金或步行时间。'}</p>${$click(onlyFav||shared?'exit-set':'wide','查看全部房源','primary')}</div>`
 results.scrollTop=keep?y:listY
 $('#bulk').hidden=!(onlyFav||shared)||filtered.length<2
 $('#bulk').innerHTML=$click('compare',I('compare',18)+'对比这 '+filtered.length+' 组','primary')
 $('#announce').textContent='当前显示 '+filtered.length+' 组房源'
}

function tripDefs(r){
 const legs=[['around','map','周边'],['stop','subway','到地铁',r.place,r.stop],['ride','ride','骑到工体',r.place,db.destination],['garden','school','到幼儿园',r.place,r.g]]
 if(r.after)legs.push(['after','subway','园到地铁',r.g,r.after])
 if(r.g.ride)legs.push(['onward','ride','园到工体',r.g,db.destination])
 return legs
}
function drawMap(){
 const r=selected
 if(!r&&mode==='list')return
 let link,label
 if(r){
  const legs=tripDefs(r),l=legs.find(q=>q[0]===trip)||legs[0]
  trip=l[0]
  link=trip==='around'?locations([{...r.place,label:(compact.matches?mapRent(r)+' · '+r.place.name:r.place.name+' · '+mapRent(r))},{...r.stop,label:r.stop.name+'站 '+r.stop.exit},{...r.g,label:r.g.name}]):direction(l[3],l[4],['ride','onward'].includes(trip))
  label=r.place.name+' · '+l[2]
  $('#mapbar').innerHTML=`<div class="maptabs route-tabs">${legs.map(([k,i,t])=>$click('leg',E(t),trip===k?'current':'',`data-key="${k}" aria-pressed="${trip===k}"`)).join('')}</div>`
 }else{
  link=pins.length?locations(pins,mapColor[layer],pins.length===1?16:undefined):''
  label='高德地图 · '+mapTabs.find(x=>x[0]===layer)[2]
  $('#mapbar').innerHTML=`<div class="maptabs">${mapTabs.map(([k,icon,t])=>$click('layer',I(icon,17)+t,layer===k?'current':'',`data-key="${k}" aria-pressed="${layer===k}"`)).join('')}</div>`
 }
 $('#mapbar').innerHTML+=ctl('focus',focused?'shrink':'square',focused?'退出大图':'放大地图')
 $('#mapfoot').innerHTML=r?`<div class="routelegend">${trip==='around'?['房源',r.stop.name+'站',r.g.name].map((l,i)=>`<div><span class="pinno home">${i+1}</span>${E(l)}</div>`).join(''):`<b>${E(label)}</b>`}</div>`:
   !pins.length?'':`<div class="rail-actions">${ctl('rail-left','prev','向左浏览房源')}</div>
   <div class="mapshortcuts" role="region" aria-label="地图编号对应的房源">${slice.map(smallCard).join('')}</div>
   <div class="rail-actions">${ctl('rail-right','next','向右浏览房源')}</div>`
 if(!r&&pins.length){
  const status=document.createElement('div')
  status.className='mapstatus'
  status.innerHTML=`<span>本页 <b>${pins.length}</b> 个${layer==='metro'?'出入口':layer==='kindergarten'?'园所':'地点'}</span>${pager()}`
  $('#mapbar').insertBefore(status,$('#mapbar').lastElementChild)
  const track=$('.mapshortcuts')
  const sync=()=>{
   if(!track.isConnected||!track.clientWidth)return
   railX=track.scrollLeft
   $('[data-do=rail-left]').disabled=railX<2
   $('[data-do=rail-right]').disabled=railX+track.clientWidth>=track.scrollWidth-2
  }
  track.scrollLeft=railX
  track.onscroll=sync
  sync()
 }
 $('#mapbar').hidden=!r&&!pins.length
 if(r){const active=$('.route-tabs .current');if(active)active.parentElement.scrollLeft=Math.max(0,active.offsetLeft-active.parentElement.clientWidth/2+active.offsetWidth/2)}
 drawFrame(link,label)
 if(!link)$('#maphint').innerHTML=$('#results .nothing').innerHTML
}
function travel(id,icon,title,t,label){
 return $click('leg',`<span class="round ${icon}">${I(icon,19)}</span><span class="journeyname"><b>${E(title)}</b><small>${E(label)} · ${dist(t.m)}</small></span><strong>${t.min}<small> 分钟</small></strong>${I('next',16)}`,'journey '+(trip===id?'chosen':''),`data-key="${id}" aria-pressed="${trip===id}"`)
}
function sources(r){
 return r.sources.map((s,j)=>{
  const text=E(s.title),site=E(s.site)
  const search='https://www.xiaohongshu.com/search_result?keyword='+encodeURIComponent((s.title.length<12?r.place.name+' ':'')+s.title)+'&type=51'
  const app=s.xhs?'xhsdiscover://item/'+s.xhs:null
  return `<div class="source"><div class="source-title"><span>${site}</span>${E(daySpan(s.dateFrom,s.date))} 发布</div>
    <p>${text}</p>
    <div class="actions">${s.url?ext(s.url,'查看来源','textact'):app?`<a class="textact" href="${E(app)}">在 App 中打开</a>${ext(search,'按标题搜索','textact')}`:''}
     ${$click('copy-title',I('copy',14)+'复制标题','textact',`data-index="${j}"`)}</div></div>`
 }).join('')
}
function details(keep=false){
 const r=selected,el=$('#detail')
 const scroll=keep?el.querySelector('.detailbody')?.scrollTop||0:0
 const g=r.g,st=r.stop
 const switcher=(name,items,id)=>items.length<2?'':`<div class="alternatives">${items.map(t=>$click(name,E(t.name+(t.exit?' '+t.exit:''))+' · '+t.min+'分',id===t.id?'active':'',`data-id="${t.id}" aria-pressed="${id===t.id}"`)).join('')}</div>`
 el.innerHTML=`<div class="detailnav">${$click('back',I('prev',16)+(mode==='map'?'返回地图':'返回列表'),'back')}${ctl('share','share','分享房源')}${favoriteButton(r)}</div>
  <div class="detailbody" tabindex="-1">
   <div class="dheadline"><div class="titleprice"><h1>${E(r.place.name)}</h1>${money(r)}</div>
     <div class="spec">${fmtSpec(r)}</div>
     <div class="dif">${badge(r)}${r.tag?`<span class="tag">${E(r.tag)}</span>`:''}${r.check?'<span class="tag caution">待核实</span>':''}<span class="date">${daySpan(r.latestFrom,r.latest,true)} 发布</span></div>
   </div>
   ${photo(r,'detail')}
   <div class="dblock"><div class="dtop"><h3>通勤与接送</h3>${$click('leg',I('map',16)+'周边地图','textact','data-key="around"')}</div>
    ${travel('stop','subway',st.name+'站 '+st.exit,st,'步行至 10 号线')}
    ${switcher('stop-select',r.stops,st.id)}
    ${travel('ride','ride',db.destination.name,r.place.ride,'电动车')}
    ${travel('garden','school',g.name,g,'步行至公办园')}
    ${switcher('garden-select',r.gardens,g.id)}
    ${r.after||g.ride?`<div class="via"><b>从幼儿园出发</b>
      ${r.after?$click('leg','走到'+E(r.after.name+'站 '+r.after.exit)+`<strong>${r.after.min} 分</strong>`+I('next',14),'via-link','data-key="after"'):''}
      ${g.ride?$click('leg','骑到'+E(db.destination.name)+`<strong>${g.ride.min} 分</strong>`+I('next',14),'via-link','data-key="onward"'):''}
      ${r.after?`<p>从家经幼儿园到地铁约 <b>${r.via} 分钟</b>，未计交接时间。</p>`:''}</div>`:''}
    <p class="fine">高德按${E(r.place.ref||'小区')}定位。${E(r.place.remark||'')} 电动车时间未计停车。</p>
   </div>
   <div class="dblock"><h3>看房前核实</h3><p>${E(r.note||'先问清在租状态、房租及服务费。')}</p>
      ${$click('message',I('chat',18)+'复制询房话术','soft')}</div>
   <div class="dblock"><div class="dtop"><h3>${E(g.name)}</h3><span class="tag landlord">公办</span></div>
    <p>${E(g.address)}</p>
    <div class="phones">${(g.phones||[]).map(s=>`<a href="tel:${s.replace(/[^0-9]/g,'')}">${E(s)}</a>`).join('')}</div>
    <p class="fine">${E(g.remark||'')} 租房不保证录取，请向园方确认对应年龄班的名额、材料和插班条件。</p>
    ${ext('https://yery.bjchyedu.cn/','朝阳区幼儿入园登记报名服务平台','textact')}
   </div>
   <div class="dblock"><h3>房源出处 · ${r.sources.length} 篇</h3>${sources(r)}
   <p class="fine">本站无需登录。原平台可能要求登录或安装 App，无法打开时可复制标题搜索。多篇相似帖按一组展示，最终以实际门牌和合同为准。</p></div>
  </div>`
 el.querySelector('.detailbody').scrollTop=scroll
}
function shell(){
 main.classList.toggle('detailing',!!selected)
 main.classList.toggle('mapping',!selected&&mode==='map')
 main.classList.toggle('listing',!selected&&mode==='list')
 $('#geo').hidden=!selected&&mode==='list'
 results.hidden=mode==='map'
 main.classList.toggle('focused',focused)
 $('#detail').hidden=!selected
 $('#browse').hidden=!!selected
 header()
}
function render(keep=false){
 shell()
 if(selected)details(keep)
 else list(keep)
 drawMap()
}
function resetView(allData=false){
 closePop()
 selected=null;shared=null;focused=false;onlyFav=false;railX=listY=0;lastHome=''
 filters={...(allData?wide:defaults)};layer='home';page=0
 $('#query').value=''
 history.replaceState({},'',sourceLocal?location.pathname:viewLink())
 render()
}
function show(id){
 const r=filtered.find(r=>r.id===id)||all.find(r=>r.id===id)
 if(!r)return
 if(dlg.open)dlg.close()
 backY=results.scrollTop;lastHome=id
 if(mode==='list')listY=backY
 history.replaceState({list:true},'',sourceLocal||onlyFav?location.pathname:viewLink())
 selected=r.stop?r:safeView(r)
 if(!selected.after&&selected.g.after.length){
   selected={...selected,after:selected.g.after[0],via:selected.g.min+selected.g.after[0].min}
 }
 trip='around';focused=false
 history.pushState({detail:true},'',sourceLocal?'#detail':viewLink())
 render()
 $('.detailbody').focus({preventScroll:true})
}
function back(){
 if(history.state?.detail){history.back();return}
 selected=null;focused=false;trip='around'
 history.replaceState({},'',sourceLocal||onlyFav?location.pathname:viewLink());render();results.scrollTop=backY
}
window.addEventListener('popstate',e=>{
 if(!db)return
 closePop()
 if(e.state?.list&&selected){selected=null;focused=false;trip='around';render();results.scrollTop=backY}
 else{readURL();render()}
})

const groups={price:['min','max'],station:['stop'],trip:['walk','ride','kid','via'],more:['owner','lift','size','low','age','scope','source','school','pics']}
const titles={price:'每月租金',station:'10 号线地铁站',trip:'通勤与接送',more:'更多条件',menu:'数据与说明'}
function pick(key,choices){
 return `<div class="choices">${choices.map(([v,n])=>$click('pick',E(n),v===draft[key]?'selected':'',`data-key="${key}" data-value="${E(v)}" aria-pressed="${v===draft[key]}"`)).join('')}</div>`
}
function choices(title,key,items){
 return `<fieldset><legend>${E(title)}</legend>${pick(key,items)}</fieldset>`
}
const times=(...options)=>[[0,'不限'],...options.map(x=>[x,x+' 分内'])]
function drop(key,title,list){
 return `<label class="optselect">${title}<span><select data-field="${key}">${list.map(([v,n])=>`<option value="${E(v)}" ${draft[key]===v?'selected':''}>${E(n)}</option>`).join('')}</select>${I('down',16)}</span></label>`
}
function options(type){
 const f=draft
 if(type==='price')return `<p class="hint">设置月租范围，单位为元，含边界价格</p><div class="range"><input type="number" inputmode="numeric" aria-label="最低月租" data-field="min" placeholder="最低" value="${f.min||''}" min="0" max="999999"><span>至</span><input type="number" inputmode="numeric" aria-label="最高月租" data-field="max" placeholder="不限" value="${f.max||''}" min="0" max="999999"></div>
 ${choices('月租上限','max',[[0,'不限'],...[5000,5500,6000,6500,7000].map(v=>[v,price(v)+' 元'])])}`
 if(type==='station'){
  const stops=uniq(Object.values(db.stops).map(s=>s.name))
  const seq=['太阳宫','三元桥','亮马桥','农业展览馆','团结湖','呼家楼','金台夕照','国贸','双井']
  stops.sort((a,b)=>(seq.includes(a)?seq.indexOf(a):99)-(seq.includes(b)?seq.indexOf(b):99))
  return `<p class="hint">选择后按对应站口计算步行时间。</p>${pick('stop',[['','全部站点'],...stops.map(s=>[s,s])])}`
 }
 if(type==='trip')return choices('步行到 10 号线','walk',times(5,10,15,20))+choices('电动车到'+db.destination.name,'ride',times(10,15,20,25))+choices('步行到公办幼儿园','kid',times(5,10,15,20))+choices('步行送园再到地铁','via',times(10,15,20,25))+`<p class="hint">步行按成人速度，送园不含交接。骑行按高德电动车路线，不含接送和停车。</p>`
 if(type==='more')return `<div class="checks">${[['owner','只看自述房东直租'],['lift','明确有电梯'],['low','1–3 层'],['pics','只看有图']].map(([k,n])=>`<label><input type="checkbox" data-field="${k}" ${f[k]?'checked':''}>${n}</label>`).join('')}</div>`+
  choices('建筑面积','size',[[0,'不限'],[50,'≥ 50㎡'],[55,'≥ 55㎡'],[60,'≥ 60㎡']])+
  choices('发布距更新日','age',[[0,'不限'],[3,'3 天内'],[7,'7 天内'],[15,'15 天内']])+
  choices('信息完整度','scope',[['normal','常规房源'],['check','待核实'],['all','全部']])+
  drop('school','公办园',[['','全部园所'],...Object.entries(db.schools).map(([k,n])=>[k,n.name])])+
  drop('source','信息来源',[['','全部平台'],...uniq(all.flatMap(x=>x.sources.map(s=>s.site))).map(v=>[v,v])])
 if(type==='menu')return `<div class="menuitems">
  ${$click('data',I('db',19)+'数据管理'+I('next',16))}
  ${$click('reset',I('refresh',19)+'恢复默认条件')}
  ${$click('about',I('info',19)+'来源与通勤口径')}
  ${$click('share',I('share',19)+'分享当前页面')}
  </div><p class="hint">${sourceLocal?'仅本机可见的预览':'线上数据'} · ${db.updated}</p>`
 return ''
}
function previewMatch(){
 const problem=draft.min&&draft.max&&draft.min>draft.max||[draft.max,draft.min].some(n=>n<0||n>999999||!Number.isInteger(n))
 const n=query(all,draft,db.updated,fav,onlyFav).filter(x=>!shared||shared.has(x.id)).length
 const a=pop.querySelector('[data-do=apply]')
 a.disabled=!!problem
 a.textContent=problem?'请检查价格范围':'查看 '+n+' 组房源'
}
function position(){
 if(!opened)return
 const target=opened==='menu'?$('#menu'):$('[data-type="'+opened+'"]')
 if(!target)return
 const rect=target.getBoundingClientRect()
 const panel=$('#popover')
 const mobile=compact.matches
 const width=opened==='menu'?252:opened==='trip'||opened==='more'?430:364
 const x=opened==='menu'?rect.right-width:Math.min(rect.left,$('.side').getBoundingClientRect().right-width-14)
 const y=rect.bottom+8
 if(!mobile){
   panel.style.width=Math.min(width,innerWidth-24)+'px'
   panel.style.left=Math.max(12,Math.min(x,innerWidth-width-12))+'px'
   panel.style.top=y+'px';panel.style.maxHeight=Math.max(230,innerHeight-y-12)+'px'
 }else panel.removeAttribute('style')
}
function fillPop(){
 const scroll=$('.options')?.scrollTop||0
 const filter=opened!=='menu'
 pop.innerHTML=`<section id="popover" role="dialog" aria-label="${titles[opened]}"><div class="optitle"><h3>${titles[opened]}</h3>${ctl('cancel','x','关闭')}</div>
 <div class="options">${options(opened)}</div>
 ${filter?`<div class="popend">${$click('reset-filter','清除','soft')}${$click('apply','应用','primary')}</div>`:''}</section>`
 if(filter)previewMatch()
 position()
 $('.options').scrollTop=scroll
}
function openPop(name){
 if(opened===name){closePop();return}
 closePop();opened=name;draft={...filters};pop.hidden=false;fillPop()
 const trigger=name==='menu'?$('#menu'):$('[data-type="'+name+'"]')
 trigger.setAttribute('aria-expanded','true')
 pop.querySelector('button')?.focus({preventScroll:true})
}
pop.addEventListener('input',e=>{
 const el=e.target,k=el.dataset.field
 if(!k)return
 draft[k]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value
 if(k==='max')$$('#popover [data-key=max]').forEach(b=>{const on=+b.dataset.value===draft.max;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',on)})
 previewMatch()
})
function dataPanel(){
 const count=all.reduce((s,h)=>s+h.sources.length,0)
 modal('数据管理',`<div class="summary"><span>${sourceLocal?'本机预览':'线上数据'} · ${db.updated}</span>
 <strong>${all.length} 组房源 · ${count} 条来源</strong>
 <p>${Object.keys(db.areas).length} 个地点 · ${Object.keys(db.schools).length} 所公办园</p></div>
 <div class="rowactions">${$click('refresh-data',I('refresh',17)+(sourceLocal?'恢复线上数据':'获取最新数据'),'soft')}${$click('export',I('file',17)+'导出 JSON','soft')}</div>
 <h3>导入本机预览</h3>
 <p>可以粘贴 JSON、选择文件，或导入含指定 JSON 数据块的网页。新编号追加，同编号整组替换。只保存在本浏览器，不影响其他访客。</p>
 <div class="fileline"><label class="filelabel">${I('file',16)} 选择文件<input type="file" accept=".json,.html,.htm,application/json,text/html" id="file"></label>${$click('sample','填入样例','textact')}<span id="filename"></span></div>
 <textarea id="payload" spellcheck="false" placeholder="在此粘贴 JSON 或带 jinju-data 的页面代码" aria-label="房源 JSON 或页面代码"></textarea>
 <p class="error" id="err" role="alert"></p>
 <div class="rowactions"><label><input type="checkbox" id="replace">替换全部数据</label>${$click('review','检查并预览','primary')}</div>
 <div class="fine footnote">对所有人更新需要站点维护者发布数据文件。${ext('https://github.com/zac7070/chaoyang-homes#readme','查看数据格式与更新方法')}</div>`)
 $('#file').onchange=async e=>{
   const f=e.target.files?.[0]
   if(!f)return
   if(f.size>3500000){$('#err').textContent='文件请控制在 3.5 MB 以内';return}
   try{const value=await f.text();if($('#payload')){$('#payload').value=value;$('#filename').textContent=f.name;$('#err').textContent=''}}catch{$('#err').textContent='无法读取该文件'}
 }
}
function review(){
 try{
  const input=parsePayload($('#payload').value),full=$('#replace').checked
  staged=merge(db,input,full)
  modal('确认本机预览',`<div class="summary"><span>${full?'整份替换':'按编号更新'} · ${staged.updated}</span><strong>共 ${staged.homes.filter(h=>!h.inactive).length} 组房源</strong><p>此次输入 ${input.homes.length} 条记录。仅在当前浏览器保存，原线上数据不会变化。</p></div>
    <p>保存后可以在数据管理中恢复线上版。请勿导入登录凭据、私人联系方式或未公开地址。</p>
    <div class="rowactions">${$click('close','取消','soft')}${$click('accept','保存到本机','primary')}</div>`)
 }catch(e){$('#err').textContent=e.message}
}
function about(){
 modal('来源与通勤口径',`<div class="summary"><span>近居 · 数据截至 ${db.updated}</span><strong>${all.length} 组两居整租线索</strong><p>每组保留来源和发布日期。不同作者的相似房源仍可能重复。</p></div>
  <h3>筛选初始条件</h3><p>月租不超过 7,000 元，步行到 10 号线、到公办园各不超过 15 分钟，电动车到${E(db.destination.name)}不超过 20 分钟。起初收起需重点核实的线索。「查看全部」可放开限制。</p>
  <h3>地图和路程</h3><p>高德地图按楼栋、小区或街道参考点规划路线。每页最多 10 组房源，同一地点合并标号。切换地图图层时，序号随地点更新。地图时间会变，列表为采集时的参考值。</p><p>步行使用成人速度，不含候车和换乘。电动车不含停车、接送和上楼时间。接送按家到园、园到地铁两段步行相加。</p>
  <h3>园所与招生</h3><p>根据${ext('https://yery.bjchyedu.cn/','朝阳区入园平台')}的“办园性质”筛选公办园，排除民办普惠园。招生条件、接收范围、名额均需另行确认。</p>
  <h3>房源与隐私</h3><p>图片取自招租原帖，视频仅展示封面，实际房况以现场为准。房东身份、费用和在租状态未独立核实。月租不含未披露的服务费。外部原帖平台可能要求登录。本页免登录，收藏和导入数据仅在当前浏览器。分享时只生成线上筛选链接或所选房源编号。</p>`)
}
function compare(){
 const group=filtered
 const lines=[['月租',x=>money(x)],['房源',x=>E(x.spec)],['地铁口',x=>E(x.stop.name+' '+x.stop.exit)+' · '+x.stop.min+' 分'],['电动车',x=>x.place.ride.min+' 分'],['公办园',x=>E(x.g.name)+' · '+x.g.min+' 分'],['送园到站',x=>x.via?x.via+' 分':'待核'],['渠道',x=>E(x.role)],['最近发布',x=>E(daySpan(x.latestFrom,x.latest))]]
 modal('房源对比',`<div class="tablewrap"><table><thead><tr><th>位置</th>${group.map(x=>`<th>${$click('show',E(x.place.name),'textact',`data-id="${x.id}"`)}</th>`).join('')}</tr></thead>
 <tbody>${lines.map(([name,fn])=>`<tr><th>${name}</th>${group.map(x=>`<td>${fn(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="hint">步行与骑行时间均为高德参考值。点小区名查看详情。</p>`,true)
}

function controlsChanged(){
 selected=null;page=0;focused=false;railX=listY=0;lastHome=''
 history.replaceState({},'',sourceLocal||onlyFav?location.pathname:viewLink());render()
}
function closeSet(){onlyFav=false;shared=null;filters={...wide};$('#query').value='';controlsChanged()}
function changePage(n){
 const last=Math.ceil(filtered.length/perPage)-1
 if(n<0||n>last)return
 page=n;railX=listY=0;lastHome='';render()
 if(!sourceLocal&&!onlyFav)history.replaceState({},'',viewLink())
}
function chooseTrip(key){
 if(!selected)return
 trip=key;render(true)
 if(!sourceLocal)history.replaceState(history.state,'',viewLink())
}
async function command(b){
 const {do:action,id,type,key,index}=b.dataset
 if(!db&&action!=='retry')return
 switch(action){
 case 'filter':return openPop(type)
 case 'menu':return openPop('menu')
 case 'cancel':return closePop()
 case 'pick':draft[key]=typeof defaults[key]==='number'?Number(b.dataset.value):b.dataset.value;fillPop();return
 case 'reset-filter':groups[opened].forEach(k=>draft[k]=wide[k]);fillPop();return
 case 'apply':filters={...draft};closePop();controlsChanged();return
 case 'reset':resetView();return
 case 'wide':{
   const active=onlyFav||shared
   filters={...wide};$('#query').value=''
   if(!active)shared=null
   controlsChanged();return
 }
 case 'remove':
  if(key==='favorites'){closeSet();return}
  filters[key]=wide[key];controlsChanged();return
 case 'prev':changePage(page-1);return
 case 'next':changePage(page+1);return
 case 'show':show(id);return
 case 'save':{
    const prev=fav.has(id)
    if(prev)fav.delete(id);else fav.add(id)
    const persisted=storage.set('favs',[...fav])
    if(selected)render(true)
    else if(onlyFav){page=Math.min(page,Math.max(0,Math.ceil(savedRows().length/perPage)-1));render(true)}
    else{
     header()
     const next=all.find(r=>r.id===id)
     $$('[data-do=save][data-id="'+id+'"]').forEach(el=>el.outerHTML=favoriteButton(next))
    }
    say(!persisted?'浏览器未允许保存，仅本次有效':prev?'已取消收藏':'已收藏 · 保存在本设备')
    return
 }
 case 'favorites':
   if(onlyFav)resetView()
   else{
    filters={...wide};$('#query').value='';onlyFav=true;shared=null;layer='home';controlsChanged()
   }
   return
 case 'exit-set':closeSet();return
 case 'back':back();return
 case 'view':{
    if(mode===key||selected)return
    if(mode==='list')listY=results.scrollTop
    mode=key;focused=false;shell()
    if(mode==='map')drawMap()
    else results.scrollTop=listY
    if(!sourceLocal&&!onlyFav)history.replaceState(history.state,'',viewLink())
    return
 }
 case 'pics':filters.pics=!filters.pics;controlsChanged();return
 case 'photos':return zoom(selected?.id===id?selected:filtered.find(h=>h.id===id),Number(index),b)
 case 'close-photos':return $('#lightbox').close()
 case 'photo-shift':return shift(b,Number(key),all)
 case 'rail-left':case 'rail-right':{
   const rail=$('.mapshortcuts')
   const dx=rail.children[1]?.offsetLeft-rail.children[0].offsetLeft||rail.clientWidth
   rail.scrollBy({left:(action==='rail-left'?-1:1)*dx*Math.max(1,Math.floor(rail.clientWidth/dx)),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
   return
 }
 case 'focus':focused=!focused;shell();return
 case 'reload-map':retryMap();return
 case 'layer':layer=key;render(true)
    if(!sourceLocal&&!onlyFav)history.replaceState({},'',viewLink())
    return
 case 'leg':chooseTrip(key);return
 case 'stop-select':case 'garden-select':{
   const stopChange=action==='stop-select'
   const r={...selected}
   if(stopChange)r.stop=r.stops.find(t=>t.id===id)
   else r.g=r.gardens.find(t=>t.id===id)
   r.after=r.g.after.find(t=>t.name===r.stop.name)||r.g.after[0]
   r.via=r.after?r.after.min+r.g.min:null
   selected=r
   chooseTrip(stopChange?'stop':'garden')
   return
 }
 case 'compare':return compare()
 case 'share':{
   closePop()
   if(sourceLocal){modal('本机数据不会公开','<p>本地预览的房源只在你的浏览器里。需要传递数据时可以导出 JSON，或由维护者更新网站。</p>'+$click('data','管理数据','primary'));return}
   if(onlyFav&&!selected&&!filtered.length){say('暂无收藏可分享');return}
   return shareDialog()
 }
 case 'share-confirm':dlg.close();return copy(shareState.url,'已复制分享链接')
 case 'native-share':
   try{await navigator.share(shareState);dlg.close()}catch(e){if(e.name!=='AbortError'){$('#shared-url').select()}}
   return
 case 'message':return copy(`您好，看到${selected.place.name}的两居整租信息，每月${quote(selected)}。请问房子还在吗？我们一家人想长租，能发下楼号、两间卧室和厨卫的连续视频吗？想确认一下楼层、电梯、最早入住日期，以及签一年含中介费和服务费的全部费用，谢谢！`,'已复制询房话术')
 case 'copy-title':return copy(selected.sources[+index].title,'标题已复制')
 case 'data':return dataPanel()
 case 'about':return about()
 case 'close':return dlg.close()
 case 'sample':{
   const h=db.homes[0]
   if(!h)return
   $('#payload').value=JSON.stringify({version:1,homes:[{id:h.id,area:h.area,rent:h.rent,spec:h.spec,role:h.role,owner:!!h.owner,note:h.note,sources:h.sources,...(h.size?{size:h.size}:{}),...(h.floor?{floor:h.floor}:{}),...(h.elevator!=null?{elevator:h.elevator}:{}),check:!!h.check,...(h.tag?{tag:h.tag}:{}),...(h.photos?.length?{photos:h.photos}:{})}]},null,2)
   $('#err').textContent='';$('#filename').textContent='当前首条房源示例';return
 }
 case 'review':review();return
 case 'accept':{
  if(!staged)return
  if(!storage.set('preview',staged)){modal('本机未能保存','<p>浏览器存储空间不足或已禁用。线上数据未更改。</p>');return}
  applyData(staged,true);staged=null;dlg.close();resetView(true);say('本机预览已保存');return
 }
 case 'export':{
   const blob=new Blob([JSON.stringify(db,null,2)+'\n'],{type:'application/json'})
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='homes.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return
 }
 case 'refresh-data':{
   b.disabled=true;b.textContent='正在读取…'
   try{
    const raw=await remote(true)
    storage.set('preview',null);applyData(raw,false)
    dlg.close();resetView();say('已读取线上数据 · '+db.updated)
   }catch{b.disabled=false;b.textContent='重试';$('#err').textContent='读取线上数据失败，原预览仍保留。'}
   return
 }
 case 'retry':return boot()
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(opened&&!pop.contains(e.target)&&!['menu','filter'].includes(b?.dataset.do))closePop()
 if(!b||b.disabled)return
 command(b).catch(err=>{console.warn(err.message);say('操作未完成，请重试')})
})
document.addEventListener('keydown',e=>{
 if(dlg.open||$('#lightbox').open)return
 if(e.key==='Escape'){
  if(opened)closePop()
  else if(focused){focused=false;shell()}
  else if(selected)back()

 }
 if(e.key==='Tab'&&opened){
   const items=pop.querySelectorAll('button:not(:disabled),input,select')
   if(e.shiftKey&&e.target===items[0]){items[items.length-1].focus();e.preventDefault()}
   else if(!e.shiftKey&&e.target===items[items.length-1]){items[0].focus();e.preventDefault()}
 }
})
$('#query').addEventListener('input',e=>{
 if(!db)return
 const q=e.target.value
 filters.q=q;clearTimeout(searchTimeout)
 $('[data-do=clear-query]').hidden=!q
 searchTimeout=setTimeout(()=>{if(filters.q===q)controlsChanged()},160)
})
$('[data-do=clear-query]').addEventListener('click',()=>{
 if(!db)return
 filters.q='';$('#query').value='';controlsChanged();$('#query').focus()
})
$('#query').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)e.target.blur()})
$('#sortline').addEventListener('change',e=>{filters.sort=e.target.value;controlsChanged()})
window.addEventListener('resize',position)
compact.addEventListener('change',()=>{if(db){focused=false;shell()}})
window.addEventListener('storage',e=>{if(e.key==='jj-v1-favs'&&db){fav.clear();for(const k of storage.read('favs',[]))fav.add(k);render(true)}})
async function boot(){
 try{
   const cached=storage.read('preview',null)
   if(cached){
    try{applyData(validate(parsePayload(JSON.stringify(cached))),true)}catch{storage.set('preview',null)}
   }
   if(!db)applyData(await remote(),false)
   readURL();render()
   if(sourceLocal)say('正在浏览本机预览数据')
 }catch(e){
   main.classList.remove('mapping');main.classList.add('listing');$('#geo').hidden=true;results.hidden=false
   results.innerHTML=`<div class="nothing"><h3>暂时无法加载数据</h3><p>${E(e.message)}</p>${$click('retry','重试','primary')}</div>`
   console.warn(e.message)
 }
}
$$('[data-symbol]').forEach(e=>e.innerHTML=I(e.dataset.symbol,20))
boot()
