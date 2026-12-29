const h = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
for (const host of ['www', 'br']) {
  const api = `https://${host}.pathofexile.com/api/trade2`
  const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent('Conquerors of Wraeclast')}`, { method: 'POST', headers: h, body: JSON.stringify({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [{ id: 'pseudo.pseudo_number_of_unrevealed_mods', value: { min: 1 } }] }] }, sort: { price: 'asc' } }) })).json()
  if (!s.result) { console.log(host, JSON.stringify(s).slice(0, 400)); continue }
  const f: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 2).join(',')}?query=${s.id}`, { headers: h })).json()
  const it = f.result[0].item
  delete it.icon
  console.log(s.total, JSON.stringify(it).slice(0, 5000), Buffer.from(it.extended?.text ?? '', 'base64').toString())
}
