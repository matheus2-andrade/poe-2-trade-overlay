import { appendFileSync } from 'node:fs'
import { PriceService } from '../../src/main/prices/service'
import { buildIndex, findPrice } from '../../src/shared/lookup'
const svc = new PriceService({ dataDir: '.cache/prices', fetchFn: (u, i) => fetch(u, i), userAgent: () => 'vaalet-cli/0.1 (uso pessoal)', league: () => 'auto' })
const st = await svc.refresh()
const snap = st.snapshot!
const idx = buildIndex(snap)
const NAMES: Record<string, string> = { chaos: 'Chaos Orb', alch: 'Orb of Alchemy', regal: 'Regal Orb', vaal: 'Vaal Orb', annul: 'Orb of Annulment', mirror: 'Mirror of Kalandra' }
const rates: Record<string, number> = { exalted: 1, divine: snap.divineInExalted }
for (const [k, n] of Object.entries(NAMES)) { const p = findPrice(idx, n); if (p) rates[k] = p.exalted }
console.log('LIGA', snap.league.name, 'RATES', JSON.stringify(rates))
appendFileSync(process.env.GITHUB_OUTPUT!, `rates=${JSON.stringify(rates)}\nleague=${snap.league.name}\n`)
