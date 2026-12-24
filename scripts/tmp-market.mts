const UA = { 'User-Agent': 'poe2-trade-overlay-cli/0.3 (uso pessoal)', 'Content-Type': 'application/json' }
const L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2').replace(/\n/g, ' ')
let n = 0
async function look(label: string, query: any, o: { lang?: string; dump?: number; pages?: number } = {}) {
  if (n++) await sleep(4300)
  const lang = o.lang ?? 'www'
  const r = await fetch(`https://${lang}.pathofexile.com/api/trade2/search/poe2/${L}`, { method: 'POST', headers: UA, body: JSON.stringify({ query: { status: { option: 'securable' }, ...query }, sort: { price: 'asc' } }) })
  const s: any = await r.json()
  console.log(`\n### ${label}: ${r.status} total ${s.total} ids ${s.result?.length} ${s.error?.message ?? ''}`)
  const ids: string[] = s.result ?? []
  for (let p = 0; p < (o.pages ?? 1) && ids.length > p * 10; p++) {
    const f: any = await (await fetch(`https://${lang}.pathofexile.com/api/trade2/fetch/${ids.slice(p * 10, p * 10 + 10).join(',')}?query=${s.id}`, { headers: UA })).json()
    for (const [i, x] of (f.result ?? []).entries()) {
      const it = x.item
      if (!p && i < (o.dump ?? 0)) console.log('DUMP', JSON.stringify({ properties: it.properties, req: it.requirements, imp: it.implicitMods, enc: it.enchantMods, rune: it.runeMods, exp: it.explicitMods, des: it.desecratedMods, fr: it.fracturedMods, gs: it.grantedSkills, sockets: it.sockets, ext: it.extended, keys: Object.keys(it) }))
      const ms = (k: string) => (it[k] ?? []).map((m: any) => k[0].toUpperCase() + ':' + clean(m.description ?? m))
      console.log(`${x.listing.price?.amount} ${x.listing.price?.currency}${it.corrupted ? ' C' : ''} s${it.sockets?.length ?? 0} q${(it.properties ?? []).find((q: any) => q.type === 6)?.values[0][0] ?? 0} ${x.listing.indexed.slice(5, 16)} ${(it.grantedSkills ?? []).map((g: any) => g.values[0][0]).join()} :: ${[...ms('enchantMods'), ...ms('implicitMods'), ...ms('explicitMods'), ...ms('desecratedMods'), ...ms('fracturedMods')].join(' / ').slice(0, 330)}`)
    }
    await sleep(800)
  }
}
const g = { name: 'Radiant Grief', type: 'Lace Hood' }
const no = { misc_filters: { filters: { corrupted: { option: 'false' } } } }
const yes = { misc_filters: { filters: { corrupted: { option: 'true' } } } }
const and = (...f: [string, number][]) => [{ type: 'and', filters: f.map(([id, min]) => ({ id, value: { min } })) }]
const EV = 'explicit.stat_124859000', LIFE = 'explicit.stat_3299347043', FIRE = 'explicit.stat_3372524247', LR = 'explicit.stat_1263695895', SK = 'skill.radiance'
const price = (min: number) => ({ trade_filters: { filters: { price: { min, option: 'divine' } } } })
const jobs: Record<string, () => Promise<void>> = {
  a: async () => {
    for (const l of [18, 19, 20, 21]) await look(`skill>=${l}`, { ...g, filters: no, stats: and([SK, l]) })
    await look('vida 48+', { ...g, filters: no, stats: and([LIFE, 48]) })
    await look('ev98 vida48 fogo33', { ...g, filters: no, stats: and([EV, 98], [LIFE, 48], [FIRE, 33]) })
    await look('perfeito', { ...g, filters: no, stats: and([EV, 100], [LIFE, 50], [FIRE, 35]) })
  },
  b: async () => {
    await look('corrompido', { ...g, filters: yes })
    await look('raio de luz 31+', { ...g, stats: and([LR, 31]) })
    await look('raio de luz 36+', { ...g, stats: and([LR, 36]) })
    await look('2 soquetes', { ...g, filters: { equipment_filters: { filters: { rune_sockets: { min: 2 } } } } })
    await look('skill20 + luz 33', { ...g, stats: and([SK, 20], [LR, 33]) })
    await look('5 div+', { ...g, filters: price(5) }, { pages: 3 })
  },
  c: async () => {
    const cat = (c: string) => ({ type_filters: { filters: { rarity: { option: 'rare' }, category: { option: c } } }, ...price(2) })
    await look('arma pt', { filters: cat('weapon.crossbow') }, { lang: 'br', dump: 2 })
    await look('peito pt', { filters: cat('armour.chest') }, { lang: 'br', dump: 2 })
    await look('escudo pt', { filters: cat('armour.shield') }, { lang: 'br', dump: 1 })
    await look('amuleto', { filters: cat('accessory.amulet') }, { dump: 1 })
    await look('unico corrompido', { ...g, filters: yes, stats: and([SK, 1]) }, { dump: 1 })
    for (const l of ['www', 'br']) {
      const st: any = await (await fetch(`https://${l}.pathofexile.com/api/trade2/data/stats`, { headers: UA })).json()
      for (const id of ['skill', 'enchant', 'pseudo']) console.log(l, id, JSON.stringify(st.result.find((x: any) => x.id === id).entries.slice(0, id === 'pseudo' ? 40 : 14).map((e: any) => [e.id, e.text])))
      console.log(l, JSON.stringify(st.result.flatMap((x: any) => x.entries).filter((e: any) => /radiance$|stat_(1263695895|2614054500|124859000|3372524247|1671376347|4220027924|2923486259|2901986750|3299347043|2250533757|4080418644|3261801346|328541901|1379411836|1050105434|4052037485|2974417149|2768835289|3032590688|1509134228|210067635|518292764|3917489142)$/.test(e.id)).map((e: any) => [e.id, e.text])))
    }
  }
}
await jobs[process.argv[2]]()
