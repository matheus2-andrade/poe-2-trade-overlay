/**
 * Confere, com dados reais, quantos itens da tabela de preços têm nome em português
 * e quais ficam só em inglês. Roda no CI depois do prices-cli, que deixa os preços em cache.
 */
import { join } from 'node:path'
import { PriceService } from '../src/main/prices/service'
import { TradeClient } from '../src/main/trade/client'
import { alignNames } from '../src/shared/alignNames'
import { normKey, type TradeItemsData } from '../src/shared/tradeData'

const dir = join(process.cwd(), '.cache')
const ua = (): string => 'poe2-trade-overlay-cli/0.8 (uso pessoal)'
const svc = new PriceService({ dataDir: join(dir, 'prices'), fetchFn: (u, i) => fetch(u, i), userAgent: ua, league: () => process.env.LEAGUE ?? 'auto' })
await svc.loadFromDisk()
const snap = svc.state.snapshot ?? (await svc.refresh()).snapshot
if (!snap) throw new Error('sem preços')

const trade = new TradeClient(dir, ((u: string, i?: RequestInit) => fetch(u, i)) as never, ua)
await trade.ensureData('pt')
const names = trade.portugueseNames ?? {}

for (const category of new Set(snap.items.map((i) => i.category))) {
  const items = [...new Set(snap.items.filter((i) => i.category === category).map((i) => i.name))]
  const missing = items.filter((n) => !names[normKey(n)])
  const samples = items.filter((n) => names[normKey(n)]).slice(0, 4)
  console.log(`${category}: ${items.length - missing.length}/${items.length} em português`)
  console.log(`   ex.: ${samples.map((n) => `${n} = ${names[normKey(n)]}`).join(' | ')}`)
  if (missing.length) console.log(`   só em inglês: ${missing.join(' | ')}`)
}

// Bases e gemas que faltam na lista em português: mostra onde o alinhamento muda, para conferir a olho.
const items = async (host: string): Promise<TradeItemsData> =>
  (await (await fetch(`https://${host}.pathofexile.com/api/trade2/data/items`, { headers: { 'User-Agent': ua() } })).json()) as TradeItemsData
const [en, pt] = [await items('www'), await items('br')]
const bases = (d: TradeItemsData, id: string): string[] =>
  (d.result.find((g) => g.id === id)?.entries ?? []).filter((e) => !e.flags?.unique).map((e) => e.type)
for (const { id } of en.result) {
  const [e, p] = [bases(en, id), bases(pt, id)]
  if (e.length === p.length) continue
  const at = alignNames(e, p)
  console.log(`${id}: ${p.length}/${e.length} bases na lista, ${at.filter((n) => n === null).length} sem par certo`)
  let shift = 0
  at.forEach((n, i) => {
    if (n === null || n - i === shift) return
    shift = n - i
    console.log(`   +${shift}: ${[0, 1, 2, 3].filter((k) => at[i + k] != null).map((k) => `${p[i + k]} = ${e[at[i + k]!]}`).join(' | ')}`)
  })
}
