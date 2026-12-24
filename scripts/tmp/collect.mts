import { gzipSync } from 'node:zlib'
const headers = { 'User-Agent': 'poe2-trade-overlay-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const api = 'https://www.pathofexile.com/api/trade2', L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SETS: Record<string, string[]> = {
  a: ['armour.boots', 'armour.chest', 'armour.gloves', 'armour.helmet', 'armour.shield'],
  b: ['accessory.ring', 'accessory.amulet', 'accessory.belt', 'armour.quiver', 'armour.focus'],
  c: ['weapon.bow', 'weapon.wand', 'weapon.crossbow', 'weapon.warstaff', 'jewel']
}
const BANDS: [number, number, string][] = [[6, 20, 'chaos'], [2, 10, 'divine']]
const out: any[] = []
for (const category of SETS[process.argv[2]]) for (const [min, max, option] of BANDS) {
  await sleep(11000)
  const query = { status: { option: 'securable' }, filters: { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: category } } }, trade_filters: { filters: { price: { min, max, option }, indexed: { option: '1day' } } } } }
  const res = await fetch(`${api}/search/poe2/${L}`, { method: 'POST', headers, body: JSON.stringify({ query, sort: { price: 'asc' } }) })
  if (!out.length) console.log('LIMITS', res.headers.get('x-rate-limit-ip'), res.headers.get('x-rate-limit-ip-state'))
  const s: any = await res.json().catch(() => ({}))
  const ids = Array.from({ length: 10 }, (_, i) => s.result?.[i * 10 + 3]).filter(Boolean)
  console.log('BAND', category, option, s.total, s.error?.message ?? '', ids.length)
  if (!ids.length) continue
  const f: any = await (await fetch(`${api}/fetch/${ids.join(',')}?query=${s.id}`, { headers })).json().catch(() => ({}))
  for (const x of f.result ?? []) if (x) { delete x.item.icon; out.push({ id: x.id, category, price: x.listing.price, indexed: x.listing.indexed, item: x.item }) }
}
const b = gzipSync(JSON.stringify(out)).toString('base64')
console.log('COUNT', out.length)
for (let i = 0; i < b.length; i += 4000) console.log('DATA:' + b.slice(i, i + 4000))
