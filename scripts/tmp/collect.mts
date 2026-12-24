import { gzipSync } from 'node:zlib'
const headers = { 'User-Agent': 'poe2-trade-overlay-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const api = 'https://www.pathofexile.com/api/trade2', L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SETS: Record<string, string[]> = {
  a: ['armour.boots', 'armour.chest', 'armour.gloves'], b: ['armour.helmet', 'armour.shield', 'accessory.ring'], c: ['accessory.amulet', 'accessory.belt', 'armour.quiver'],
  d: ['armour.focus', 'weapon.bow', 'weapon.wand'], e: ['weapon.crossbow', 'weapon.warstaff', 'jewel']
}
const BANDS: [number, number, string][] = [[4, 6, 'chaos'], [10, 20, 'chaos'], [1, 1, 'divine'], [2, 4, 'divine'], [6, 15, 'divine']]
const out: any[] = []
for (const category of process.argv[2].split(",")) for (const [min, max, option] of BANDS) {
  await sleep(3000)
  const query = { status: { option: 'securable' }, filters: { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: category } } }, trade_filters: { filters: { price: { min, max, option }, indexed: { option: '1day' } } } } }
  const res = await fetch(`${api}/search/poe2/${L}`, { method: 'POST', headers, body: JSON.stringify({ query, sort: { price: 'asc' } }) })
  if (!out.length) console.log('LIMITS', res.headers.get('x-rate-limit-ip'), res.headers.get('x-rate-limit-ip-state'))
  const s: any = await res.json().catch(() => ({}))
  console.log('BAND', category, option, min, s.total, s.error?.message ?? '')
  for (let i = 0; i < Math.min(80, s.result?.length ?? 0); i += 10) {
    const f = await fetch(`${api}/fetch/${s.result.slice(i, i + 10).join(',')}?query=${s.id}`, { headers })
    if (i === 0 && out.length < 10) console.log('FETCHLIM', f.headers.get('x-rate-limit-ip'), f.status)
    if (f.status === 429) { console.log('429'); await sleep(1000 * Number(f.headers.get('retry-after') ?? 30)); continue }
    const j: any = await f.json().catch(() => ({}))
    for (const x of j.result ?? []) if (x) {
      const { name, baseType, typeLine, rarity, ilvl, corrupted, properties, sockets, explicitMods, implicitMods, runeMods, enchantMods, fracturedMods, desecratedMods, grantedSkills, mirrored } = x.item
      out.push({ id: x.id, category, price: x.listing.price, indexed: x.listing.indexed, item: { name, baseType, typeLine, rarity, ilvl, corrupted, mirrored, properties, sockets, explicitMods, implicitMods, runeMods, enchantMods, fracturedMods, desecratedMods, grantedSkills } })
    }
    await sleep(1100)
  }
}
const b = gzipSync(JSON.stringify(out)).toString('base64')
console.log('AT', new Date().toISOString()); console.log('COUNT', out.length)
for (let i = 0; i < b.length; i += 4000) console.log('DATA:' + b.slice(i, i + 4000))
