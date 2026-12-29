import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { clean, ptText } from './ptText.mjs'
const Old = (await import('../old/src/main/trade/client' as string)).TradeClient as typeof TradeClient
const oldParse = (await import('../old/src/shared/itemText' as string)).parseItemText as typeof parseItemText
const UA = 'vaalet-cli/0.4 (uso pessoal)', L = 'Conquerors of Wraeclast', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60, mirror: 600000 }
const toEx = (a: number, c: string) => (RATES[c] ? a * RATES[c] : null)
const m = process.argv[2], host = m.endsWith('en') ? 'www' : 'br', api = `https://${host}.pathofexile.com/api/trade2`
async function find(filters: any, stats: any[] = [], extra: any = {}) {
  await sleep(6000)
  const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, ...extra, stats: [{ type: 'and', filters: stats }], filters }, sort: { price: 'asc' } }) })).json().catch(() => ({}))
  if (!s.result?.length) { console.log('vazio', s.total, s.error?.message); return { total: 0, items: [] } }
  const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json()
  return { total: s.total, items: (g.result ?? []).filter(Boolean) }
}
const enText = (it: any) => [`Item Class: Tablet`, `Rarity: ${it.rarity}`, ...(it.name ? [it.name] : []), it.typeLine, '--------', `Item Level: ${it.ilvl}`, '--------', ...(it.implicitMods ?? []).flatMap((x: any) => ['{ Implicit Modifier }', clean(x.description)]), '--------', ...(it.explicitMods ?? []).flatMap((x: any) => ['{ Prefix Modifier }', clean(x.description)]), ...(it.corrupted ? ['--------', 'Corrupted'] : [])].join('\n')
const clients = [new Old('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA), new TradeClient('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA)]
async function price(n: number, text: string) {
  await sleep(11000)
  const item = [oldParse, parseItemText][n](text)!
  if (n === 0 && item.rarity === 'Normal') return 'tabela do poe.ninja'
  let r = await clients[n].search(item, L, toEx)
  for (let i = 0; r.kind === 'wait' && i < 2; i++) { await sleep((r.seconds + 1) * 1000); r = await clients[n].search(item, L, toEx) }
  if (r.kind !== 'listings') return JSON.stringify(r)
  const k = r.compared, c = (v: any) => (v == null ? '-' : (v / 12).toFixed(1))
  return `${c(r.suggested)} caos, min ${c(r.min)} med ${c(r.median)} | ${k?.basis} ${r.total} melhores ${k?.better?.total ?? '='} | não lidos ${k?.unread} | ${k?.features.map((x: any) => `${x.minor ? '~' : ''}${x.label}${/\d/.test(x.label) || x.value === null ? '' : ' ' + x.value}`).join(' / ')}`
}
const USES = 'pseudo.pseudo_number_of_uses_remaining'
const F = (rarity: string, min?: number, max?: number) => ({ type_filters: { filters: { category: { option: 'map.tablet' }, rarity: { option: rarity } } }, ...(min ? { trade_filters: { filters: { price: { min, max, option: 'divine' } } } } : {}) })

const { readMods } = await import('../src/shared/tradeData')
const en = m.endsWith('en')
if (m.startsWith('unica')) {
  // Uma busca por nome: a mesma peça do site e do app.
  const names = en ? [['The Grand Project', 'Irradiated Tablet'], ['Anoint in Blood', 'Ritual Tablet'], ['Wraeclast Besieged', 'Breach Tablet']] : [['O Projeto Grandioso', 'Tábua Irradiada'], ['Ungir com Sangue', 'Tábua de Ritual'], ['Domínio Total', 'Tábua Irradiada'], ['Visões do Paraíso', 'Tábua Irradiada']]
  for (const [name, type] of names) {
    const r = await find({}, [], { name, type })
    const x = r.items[0]
    if (!x) { console.log('== sem anúncio', name); continue }
    const t = en ? enText(x.item) : ptText(x.item)
    console.log(`== ${name} | total ${r.total} | site: ${r.items.map((y: any) => y.listing.price.amount + ' ' + y.listing.price.currency).join(', ')} | ${clean(x.item.implicitMods[0].description).split('\n')[1]}`)
    console.log('  AGORA', await price(1, t))
  }
} else {
  const c = clients[1] as any
  await c.ensureData(en ? 'en' : 'pt')
  const { readOptions } = await import('../src/shared/tradeData')
  const seen = new Set<string>()
  for (const rar of ['rare', 'magic', 'unique']) for (const min of [0, 1]) {
    const r = await find(F(rar, min || undefined, 20))
    for (const x of r.items) {
      const i = parseItemText(en ? enText(x.item) : ptText(x.item))!
      if (!i.uses) console.log('SEM USOS', x.item.typeLine)
      for (const u of readMods(i.lines, c.matchers[en ? 'en' : 'pt'], readOptions(i)).unread) if (!seen.has(u)) { seen.add(u); console.log('NÃO LIDO', rar, '|', u, '|', JSON.stringify(x.item.explicitMods.find((e: any) => clean(e.description).includes(u))).slice(0, 300)) }
    }
    console.log(rar, min, r.items.length, 'lidos')
  }
  // Textos parecidos na lista do site.
  for (const t of c.matchers[en ? 'en' : 'pt'].filter((q: any) => q.group === 'explicit' && /(Mapa contém|Map contains)/i.test(q.regex.source))) console.log('LISTA', t.id, t.regex.source)
}
