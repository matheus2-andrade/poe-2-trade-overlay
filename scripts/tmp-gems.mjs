const g = async (h, k) => (await (await fetch(`https://${h}.pathofexile.com/api/trade2/data/${k}`, { headers: { 'User-Agent': 'poe2-trade-overlay-cli/0.8 (uso pessoal)' } })).json()).result
const [en, pt, es, ps] = await Promise.all([g('www', 'items'), g('br', 'items'), g('www', 'static'), g('br', 'static')])
for (const e of en) {
  const p = pt.find((x) => x.id === e.id)
  const c = (x, u) => x.entries.filter((i) => !!i.flags?.unique === u).length
  console.log('GRP', e.id, 'unicos', c(e, true), c(p, true), 'bases', c(e, false), c(p, false))
}
const find = (r) => r.flatMap((x) => x.entries.map((i, n) => [x.id, n, JSON.stringify(i)])).filter((x) => /Uhtred|Dialla|Ahn's Citadel|Rakiata/.test(x[2]))
for (const [n, r] of [['en', en], ['pt', pt], ['ens', es], ['pts', ps]]) for (const x of find(r).slice(0, 30)) console.log('HIT', n, ...x)
const eg = en.find((x) => x.id === 'gem').entries, pg = pt.find((x) => x.id === 'gem').entries
console.log('GEMS', eg.length, pg.length)
for (let i = 0; i < Math.max(eg.length, pg.length); i += 1) console.log('G', i, JSON.stringify(eg[i]), JSON.stringify(pg[i]))
