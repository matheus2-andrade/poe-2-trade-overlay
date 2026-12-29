/** Teste ponta a ponta da fase 4 (roda no CI depois do prices:cli):
 * OCR do print de runas → nomes reconhecidos com os dados reais do trade → preços do poe.ninja. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker } from 'tesseract.js'
import { cropName, findChoiceNames } from '../src/shared/choiceRows'
import { buildIndex, findPrice } from '../src/shared/lookup'
import { formatPrice, ratesOf } from '../src/shared/money'
import { ScreenMatcher, type NameCandidate, type OcrLine } from '../src/shared/screenMatch'
import type { Img } from '../src/shared/stashTab'
import type { PriceSnapshot } from '../src/shared/types'
import { TradeClient } from '../src/main/trade/client'

const files = process.argv[2] ? process.argv.slice(2) : ['runas-pt', 'combinacoes-en', 'combinacoes-fluxo-en'].map((f) => `test/fixtures/${f}.png`)
const snap = JSON.parse(readFileSync(join('.cache', 'prices', 'prices.json'), 'utf8')) as PriceSnapshot
const index = buildIndex(snap)
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'vaalet-cli/0.4 (uso pessoal)')
await client.ensureData('pt')

let t = Date.now()
const list: NameCandidate[] = snap.items.map((e) => ({ display: e.name, en: e.name }))
for (const [pt, en] of client.translationMap ?? []) list.push({ display: pt, en }, { display: en, en })
const matcher = new ScreenMatcher(list)
console.log(`candidatos: ${list.length} (${matcher.size} palavras) em ${Date.now() - t} ms`)
const runes = [...(client.translationMap ?? [])].filter(([pt]) => pt.startsWith('runa'))
console.log('runas na tradução:', runes.length, runes.slice(0, 12).map(([pt, en]) => `${pt} → ${en}${findPrice(index, en) ? '' : ' (sem preço)'}`))

const worker = await createWorker('por', 1, { langPath: 'node_modules/@tesseract.js-data/por/4.0.0', cachePath: '.cache/ocr', gzip: true })
for (const file of files) {
  t = Date.now()
  const img: Img = { ...PNG.sync.read(readFileSync(file)), order: 'rgba' }
  const lines: OcrLine[] = []
  for (const bbox of findChoiceNames(img, 1)) {
    const crop = cropName(img, bbox, 1)
    const out = new PNG({ width: crop.width, height: crop.height })
    out.data = Buffer.from(crop.data)
    lines.push({ text: (await worker.recognize(PNG.sync.write(out))).data.text.trim(), bbox })
  }
  console.log(`${file}: ${lines.length} linhas em ${Date.now() - t} ms`)
  for (const l of lines) {
    const m = matcher.matchLine(l)
    const entry = m && findPrice(index, m.candidate.en)
    console.log(JSON.stringify(l.text), '→', m ? `${m.quantity}x ${m.candidate.display} = ${m.candidate.en} [${m.score}] ${entry ? formatPrice(entry.exalted * m.quantity, ratesOf(snap)) : 'sem preço'}` : '—')
  }
}
await worker.terminate()
