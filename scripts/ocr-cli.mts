/** Teste ponta a ponta da fase 4 (roda no CI depois do prices:cli):
 * OCR do print de runas → nomes reconhecidos com os dados reais do trade → preços do poe.ninja. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker } from 'tesseract.js'
import { buildIndex, findPrice } from '../src/shared/lookup'
import { formatPrice, ratesOf } from '../src/shared/money'
import { binarize, ScreenMatcher, type NameCandidate, type OcrLine } from '../src/shared/screenMatch'
import type { PriceSnapshot } from '../src/shared/types'
import { TradeClient } from '../src/main/trade/client'

const file = process.argv[2] ?? 'test/fixtures/runas-pt.png'
const snap = JSON.parse(readFileSync(join('.cache', 'prices', 'prices.json'), 'utf8')) as PriceSnapshot
const index = buildIndex(snap)
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'poe2-trade-overlay-cli/0.4 (uso pessoal)')
await client.ensureData('pt')

let t = Date.now()
const list: NameCandidate[] = snap.items.map((e) => ({ display: e.name, en: e.name }))
for (const [pt, en] of client.translationMap ?? []) list.push({ display: pt, en })
const matcher = new ScreenMatcher(list)
console.log(`candidatos: ${list.length} (${matcher.size} palavras) em ${Date.now() - t} ms`)
const runes = [...(client.translationMap ?? [])].filter(([pt]) => pt.startsWith('runa'))
console.log('runas na tradução:', runes.length, runes.slice(0, 12).map(([pt, en]) => `${pt} → ${en}${findPrice(index, en) ? '' : ' (sem preço)'}`))

const png = PNG.sync.read(readFileSync(file))
const out = new PNG({ width: png.width, height: png.height })
out.data = Buffer.from(binarize(new Uint8Array(png.data), 'rgba', png.width, png.height))
const worker = await createWorker('por', 1, { langPath: 'node_modules/@tesseract.js-data/por/4.0.0', cachePath: '.cache/ocr', gzip: true })
t = Date.now()
const { data } = await worker.recognize(PNG.sync.write(out), {}, { blocks: true })
const lines: OcrLine[] = []
for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) if (l.confidence >= 40) lines.push({ text: l.text.trim(), bbox: l.bbox })
console.log(`OCR: ${lines.length} linhas em ${Date.now() - t} ms`)
t = Date.now()
const found = matcher.matchLines(lines)
console.log(`casamento: ${Date.now() - t} ms`)
for (const l of lines) {
  const m = found.find((f) => f.line === l)
  const entry = m && findPrice(index, m.candidate.en)
  console.log(JSON.stringify(l.text), '→', m ? `${m.quantity}x ${m.candidate.display} = ${m.candidate.en} [${m.score}] ${entry ? formatPrice(entry.exalted * m.quantity, ratesOf(snap)) : 'sem preço'}` : '—')
}
await worker.terminate()
