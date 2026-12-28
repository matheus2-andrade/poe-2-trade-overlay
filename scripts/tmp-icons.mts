import { createRequire } from 'node:module'
import { brotliCompressSync } from 'node:zlib'
import { PriceService } from '../src/main/prices/service'
const sharp = createRequire('/tmp/t/')('sharp')
const svc = new PriceService({ dataDir: '/tmp/prices', fetchFn: (u, i) => fetch(u, i), userAgent: () => 'vaalet-cli/0.1 (uso pessoal)', league: () => 'auto' })
const snap = (await svc.refresh()).snapshot!
const urls = [...new Set(snap.items.flatMap((i) => (i.icon ? [i.icon] : [])))]
const icons: Record<string, [number, string]> = {}
const q = [...urls]
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let u = q.shift(); u; u = q.shift()) {
    try {
      const b = Buffer.from(await (await fetch(u, { headers: { 'User-Agent': 'vaalet-cli/0.1 (uso pessoal)' } })).arrayBuffer())
      const m = await sharp(b).metadata()
      const raw = await sharp(b).ensureAlpha().resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer()
      icons[u] = [m.width / m.height, raw.toString('base64')]
    } catch (e) { console.log('falhou', u, String(e)) }
  }
}))
const out = brotliCompressSync(Buffer.from(JSON.stringify({ snap, icons }))).toString('base64')
console.log('ICONS', urls.length, out.length)
for (let i = 0; i < out.length; i += 8000) console.log('B64:' + out.slice(i, i + 8000))
console.log('FIM')
