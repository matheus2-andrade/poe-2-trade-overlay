const H = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const L = 'Conquerors of Wraeclast', api = 'https://www.pathofexile.com/api/trade2'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const stats: any = await (await fetch(`${api}/data/stats`, { headers: H })).json()
const find = (re: RegExp) => stats.result.flatMap((g: any) => g.entries.filter((e: any) => re.test(e.text)).map((e: any) => [e.id, e.text, e.option ? JSON.stringify(e.option).slice(0, 1500) : '']))
async function s(name: string, query: any, take = 6, sort: any = { price: 'asc' }) {
  await sleep(7000)
  const r: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query, sort }) })).json().catch(() => ({}))
  console.log(`\n### ${name}: total ${r.total} ${r.error?.message ?? ''}`)
  if (!r.result?.length) return []
  const f: any = await (await fetch(`${api}/fetch/${r.result.slice(0, take).join(',')}?query=${r.id}`, { headers: H })).json()
  return f.result.filter(Boolean)
}
const st = { option: 'securable' }
const show = (x: any, full = false) => {
  const i = x.item
  console.log(x.listing.price?.amount, x.listing.price?.currency, '|', i.name, i.typeLine, i.corrupted ? 'corr' : '', i.sanctified ? 'sanct' : '')
  for (const k of ['enchantMods', 'runeMods', 'implicitMods', 'explicitMods', 'desecratedMods', 'grantedSkills']) for (const m of i[k] ?? []) console.log('   ', k, m.hash, '|', m.description ?? JSON.stringify(m))
  if (full) console.log(JSON.stringify(i))
}
const uq = (name: string, x: any = {}) => ({ status: st, name, ...x })
const m = process.argv[2]
if (m === 'stats') {
  console.log(stats.result.map((g: any) => [g.id, g.entries.length]))
  for (const re of [/affinity/i, /withered magnitude/i, /magnitude of wither/i, /decay/i, /can roll/i, /level of all (spell|curse|chaos spell) skills/i, /cost efficiency/i, /maximum power charges/i, /attribute requirements/i, /skill gems have no/i]) { console.log('\n==', re); for (const e of find(re)) console.log(...e) }
  const pt: any = await (await fetch('https://br.pathofexile.com/api/trade2/data/stats', { headers: H })).json()
  const ids = new Set([/affinity/i, /can roll/i, /withered magnitude/i].flatMap((r) => find(r).map((e: any) => e[0])))
  for (const g of pt.result) for (const e of g.entries) if (ids.has(e.id)) console.log('pt', e.id, e.text)
  for (const g of stats.result) { const o = g.entries.filter((e: any) => e.option); if (o.length) console.log('OPTION', g.id, o.map((e: any) => `${e.id} ${e.text} (${e.option.options?.length})`)) }
}
if (m === 'joia') {
  const a = await s('baratos', uq("Pale Sovereign's Demand"), 10); a.forEach((x: any, n: number) => show(x, n === 0))
  const b = await s('caros', uq("Pale Sovereign's Demand"), 10, { price: 'desc' }); b.forEach((x: any) => show(x))
  const c = await s('>=60div', uq("Pale Sovereign's Demand", { filters: { trade_filters: { filters: { price: { min: 60, option: 'divine' } } } } }), 10); c.forEach((x: any) => show(x))
}
if (m === 'luva') {
  const ids = [...new Set(find(/can roll|withered magnitude/i).map((e: any) => e[0]))].slice(0, 25)
  for (const id of ids as string[]) { const a = await s(id, { status: st, stats: [{ type: 'and', filters: [{ id }] }], filters: { type_filters: { filters: { category: { option: 'armour.gloves' } } } } }, 3); a.forEach((x: any, n: number) => show(x, n === 0)) }
}
if (m === 'cajado') {
  const ids = find(/level of all (spell|curse) skills/i).map((e: any) => e[0])
  for (const id of ids as string[]) { const a = await s(id, { status: st, stats: [{ type: 'and', filters: [{ id }] }], filters: { type_filters: { filters: { category: { option: 'weapon.staff' } } } } }, 3); a.forEach((x: any, n: number) => show(x, n === 0)) }
}
if (m === 'vertex') {
  const a = await s('corrompido', uq('The Vertex', { filters: { misc_filters: { filters: { corrupted: { option: 'true' } } } } }), 5); a.forEach((x: any, n: number) => show(x, n === 0))
  const ids = find(/cost efficiency/i).map((e: any) => e[0])
  for (const id of ids as string[]) { const b = await s(id, uq('The Vertex', { stats: [{ type: 'and', filters: [{ id }] }] }), 3); b.forEach((x: any) => show(x)) }
}
