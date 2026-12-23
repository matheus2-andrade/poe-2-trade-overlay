import { matchGemLine, rewardGem } from '../src/shared/gems'
import { ScreenMatcher } from '../src/shared/screenMatch'
import { TradeClient } from '../src/main/trade/client'
const c=new TradeClient('.cache',((u:string,i?:RequestInit)=>fetch(u,i)) as never,()=>'poe2-trade-overlay-cli/0.4 (uso pessoal)')
await c.ensureData('pt'); await c.ensureData('en')
console.log('gemas',c.gemNames.length,'nao lapidadas na traducao',[...c.translationMap!].filter(([,e])=>/^uncut/i.test(e)).slice(0,6))
const m=new ScreenMatcher(c.gemNames)
const ex=(a:number,k:string)=>(({exalted:1,divine:303,chaos:12,regal:0.4} as any)[k]??null)*a||null
for(const t of ['Nível da Habilidade 20: Céu em Queda','Nível da Habilidade 20: Cascata Triskelion','Nível da Habilidade 20: Alívio Rúnico','Nível da Habilidade 20: Fluxos Energéticos','Nível da Habilidade 20: Troca de Ânimo','Reforço: Runas Curativas']){
 const g=matchGemLine({text:t,bbox:{x0:0,y0:0,x1:1,y1:1}},m)!
 const r=await c.search(rewardGem(g.match.candidate.en,g.level),'Conquerors of Wraeclast',ex)
 console.log(t,'=>',g.match.candidate.en,g.level,JSON.stringify(r),c.lastPrices.join(' | '))
 await new Promise(r=>setTimeout(r,5000))}
