const H = { 'User-Agent': 'vaalet-cli/0.3 (uso pessoal)', 'Content-Type': 'application/json' }
const B = 'https://www.pathofexile.com/api/trade2'
const L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000))
const f = await (await fetch(B + '/data/filters', { headers: H })).json()
for (const g of f.result) for (const x of g.filters) if (/ident/i.test(x.id)) console.log('filtro', g.id, JSON.stringify(x))
const q = (type, rarity, misc, ilvl, category) => ({ query: { status: { option: 'securable' }, ...(type ? { type } : {}), filters: { type_filters: { filters: { rarity: { option: rarity }, ...(category ? { category: { option: category } } : {}), ...(ilvl ? { ilvl: { min: ilvl } } : {}) } }, misc_filters: { filters: misc } } }, sort: { price: 'asc' } })
const un = (t) => ({ identified: { option: 'false' }, ...(t ? { unidentified_tier: { min: t } } : {}) })
const cases = [
  ['besta magica T5', q('Desolate Crossbow', 'magic', un(5))],
  ['besta rara T5', q('Desolate Crossbow', 'rare', un(5))],
  ['besta magica sem id, qualquer', q('Desolate Crossbow', 'magic', un())],
  ['besta branca ilvl80', q('Desolate Crossbow', 'normal', {}, 80)],
  ['todas bestas magicas T5', q(null, 'magic', un(5), 0, 'weapon.crossbow')],
  ['aneis raros T5', q(null, 'rare', un(5), 0, 'accessory.ring')],
  ['aneis magicos T5', q(null, 'magic', un(5), 0, 'accessory.ring')],
  ['amuletos raros T5', q(null, 'rare', un(5), 0, 'accessory.amulet')],
  ['amuletos magicos T5', q(null, 'magic', un(5), 0, 'accessory.amulet')],
  ['peitorais raros T5', q(null, 'rare', un(5), 0, 'armour.chest')],
]
for (const [n, body] of cases) {
  const r = await fetch(`${B}/search/poe2/${L}`, { method: 'POST', headers: H, body: JSON.stringify(body) })
  const s = await r.json()
  if (!r.ok) { console.log(n, r.status, JSON.stringify(s), r.headers.get('retry-after')); await sleep(15); continue }
  console.log(`\n${n}: ${s.total} anúncios`)
  // baratos e um trecho do meio
  const ids = s.result
  for (const part of [ids.slice(0, 10), ids.slice(45, 55)]) {
    if (!part.length) continue
    await sleep(2)
    const d = await (await fetch(`${B}/fetch/${part.join(',')}?query=${s.id}`, { headers: H })).json()
    console.log('  ', (d.result ?? []).filter(Boolean).map((x) => `${x.item.baseType} i${x.item.ilvl} t${x.item.unidentifiedTier ?? '-'} ${x.listing.price?.amount} ${x.listing.price?.currency}`).join(' | '))
  }
  await sleep(12)
}
