import { join } from 'node:path'
import { PriceService } from '../src/main/prices/service'
const svc = new PriceService({ dataDir: join(process.cwd(), '.cache', 'prices'), fetchFn: (u, i) => fetch(u, i), userAgent: () => 'poe2-trade-overlay-cli/0.1 (uso pessoal)', league: () => 'auto' })
const snap = (await svc.refresh()).snapshot!
for (const i of snap.items.filter((i) => i.category === 'Essences' || /Essence/.test(i.name))) {
  const r = i.icon ? await fetch(i.icon) : null
  const b = r?.ok ? Buffer.from(await r.arrayBuffer()).toString('base64') : ''
  console.log(`@@ICON|${i.name}|${i.category}|${i.exalted}|${i.divine}|${i.icon}|${b}`)
}
console.log(`@@DIV|${snap.divineInExalted}`)
