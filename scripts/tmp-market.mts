const UA = { 'User-Agent': 'poe2-trade-overlay-cli/0.3 (uso pessoal)', 'Content-Type': 'application/json' }
const L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function look(label: string, query: any, lang = 'www', groups = 4, dump = false) {
  const r = await fetch(`https://${lang}.pathofexile.com/api/trade2/search/poe2/${L}`, { method: 'POST', headers: UA, body: JSON.stringify({ query, sort: { price: 'asc' } }) })
  const s: any = await r.json()
  console.log(`\n### ${label}: ${r.status} total ${s.total} ids ${s.result?.length} ${s.error?.message ?? ''} | ${r.headers.get('x-rate-limit-ip')} | ${r.headers.get('x-rate-limit-ip-state')}`)
  const ids: string[] = s.result ?? []
  const step = Math.max(10, Math.floor(ids.length / groups / 10) * 10)
  for (let i = 0; i < ids.length && i / step < groups; i += step) {
    const f0 = await fetch(`https://${lang}.pathofexile.com/api/trade2/fetch/${ids.slice(i, i + 10).join(',')}?query=${s.id}`, { headers: UA })
    if (!i) console.log('fetch limits', f0.headers.get('x-rate-limit-ip'), f0.headers.get('x-rate-limit-ip-state'))
    const f: any = await f0.json()
    if (dump && !i) console.log('DUMP', JSON.stringify(f.result?.[0]))
    for (const x of f.result ?? []) console.log(`@${i} ${x.listing.price?.amount} ${x.listing.price?.currency} ${x.item.corrupted ? 'C' : ''} s${x.item.sockets?.length ?? 0} ${x.listing.indexed} ${x.listing.account?.name?.length} :: ${[...(x.item.implicitMods ?? []).map((m: any) => 'IMP ' + (m.description ?? m)), ...(x.item.explicitMods ?? []).map((m: any) => m.description ?? m), ...(x.item.desecratedMods ?? []).map((m: any) => 'DES ' + (m.description ?? m))].join(' / ')}`)
    await sleep(1500)
  }
  await sleep(6000)
}
const st = { option: 'securable' }
await look('Radiant Grief', { status: st, name: 'Radiant Grief' }, 'www', 10, true)
await look('Radiant Grief >=1 div', { status: st, name: 'Radiant Grief', filters: { trade_filters: { filters: { price: { min: 1, option: 'divine' } } } } }, 'www', 6)
await look('Radiant Grief pt', { status: st, name: 'Radiant Grief' }, 'br', 1, true)
await look('raro es helm', { status: st, filters: { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: 'armour.helmet' } } }, trade_filters: { filters: { price: { min: 1, option: 'divine' } } } } }, 'www', 2)
const flt: any = await (await fetch('https://www.pathofexile.com/api/trade2/data/filters', { headers: UA })).json()
console.log('FILTERS', JSON.stringify(flt).slice(0, 14000))
const stats: any = await (await fetch('https://www.pathofexile.com/api/trade2/data/stats', { headers: UA })).json()
console.log('STATS', JSON.stringify(stats.result.map((g: any) => [g.id, g.entries.length])), JSON.stringify(stats.result.find((g: any) => g.id === 'pseudo').entries.map((e: any) => [e.id, e.text])))
console.log('NOHASH', JSON.stringify(stats.result.find((g: any) => g.id === 'explicit').entries.filter((e: any) => !e.text.includes('#') || e.option).slice(0, 80).map((e: any) => [e.id, e.text, !!e.option])))
