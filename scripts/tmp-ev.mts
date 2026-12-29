const h = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const api = 'https://www.pathofexile.com/api/trade2'
const q = async (label: string, filters: any[]) => {
  const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent('Conquerors of Wraeclast')}`, { method: 'POST', headers: h, body: JSON.stringify({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters }], filters: { type_filters: { filters: { category: { option: 'accessory.amulet' }, rarity: { option: 'nonunique' } } } } }, sort: { price: 'asc' } }) })).json()
  console.log(label, s.total ?? JSON.stringify(s.error)); await new Promise((r) => setTimeout(r, 2500))
}
await q('explicit 2144192055', [{ id: 'explicit.stat_2144192055' }])
await q('desecrated 2144192055', [{ id: 'desecrated.stat_2144192055' }])
await q('explicit min 32', [{ id: 'explicit.stat_2144192055', value: { min: 32 } }])
const all: any = await (await fetch(`${api}/data/stats`, { headers: h })).json()
for (const g of all.result) for (const e of g.entries) if (/^#%? (to|increased) Evasion Rating( \(Local\))?$/.test(e.text)) console.log(e.id, e.text)
