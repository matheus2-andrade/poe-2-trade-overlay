import { TradeClient } from '../src/main/trade/client'
const UA={'User-Agent':'poe2-trade-overlay-cli/0.4 (uso pessoal)','Content-Type':'application/json',Accept:'application/json'}
const w='https://www.pathofexile.com/api/trade2'
const j=async(u:string,i:any={})=>{const r=await fetch(u,{...i,headers:UA});return {s:r.status,h:[r.headers.get('x-rate-limit-ip'),r.headers.get('x-rate-limit-ip-state')],b:await r.json().catch(()=>null) as any}}
const names=['Skyfall','Triskelion Cascade','Runic Reprieve','Leylines','Animus Exchange','Healing Runes']
for(const t of ['SkillGems','Gems','SupportGems','UncutGems','SpiritGems']) for(const k of ['exchange/current/overview','stash/current/item/overview','stash/current/overview']){
 const r=await j(`https://poe.ninja/poe2/api/economy/${k}?league=${encodeURIComponent('Conquerors of Wraeclast')}&type=${t}`)
 console.log(t,k,r.s,r.b?.lines?.length,JSON.stringify(r.b?.lines?.[0])?.slice(0,300))
}
const en=(await j(w+'/data/items')).b, pt=(await j('https://br.pathofexile.com/api/trade2/data/items')).b
const g=(d:any)=>d.result.filter((x:any)=>/gem/i.test(x.id))
console.log(g(en).map((x:any)=>[x.id,x.entries.length]),g(pt).map((x:any)=>[x.id,x.entries.length]))
for(const n of names) console.log(n,JSON.stringify(g(en).flatMap((x:any)=>x.entries).filter((e:any)=>e.type===n)))
const f=(await j(w+'/data/filters')).b
console.log(JSON.stringify(f.result.filter((x:any)=>['misc_filters','type_filters'].includes(x.id))).slice(0,9000))
const c=new TradeClient('.cache',((u:string,i?:RequestInit)=>fetch(u,i)) as never,()=>UA['User-Agent']); await c.ensureData('pt')
for(const n of ['Céu em Queda','Cascata Triskelion','Alívio Rúnico','Fluxos Energéticos','Troca de Ânimo','Runas Curativas']) console.log(n,'=>',c.translate(n))
const L='Conquerors%20of%20Wraeclast'
const q=async(type:string,filters:any,tag:string)=>{
 const r=await j(`${w}/search/poe2/${L}`,{method:'POST',body:JSON.stringify({query:{status:{option:'securable'},type,filters},sort:{price:'asc'}})})
 console.log('##',type,tag,r.s,r.h.join(' '),'total',r.b?.total,r.b?.error?.message??'')
 const ids=(r.b?.result??[]).slice(0,10)
 if(ids.length){const x=await j(`${w}/fetch/${ids.join(',')}?query=${r.b.id}`)
  for(const e of x.b.result) console.log('  ',e.listing.price?.amount,e.listing.price?.currency,JSON.stringify({c:e.item.corrupted,s:e.item.sockets?.length,p:e.item.properties?.map((p:any)=>p.name+':'+p.values?.[0]?.[0])}).slice(0,260))}
 await new Promise(r=>setTimeout(r,11000))}
for(const n of names.slice(0,5)) {await q(n,{},'any'); await q(n,{misc_filters:{filters:{gem_level:{min:20,max:20}}}},'lvl20')}
await q('Healing Runes',{},'any')
