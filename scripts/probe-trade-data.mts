// Diagnóstico: formato dos stats e uma busca real no trade (sem login).
const UA = 'poe2-trade-overlay-probe/0.1 (uso pessoal)'
const get = async (u: string): Promise<any> => {
  const r = await fetch(u, { headers: { 'User-Agent': UA } })
  console.log('GET', u.slice(0, 90), r.status, r.headers.get('x-rate-limit-policy'), r.headers.get('x-rate-limit-ip'), r.headers.get('x-rate-limit-ip-state'))
  return r.json()
}
for (const host of ['www', 'br']) {
  const st = await get(`https://${host}.pathofexile.com/api/trade2/data/stats`)
  console.log(host, 'stat groups', st.result.map((g: any) => `${g.id}:${g.entries.length}`).join(' '))
  const ex = st.result.find((g: any) => g.id === 'explicit')
  console.log('  sample', JSON.stringify(ex.entries.slice(0, 6)))
  console.log('  life', JSON.stringify(ex.entries.filter((e: any) => /maximum Life|Vida máxima/i.test(e.text)).slice(0, 4)))
}
const lg = await get('https://www.pathofexile.com/api/trade2/data/leagues')
console.log('leagues', JSON.stringify(lg).slice(0, 400))
const league = encodeURIComponent('Conquerors of Wraeclast')
for (const host of ['www', 'br']) {
  const body = host === 'br'
    ? { query: { status: { option: 'online' }, name: 'Catafrato de Podridão Titânica', type: 'Couraça Maraketh' }, sort: { price: 'asc' } }
    : { query: { status: { option: 'online' }, type: 'Sapphire Ring', stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043', value: { min: 50 } }] }] }, sort: { price: 'asc' } }
  const r = await fetch(`https://${host}.pathofexile.com/api/trade2/search/poe2/${league}`, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  console.log('SEARCH', host, r.status, r.headers.get('x-rate-limit-policy'), r.headers.get('x-rate-limit-ip'), r.headers.get('x-rate-limit-ip-state'), r.headers.get('retry-after'))
  const j: any = await r.json()
  console.log('  ', JSON.stringify({ id: j.id, total: j.total, n: j.result?.length, error: j.error }))
  if (j.result?.length) {
    const f = await get(`https://${host}.pathofexile.com/api/trade2/fetch/${j.result.slice(0, 3).join(',')}?query=${j.id}`)
    for (const x of f.result) console.log('   price', JSON.stringify(x.listing.price), x.item.name, x.item.typeLine, (x.item.explicitMods ?? []).slice(0, 2))
  }
  await new Promise((r) => setTimeout(r, 3000))
}
