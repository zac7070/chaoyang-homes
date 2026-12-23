// Node 22+. Local validation and merging only. No network or Git credentials.
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {parsePayload,merge,validate} from './model.js'
const src=new URL('./data/homes.json',import.meta.url)
const [op,file,...flags]=process.argv.slice(2)
try{
 if(!['check','merge','replace'].includes(op)||op==='check'&&(file||flags.length)||op!=='check'&&(!file||flags.some(f=>f!=='--write'))){
  throw new Error('用法为 node update.mjs check 或 node update.mjs merge|replace 文件名 [--write]')
 }
 const before=op==='replace'?null:validate(parsePayload(readFileSync(src,'utf8')))
 const next=op==='check'?before:merge(before,parsePayload(readFileSync(file,'utf8')),op==='replace')
 const active=next.homes.filter(h=>!h.inactive)
 const count=active.reduce((n,h)=>n+h.sources.length,0)
 console.log('数据通过校验 · '+next.updated+' · '+active.length+' 组 · '+count+' 条来源')
 if(op!=='check'){
  if(flags.includes('--write')){
   const tmp=new URL('./data/.homes.tmp',import.meta.url)
   writeFileSync(tmp,JSON.stringify(next,null,2)+'\n',{encoding:'utf8',flag:'wx'})
   renameSync(tmp,src)
   console.log('已更新本机 data/homes.json，未发布')
  }else console.log('预览结束。加 --write 可写入本机 data/homes.json')
 }
}catch(e){console.error(e.message);process.exitCode=1}
