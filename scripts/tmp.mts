import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { clean, ptText } from './ptText.mjs'
const Old = (await import('../old/src/main/trade/client' as string)).TradeClient as typeof TradeClient
const oldParse = (await import('../old/src/shared/itemText' as string)).parseItemText as typeof parseItemText
const UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', m = process.argv[2]
const api = `https://${m.endsWith('en') ? 'www' : 'br'}.pathofexile.com/api/trade2`
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1 }
const cs = [Old, TradeClient].map((C) => new C('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA))
async function price(n: number, t: string) {
  await sleep(8000)
  const item = [oldParse, parseItemText][n](t)!
  let r: any = await cs[n].search(item, L, (a, x) => (R[x] ? a * R[x] : null))
  for (let i = 0; r.kind === 'wait' && i < 2; i++) { await sleep((r.seconds + 1) * 1000); r = await cs[n].search(item, L, (a, x) => (R[x] ? a * R[x] : null)) }
  const c = (v: any) => (v == null ? '-' : v.toFixed(1))
  return r.kind !== 'listings' ? JSON.stringify(r) : `${c(r.suggested)} ex | ${r.compared.basis} ${r.total} | ${r.compared.features.map((f: any) => f.id.replace('explicit.', '') + '=' + f.value).join(' ')}`
}
const both = async (t: string) => { console.log('  ANTES', await price(0, t)); console.log('  AGORA', await price(1, t)) }
if (m === 'dele') for (const ar of [15, 35]) {
  console.log('== Gale Choker, armadura', ar)
  await both(`Classe do Item: Amuletos\nRaridade: Raro\nSufocador da Ventania\nAmuleto de Heliotrópio\n--------\nRequer: Nível 59\n--------\nNível do Item: 80\n--------\n{ Modificador Implícito }\n+33(30-40) de vida máxima\n--------\n{ Modificador Prefixo }\nArmadura aumentada em ${ar}%\n{ Modificador Prefixo }\n+150 de vida máxima\n{ Modificador Sufixo }\n+23 à Força\n{ Modificador Sufixo }\n+32 à Destreza`)
}
else {
  const ids = m === 'joia' ? ['2106365538', '2866361420', '1509134228'] : ['2866361420', '2106365538']
  for (const id of ids) {
    await sleep(6000)
    const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [{ id: 'explicit.stat_' + id }] }], filters: { type_filters: { filters: { category: { option: m === 'joia' ? 'jewel' : 'accessory.amulet' }, rarity: { option: 'rare' } } }, trade_filters: { filters: { price: { min: 1, max: 3, option: 'divine' } } } } }, sort: { price: 'asc' } }) })).json()
    if (!s.result?.length) { console.log('vazio', id, s.total, s.error?.message); continue }
    const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 1).join(',')}?query=${s.id}`, { headers: H })).json()
    const x = g.result[0]
    console.log(`== ${x.item.typeLine} pedem ${x.listing.price.amount} ${x.listing.price.currency}`)
    await both(m.endsWith('en') ? [`Item Class: Amulets`, `Rarity: Rare`, x.item.name, x.item.typeLine, '--------', `Item Level: ${x.item.ilvl}`, '--------', ...(x.item.implicitMods ?? []).flatMap((e: any) => ['{ Implicit Modifier }', clean(e.description)]), '--------', ...x.item.explicitMods.flatMap((e: any) => ['{ Prefix Modifier }', clean(e.description)])].join('\n') : ptText(x.item))
  }
}
