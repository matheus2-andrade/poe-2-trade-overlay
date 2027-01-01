/** Monta o filtro de itens com os preços de agora e mostra as faixas. Uso: npx tsx scripts/loot-filter.mts [soft|semi|very|uber] [saida.filter] */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PriceService } from '../src/main/prices/service'
import { buildFilter, planFilter, readBase } from '../src/shared/lootFilter'

const [level = 'soft', out] = process.argv.slice(2)
const svc = new PriceService({
  dataDir: join(process.cwd(), '.cache', 'prices'),
  fetchFn: (url, init) => fetch(url, init),
  userAgent: () => 'vaalet-cli/0.1 (uso pessoal)',
  league: () => process.env.LEAGUE ?? 'auto'
})
const snap = (await svc.refresh()).snapshot
if (!snap) throw new Error('Sem preços.')
const text = readFileSync(join(process.cwd(), 'resources/filters', `${level}.filter`), 'utf8')
const base = readBase(text)
const plan = planFilter(snap, base)
console.log(`${snap.league.name}, 1 div = ${snap.divineInExalted} ex`)
for (const t of plan.tiers) {
  console.log(`\n${t.label}: ${t.items.join(', ')}`)
  console.log(`  em pilha: ${t.stacks.map((s) => `${s.count}x ${s.name}`).join(', ')}`)
}
console.log(`\nDestaque tirado: ${plan.cheap.join(', ')}`)
const sold = snap.items.filter((i) => !i.category.startsWith('Unique') && i.category !== 'PrecursorTablets')
console.log(`\nFora do filtro do NeverSink: ${sold.filter((i) => !base.known.has(i.name)).map((i) => i.name).join(', ')}`)
console.log(`\nPouca troca: ${sold.filter((i) => (i.volume ?? 0) < 20).map((i) => `${i.name}=${i.volume}@${i.exalted}`).join(', ')}`)
if (out) writeFileSync(out, buildFilter(snap, text, { sound: 'caos' }))
