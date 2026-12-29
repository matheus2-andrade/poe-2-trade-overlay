import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
const UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2', m = process.argv[2]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1 }
if (m === 'app') {
  const queries: any[] = []
  const f = async (u: string, i: any) => { const r = await fetch(u, i); if (u.includes('/search/')) { const b: any = await r.clone().json().catch(() => ({})); console.log('  busca', r.status, b.total, b.error?.message ?? '', JSON.stringify(JSON.parse(i.body).query.stats)) } return r }
  const c = new TradeClient('.cache', f as never, () => UA)
  for (const ar of [15, 35]) {
    const t = `Classe do Item: Amuletos\nRaridade: Raro\nSufocador da Ventania\nAmuleto de Hematita\n--------\nRequer: Nível 59\n--------\nNível do Item: 80\n--------\n{ Modificador Implícito }\n+33(30-40) de vida máxima\n--------\n{ Modificador Prefixo }\nArmadura aumentada em ${ar}%\n{ Modificador Prefixo }\n+150 de vida máxima\n{ Modificador Sufixo }\n+23 à Força\n{ Modificador Sufixo }\n+32 à Destreza`
    const item = parseItemText(t)!
    const r: any = await c.search(item, L, (a, x) => (R[x] ? a * R[x] : null))
    console.log('ARMADURA', ar, JSON.stringify(r).slice(0, 900))
    await sleep(12000)
  }
} else {
  const life = 'pseudo.pseudo_total_life', ex = 'explicit.stat_3299347043', arm = 'explicit.stat_2866361420'
  const q = async (label: string, filters: any[], status = 'securable') => {
    await sleep(5500)
    const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: status }, stats: [{ type: 'and', filters: filters.map(([id, min]) => ({ id, value: { min } })) }], filters: { type_filters: { filters: { category: { option: 'accessory.amulet' }, rarity: { option: 'nonunique' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } } } }, sort: { price: 'asc' } }) })).json()
    if (!s.result?.length) return console.log(label, status, s.total, s.error?.message ?? '')
    const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json()
    console.log(label, status, s.total, g.result.filter(Boolean).map((x: any) => x.listing.price?.amount + ' ' + x.listing.price?.currency).join(', '))
    for (const x of g.result.filter(Boolean).slice(0, 2)) console.log('    ', x.item.typeLine, [...(x.item.implicitMods ?? []), ...(x.item.explicitMods ?? [])].map((e: any) => e.description).join(' / '))
  }
  if (m === 'site') { for (const n of [229, 210, 172, 150]) await q('vida total ' + n, [[life, n]]); await q('vida total 210', [[life, 210]], 'any'); await q('vida do mod 150', [[ex, 150]]); await q('vida do mod 138', [[ex, 138]]) }
  else { for (const [a, b] of [[172, 1], [172, 15], [172, 30], [150, 15], [130, 15], [130, 30]]) await q(`vida total ${a} armadura ${b}`, [[life, a], [arm, b]]); await q('vida 172 armadura 1', [[life, 172], [arm, 1]], 'any') }
}
