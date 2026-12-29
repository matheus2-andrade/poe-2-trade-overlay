import { join } from 'node:path'
import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { buildFeatureQuery, rareSteps } from '../src/shared/tradeQuery'
import { optionTemplates, readOption, wellSteps, withOption } from '../src/shared/well'
const UA = 'vaalet-cli/0.4 (uso pessoal)'
const trade = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
await Promise.all([trade.ensureData('pt'), trade.ensureData('en')])
const head = `Classe do Item: Espadas de Uma Mão\nRaridade: Raro\nPresa do Golem\nSabre\n--------\nDano Físico: 55-95 (augmented)\nChance de Golpe Crítico: 5.00%\nAtaques por Segundo: 1.99 (augmented)\n--------\nNível do Item: 80\n--------\n`
const own4 = `Adiciona de 13 a 25 de dano físico\n+21% ao bônus de dano crítico\nVelocidade de ataque aumentada em 28%\n+3 ao nível de todas as habilidades corpo a corpo`
const post = 'Habilidades usadas com postura preparada têm a área de efeito aumentada em 8%'
const pt = trade.statMatchers('pt')
const hidden = parseItemText(`${head}${own4}\nSufixo Profanado`)!
const shown = parseItemText(`${head}${own4}\n${post}`)!
const o = withOption(hidden, readOption([post], optionTemplates(pt), hidden, pt)!, pt, trade.statMatchers('en'))
const d = trade.describe(shown)
console.log('poço', JSON.stringify(o.features), o.gained)
console.log('ctrl+d', JSON.stringify(d.features), d.category)
const api = 'https://br.pathofexile.com/api/trade2'
const h = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')
const league = encodeURIComponent('Conquerors of Wraeclast')
const run = async (name: string, q: any) => {
  let s: any
  for (let k = 0; k < 3; k++) {
    const res = await fetch(`${api}/search/poe2/${league}`, { method: 'POST', headers: h, body: JSON.stringify(q) })
    s = await res.json()
    if (res.status !== 429) break
    await new Promise((r) => setTimeout(r, (Number(res.headers.get('retry-after')) + 1) * 1000))
  }
  console.log(`\n### ${name}: ${s.total ?? JSON.stringify(s.error)}`)
  if (s.result?.length) {
    const f: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: h })).json()
    for (const x of f.result ?? []) if (x) console.log(`${x.listing.price?.amount} ${x.listing.price?.currency} | ${x.listing.indexed?.slice(0, 10)} | ${x.item.baseType} dps ${x.item.extended?.dps} | ${(x.item.explicitMods ?? []).map((m: any) => clean(m.description ?? m)).join(' ; ')}`)
  }
  await new Promise((r) => setTimeout(r, 4100))
}
const base = { category: d.category, baseType: d.baseType }
for (const [i, st] of rareSteps(d.features).entries()) await run(`ctrl+d ${i} ${st.basis} missing ${st.missing ?? 0}`, buildFeatureQuery(shown, st.features, { ...base, ...st }))
for (const [i, st] of wellSteps(o).entries()) if (i) await run(`poço ${i} ${st.slack.value}`, buildFeatureQuery(hidden, st.features, { ...base, ...st }))
const f = d.features
const no = (re: RegExp) => f.filter((x) => !re.test(x.label))
await run('igual ou melhor sem postura', buildFeatureQuery(shown, no(/postura/), { ...base, slack: { value: 0.08 } }))
await run('só DPS e +3', buildFeatureQuery(shown, no(/postura|crítico/), { ...base, slack: { value: 0.08 } }))
await run('só DPS e +3, Sabre', buildFeatureQuery(shown, no(/postura|crítico/), { baseType: 'Sabre', slack: { value: 0.08 } }))
await run('só DPS', buildFeatureQuery(shown, f.filter((x) => /DPS/.test(x.label)), { ...base, slack: { value: 0 } }))
