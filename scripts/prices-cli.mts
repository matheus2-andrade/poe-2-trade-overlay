/**
 * Fase 0: baixa os preços do poe.ninja (com o mesmo módulo do app) e imprime
 * o valor de alguns itens. Uso: npm run prices:cli -- "Divine Orb" "Mirror of Kalandra"
 */
import { join } from 'node:path'
import { buildIndex, findPrice } from '../src/shared/lookup'
import { formatPrice, ratesOf } from '../src/shared/money'
import { PriceService } from '../src/main/prices/service'

const names = process.argv.slice(2)
const svc = new PriceService({
  dataDir: join(process.cwd(), '.cache', 'prices'),
  fetchFn: (url, init) => fetch(url, init),
  userAgent: () => 'poe2-trade-overlay-cli/0.1 (uso pessoal)',
  league: () => process.env.LEAGUE ?? 'auto'
})

await svc.loadFromDisk()
svc.on('state', (s) => {
  if (s.status.state === 'updating') process.stdout.write(`\r${s.status.done}/${s.status.total}`)
})
const st = await svc.refresh()
console.log()
if (st.status.state === 'error') console.error('Erro:', st.status.message)
const snap = st.snapshot
if (!snap) process.exit(1)
console.log(`Liga: ${snap.league.name} · 1 div = ${snap.divineInExalted} ex · ${snap.items.length} itens · offline=${st.offline}`)
if (snap.failedCategories.length) console.log('Falharam:', snap.failedCategories.join(', '))
const byCat = new Map<string, number>()
for (const i of snap.items) byCat.set(i.category, (byCat.get(i.category) ?? 0) + 1)
console.log('Por categoria:', [...byCat].map(([c, n]) => `${c}=${n}`).join(' '))
const withIcon = snap.items.filter((i) => i.icon)
console.log(`Com ícone: ${withIcon.length}/${snap.items.length} · exemplo: ${withIcon[0]?.icon ?? '-'}`)
const idx = buildIndex(snap)
for (const n of names.length ? names : ['Divine Orb', 'Exalted Orb', 'Chaos Orb', 'Mirror of Kalandra']) {
  const p = findPrice(idx, n)
  console.log(p ? `${n}: ${formatPrice(p.exalted, ratesOf(snap))}  (${p.exalted} ex / ${p.divine} div, ${p.category})` : `${n}: não encontrado`)
}
