const UA = 'vaalet-cli/0.4 (uso pessoal)', L = 'Conquerors of Wraeclast', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const m = process.argv[2], api = `https://${m.endsWith('br') ? 'br' : 'www'}.pathofexile.com/api/trade2`
const ids = ['1276056105', '231864447', '3963944561', '2734787892', '4104094246', '3762913035', '3350944114', '1210760818', '1769611692']
if (m.startsWith('lista')) {
  const d: any = await (await fetch(`${api}/data/stats`, { headers: H })).json()
  for (const g of d.result) for (const e of g.entries) if (ids.some((i) => e.id.endsWith(i)) || (g.id === 'explicit' && /Ouro encontrad|Gold found|(baú|chest|levas|waves|estabiliz|stabilis)/i.test(e.text))) console.log(e.id, JSON.stringify(e.text), e.option ? 'opções' : '')
} else {
  for (const [id, a, b] of [['1276056105', 25, 34], ['231864447', 2, 3], ['3963944561', 1, 2], ['2734787892', 2, 5], ['3762913035', 2, 5], ['3350944114', -30, 20]] as [string, number, number][]) for (const min of [a, b]) {
    await new Promise((r) => setTimeout(r, 5500))
    const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [{ id: 'explicit.stat_' + id, value: { min } }] }], filters: { type_filters: { filters: { category: { option: 'map.tablet' } } } } }, sort: { price: 'asc' } }) })).json()
    console.log(id, 'min', min, s.total, s.error?.message ?? '')
  }
}
