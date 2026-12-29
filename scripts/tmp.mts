const L = 'Conquerors of Wraeclast', H = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')
const get = async (u: string) => (await fetch(u, { headers: H })).json().catch(() => null) as any
async function s(host: string, name: string, query: any, full = 0, take = 10) {
  await sleep(8000)
  const api = `https://${host}.pathofexile.com/api/trade2`
  const r: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, ...query }, sort: { price: 'asc' } }) })).json().catch(() => ({}))
  console.log(`\n### ${host} ${name}: ${r.total} ${r.error?.message ?? ''}`)
  if (!r.result?.length) return
  const f = await get(`${api}/fetch/${r.result.slice(0, take).join(',')}?query=${r.id}`)
  f.result.filter(Boolean).forEach((x: any, n: number) => {
    const i = x.item
    console.log(`${x.listing.price?.amount} ${x.listing.price?.currency} | ${i.rarity} ${i.name} ${i.typeLine} [${i.baseType}] ilvl ${i.ilvl} ${i.corrupted ? 'corr' : ''}`, ['enchantMods', 'implicitMods', 'explicitMods', 'desecratedMods'].flatMap((k) => (i[k] ?? []).map((m: any) => `${k.slice(0, 3)}:${m.hash?.replace('stat.', '')}:${clean(m.description)}`)).join(' / '))
    if (n < full) console.log(JSON.stringify(i))
  })
}
const cat = (option: string, rarity?: string, min?: number) => ({ filters: { type_filters: { filters: { category: { option }, ...(rarity ? { rarity: { option: rarity } } : {}) } }, ...(min ? { trade_filters: { filters: { price: { min, option: 'divine' } } } } : {}) } })
const m = process.argv[2]
if (m === 'dados') {
  const fl = await get('https://www.pathofexile.com/api/trade2/data/filters')
  const t = fl.result.find((g: any) => g.id === 'type_filters'); console.log(t.filters.find((x: any) => x.id === 'category').option.options.filter((o: any) => /map|tablet/i.test(o.id + o.text)))
  for (const h of ['www', 'br']) { const d = await get(`https://${h}.pathofexile.com/api/trade2/data/items`); console.log(h, JSON.stringify(d.result.flatMap((g: any) => g.entries.filter((e: any) => /tablet|tabul|tábua/i.test(JSON.stringify(e))).map((e: any) => [g.id, e.type, e.name])))) 
    const st = await get(`https://${h}.pathofexile.com/api/trade2/data/stats`); console.log(h, st.result.flatMap((g: any) => g.entries.filter((e: any) => /uses? remaining|usos? restante|\buses\b|\busos\b/i.test(e.text)).map((e: any) => e.id + ' ' + e.text))) }
  for (const c of ['PrecursorTablets', 'UniqueTablets']) { const j = await get(`https://poe.ninja/poe2/api/economy/stash/current/item/overview?league=${encodeURIComponent(L)}&type=${c}`); console.log(c, j?.lines?.length, JSON.stringify(j?.lines?.slice(0, 3))); console.log(j?.lines?.map((l: any) => `${l.name}|${l.baseType}|${l.variant ?? ''}|${l.primaryValue ?? l.divineValue}|${l.listingCount ?? l.volume ?? ''}`).join('\n')) }
}
if (m === 'raros') { await s('br', 'raras', cat('map.tablet', 'rare'), 2); await s('br', 'raras >=1 div', cat('map.tablet', 'rare', 1), 0); await s('br', 'mágicas', cat('map.tablet', 'magic'), 1); await s('br', 'mágicas >=1 div', cat('map.tablet', 'magic', 1)); await s('br', 'brancas', cat('map.tablet', 'normal'), 1); await s('www', 'raras >=5 div', cat('map.tablet', 'rare', 5), 1) }
if (m === 'unicos') { await s('br', 'únicas', cat('map.tablet', 'unique'), 2); await s('br', 'únicas >=1 div', cat('map.tablet', 'unique', 1), 1); await s('www', 'únicas >=5 div', cat('map.tablet', 'unique', 5), 1) }
