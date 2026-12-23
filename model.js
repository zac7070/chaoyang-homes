// The browser and the optional local publishing tool share the same data checks.
export const validDate=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const okid=s=>typeof s==='string' && /^[a-zA-Z0-9_-]{1,72}$/.test(s) && !['__proto__','prototype','constructor'].includes(s)
const num=(n,max=999999)=>typeof n==='number'&&isFinite(n)&&n>0&&n<=max
function assert(t,why){ if(!t) throw Error(why) }
const str=(s,max=200)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u0008\u000b\u000e-\u001f]/.test(s)
function checkPoint(v,k){
  assert(obj(v)&&str(v.name,80)&&!/[|,]/.test(v.name),k+' 的名称无效，不能含英文逗号或竖线')
  assert(Array.isArray(v.pos)&&v.pos.length===2&&num(v.pos[0],138)&&v.pos[0]>73&&num(v.pos[1],55)&&v.pos[1]>3,k+' 需要高德经纬度 [经度, 纬度]')
}
function checkLeg(l,k,refs){
  assert(obj(l)&&num(l.min,999)&&Number.isInteger(l.min)&&num(l.m,200000),k+' 需要整数分钟 min 和米数 m')
  if(refs) assert(okid(l.id)&&Object.hasOwn(refs,l.id),k+' 引用的位置不存在')
}
function checkPaths(items,k,refs){
  assert(Array.isArray(items)&&items.length>0&&items.length<=20,k+' 至少配置一条路线')
  items.forEach(l=>checkLeg(l,k,refs))
  assert(new Set(items.map(l=>l.id)).size===items.length,k+' 路线重复')
}
function checkSource(s,k) {
  assert(obj(s)&&str(s.site,40)&&str(s.title,260)&&validDate(s.date),k+' 来源需要 site、title 和 date（YYYY-MM-DD）')
  if(s.dateFrom!=null)assert(validDate(s.dateFrom)&&s.dateFrom<=s.date,k+' 发布日期范围不正确')
  if(s.xhs!=null)assert(s.site==='小红书'&&/^[0-9a-f]{24}$/.test(s.xhs),k+' 笔记 ID 无效')
  if(s.url!=null){
    let u
    try {u=new URL(s.url)}catch{}
    assert(u&&str(s.url,1800)&&u.protocol==='https:'&&!u.username&&!u.password,k+' 来源只接受公开 HTTPS 链接')
  }
}
export function parsePayload(input){
  const raw=String(input).trim()
  assert(raw.length<=3500000,'导入文件不能超过 3.5 MB')
  // No DOM insertion, eval, fetching or execution of imported page code.
  const embedded=raw.startsWith('<')?raw.match(/<script\s+(?=[^>]*\bid\s*=\s*["']jinju-data["'])(?=[^>]*\btype\s*=\s*["']application\/json["'])[^>]*>([\s\S]*?)<\/script\s*>/i):null
  assert(!raw.startsWith('<')||embedded,'网页需要包含 id 为 jinju-data 的 JSON 数据块')
  let data
  try{data=JSON.parse(embedded?embedded[1]:raw)}catch{throw Error('JSON 格式有误，请检查引号、括号和逗号')}
  assert(obj(data)&&data.version===1&&Array.isArray(data.homes),'请提供 version 为 1 且含 homes 数组的 JSON')
  assert(!/(?:xsec_token|web_session|xsec_source|authorization\s*:|bearer\s+[\w.-]{12}|[?&](?:access_token|token|api_key|secret|sessionid)=|["'](?:cookie|password|secret|apiKey|accessToken|__proto__|constructor|prototype)["']\s*:)/i.test(JSON.stringify(data)),'文件含登录、令牌或受限字段，已停止导入')
  return data
}
export function validate(data){
  assert(data.version===1&&validDate(data.updated),'请将 updated 填写为 YYYY-MM-DD')
  checkPoint(data.destination,'通勤终点')
  for(const field of ['areas','stops','schools']){
    assert(obj(data[field]),'缺少 '+field)
    for(const [k,v] of Object.entries(data[field])){
      assert(okid(k),'不支持的位置编号 · '+k)
      checkPoint(v,k)
      if(field==='stops') assert(str(v.exit,10),k+' 缺少出入口')
      if(field==='schools'){
        assert(v.public===true&&str(v.address,120),k+' 需填写公办园地址并确认 public 为 true')
        assert(!v.phones||Array.isArray(v.phones)&&v.phones.every(p=>/^[\d -]{6,20}$/.test(p)),k+' 电话格式不正确')
        if(v.stops) checkPaths(v.stops,k,data.stops)
        if(v.ride) checkLeg(v.ride,k)
      }
      if(field==='areas'){
        checkPaths(v.stops,k+' 地铁',data.stops)
        checkPaths(v.schools,k+' 公办园',data.schools)
        checkLeg(v.ride,k+' 电动车')
      }
      for(const f of ['remark','ref']) if(v[f]!=null)assert(str(v[f],280),k+' '+f+' 过长或为空')
    }
  }
  const ids=new Set()
  assert(Array.isArray(data.homes)&&data.homes.length<=3000,'最多支持 3000 组房源')
  for(const [i,v] of data.homes.entries()){
    const k='第 '+(i+1)+' 组房源'
    assert(obj(v)&&okid(v.id)&&!ids.has(v.id),k+' 的 id 无效或重复')
    ids.add(v.id)
    assert(okid(v.area)&&Object.hasOwn(data.areas,v.area),k+' 的小区编号不存在')
    assert(num(v.rent,999999)&&Number.isInteger(v.rent),k+' 的 rent 必须为正整数')
    assert(str(v.role,40)&&str(v.spec,230),k+' 请填写 role 和 spec')
    for(const f of ['size','floor']) if(v[f]!=null) assert(num(v[f],2000),k+' 的 '+f+' 格式错误')
    for(const f of ['owner','elevator','check','estimate','fromPrice','inactive']) if(v[f]!=null) assert(typeof v[f]==='boolean',k+' 的 '+f+' 应为 true 或 false')
    for(const f of ['note','tag'])if(v[f]!=null) assert(str(v[f],720),k+' 的 '+f+' 格式错误')
    assert(Array.isArray(v.sources)&&v.sources.length>0&&v.sources.length<=30,k+' 请至少填写一个来源')
    v.sources.forEach(s=>checkSource(s,k))
    if(v.photos!=null){
      assert(Array.isArray(v.photos)&&v.photos.length<=18,k+' 图片需为数组，最多 18 张')
      for(const photo of v.photos){
        assert(obj(photo)&&str(photo.src,150)&&/^assets\/rooms\/[\w-]+\.(webp|jpg|jpeg|avif|png)$/i.test(photo.src),k+' 图片路径无效，请放入 assets/rooms')
        assert(photo.xhs==null||v.sources.some(s=>s.xhs===photo.xhs),k+' 图片来源和房源不符')
        assert(photo.cover==null||typeof photo.cover==='boolean',k+' 视频封面属性无效')
      }
      assert(new Set(v.photos.map(p=>p.src)).size===v.photos.length,k+' 图片重复')
    }
  }
  return data
}
export function merge(base,payload,replace=false){
  if(replace||!base)return validate(payload)
  const out={...base}
  if(payload.updated!=null){assert(validDate(payload.updated),'更新日期格式有误');out.updated=payload.updated}
  if(payload.destination!=null)assert(JSON.stringify(payload.destination)===JSON.stringify(base.destination),'更换通勤终点时请导入完整数据并选择替换')
  for(const field of ['areas','schools','stops']) if(payload[field]!=null){
    assert(obj(payload[field]),field+' 需使用对象')
    out[field]={...base[field],...payload[field]}
  }
  const by=new Map(base.homes.map(v=>[v.id,v])), seen=new Set()
  payload.homes.forEach(h=>{
    assert(okid(h?.id)&&!seen.has(h.id),'同次导入的房源 id 无效或重复')
    seen.add(h.id)
    if(h.inactive===true)by.delete(h.id)
    else by.set(h.id,h)
  })
  out.homes=[...by.values()]
  return validate(out)
}
export const defaults=Object.freeze({q:'',min:0,max:7000,stop:'',walk:15,ride:20,kid:15,via:0,lift:false,owner:false,low:false,pics:false,size:0,source:'',school:'',age:0,scope:'normal',sort:'rank'})
export const wide=Object.freeze({...defaults,max:0,walk:0,ride:0,kid:0,scope:'all'})
export function prepare(data){
  const join=(items,table)=>items.map(e=>({...table[e.id],...e})).sort((a,b)=>a.min-b.min)
  return data.homes.filter(h=>!h.inactive).map((h,rank)=>{
    const area=data.areas[h.area]
    const stops=join(area.stops,data.stops),gardens=join(area.schools,data.schools).map(g=>({...g,after:join(g.stops||[],data.stops)}))
    const latest=h.sources.map(v=>v.date).sort().at(-1)
    const latestFrom=h.sources.map(v=>v.dateFrom||v.date).sort().at(-1)
    const keywords=[area.name,h.role,h.spec,h.tag,h.note,...stops.map(s=>s.name+s.exit),...gardens.map(g=>g.name),...h.sources.flatMap(s=>[s.site,s.title])].join(' ').toLowerCase().replace(/\s/g,'')
    return {...h,place:area,rank,stops,gardens,latest,latestFrom,keywords}
  })
}
export function locate(h,f){
  const stop=h.stops.find(s=>!f.stop||s.name===f.stop)
  const gs=h.gardens.filter(g=>!f.school||g.id===f.school)
  const path=g=>g.after.find(v=>!f.stop||v.name===f.stop)
  const g=gs.find(g=>(!f.kid||g.min<=f.kid)&&(!f.via||path(g)&&g.min+path(g).min<=f.via))||gs[0]
  if(!stop||!g)return null
  const after=path(g)
  return {...h,stop,g,after,via:after?g.min+after.min:null}
}
export function query(all,f,asOf,saved,onlySaved=false){
  const terms=f.q.toLowerCase().trim().split(/\s+/)
  const rows=[]
  for(const h of all){
    if(onlySaved&&!saved.has(h.id))continue
    if(f.scope==='normal'&&h.check||f.scope==='check'&&!h.check)continue
    if(f.min&&h.rent<f.min||f.max&&(h.rent>f.max||h.fromPrice&&h.rent===f.max)||f.size&&!(h.size>=f.size))continue
    if(f.low&&!(h.floor&&h.floor<=3)||f.lift&&!h.elevator||f.owner&&!h.owner)continue
    if(f.pics&&!h.photos?.length)continue
    if(f.source&&!h.sources.some(s=>s.site===f.source))continue
    if(f.age&&Date.parse(asOf)-Date.parse(h.latestFrom)>=f.age*86400000)continue
    if(!terms.every(x=>h.keywords.includes(x)))continue
    const r=locate(h,f)
    if(!r||f.walk&&r.stop.min>f.walk||f.ride&&h.place.ride.min>f.ride||f.kid&&r.g.min>f.kid||f.via&&(!r.via||r.via>f.via))continue
    rows.push(r)
  }
  const val=r=>({rent:r.rent,latest:-Date.parse(r.latest),walk:r.stop.min,ride:r.place.ride.min,kid:r.g.min,via:r.via??999,size:-(r.size||0)})[f.sort]??r.rank
  return rows.sort((a,b)=>val(a)-val(b)||a.rank-b.rank)
}
