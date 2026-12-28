/** Gera src/shared/stashGlyphs.ts: o desenho médio de cada algarismo do jogo, tirado do
 * print de referência com as quantidades conferidas a olho. Uso: npx tsx scripts/stash-glyphs.mts */
import { readFileSync, writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { COUNT_AREA, countPatch, CURRENCY_TAB, DPU, EXPEDITION_TAB, findStashTab, slotRect, type Img } from '../src/shared/stashTab'
import type { Glyph } from '../src/shared/stashGlyphs'

const W = COUNT_AREA.width * DPU
const H = COUNT_AREA.height * DPU
const PAD = 3
const TOP = 4
const ROWS = 32
/** Coluna e largura da tinta do K no recorte, medidas a olho. */
const K_BOX = { x0: 43, width: 15 }

/** Pedaços de tinta branca com altura de algarismo, da esquerda para a direita. */
function inkBoxes(patch: Float32Array): { x0: number; x1: number; y0: number; y1: number }[] {
  const seen = new Uint8Array(patch.length)
  const out: { x0: number; x1: number; y0: number; y1: number }[] = []
  for (let s = 0; s < patch.length; s++) {
    if (seen[s] || patch[s] < 140) continue
    const b = { x0: W, x1: 0, y0: H, y1: 0 }
    const stack = [s]
    seen[s] = 1
    while (stack.length) {
      const p = stack.pop()!
      const x = p % W
      const y = (p - x) / W
      b.x0 = Math.min(b.x0, x)
      b.x1 = Math.max(b.x1, x)
      b.y0 = Math.min(b.y0, y)
      b.y1 = Math.max(b.y1, y)
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const q = ny * W + nx
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && !seen[q] && patch[q] >= 140) {
          seen[q] = 1
          stack.push(q)
        }
      }
    }
    const h = b.y1 - b.y0 + 1
    if (h >= 15 && h <= 26 && b.x1 - b.x0 + 1 <= 18) out.push(b)
  }
  return out.sort((a, b) => a.x0 - b.x0)
}

export function buildGlyphs(img: Img, counts: (number | null)[], skip = -1, log = false): Glyph[] {
  const fit = findStashTab(img)!
  const seenBy = new Map<string, { patch: Float32Array; x0: number; width: number }[]>()
  CURRENCY_TAB.forEach((slot, i) => {
    if (counts[i] === null || i === skip) return
    const patch = countPatch(img, slotRect(fit, slot))
    const label = String(counts[i])
    const boxes = inkBoxes(patch).slice(0, label.length)
    // Pilhas em que o ícone branco encosta no número ficam de fora.
    if (boxes.length !== label.length || boxes[0].x0 > 7 * DPU || boxes.some((b, k) => k > 0 && b.x0 - boxes[k - 1].x1 > 5)) {
      if (log) console.log(`espaço ${i} (${label}): separação ruim, não usado`)
      return
    }
    boxes.forEach((b, k) => {
      const list = seenBy.get(label[k]) ?? []
      list.push({ patch, x0: b.x0, width: b.x1 - b.x0 + 1 })
      seenBy.set(label[k], list)
    })
  })
  return [...seenBy].sort().map(([digit, list]) => {
    if (log) console.log(`${digit}: ${list.length} amostras`)
    return average(digit, list)
  })
}

/** O K de milhares ("36K"): só há um, no Verisium do print da Expedição, e o ícone encosta nele. */
function buildThousands(img: Img): Glyph {
  const slot = EXPEDITION_TAB.find((s) => s.item === 'Verisium')!
  return average('K', [{ patch: countPatch(img, slotRect(findStashTab(img)!, slot)), x0: K_BOX.x0, width: K_BOX.width }])
}

function average(digit: string, list: { patch: Float32Array; x0: number; width: number }[]): Glyph {
  const widths = list.map((s) => s.width).sort((a, b) => a - b)
  const width = widths[widths.length >> 1]
  const cols = width + 2 * PAD
  const pixels = new Uint8Array(cols * ROWS)
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < cols; x++)
      pixels[y * cols + x] = Math.round(list.reduce((t, s) => t + (s.patch[(y + TOP) * W + s.x0 - PAD + x] ?? 0), 0) / list.length)
  // Vale a tinta e ~1 pixel do jogo em volta dela (o contorno preto).
  const mask = new Uint8Array(cols * ROWS)
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < cols; x++)
      for (let dy = -2; dy <= 2 && !mask[y * cols + x]; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx >= 0 && nx < cols && ny >= 0 && ny < ROWS && pixels[ny * cols + nx] >= 140) mask[y * cols + x] = 1
        }
  return { digit, cols, rows: ROWS, pad: PAD, top: TOP, width, pixels, mask }
}

export function loadPng(file: string): Img {
  const png = PNG.sync.read(readFileSync(file))
  return { data: new Uint8Array(png.data), width: png.width, height: png.height, order: 'rgba' }
}

if (process.argv[1]?.endsWith('stash-glyphs.mts')) {
  const img = loadPng('test/fixtures/aba-moedas-pt.png')
  const counts = JSON.parse(readFileSync('test/fixtures/aba-moedas-pt.json', 'utf8')) as (number | null)[]
  const rows = [...buildGlyphs(img, counts, -1, true), buildThousands(loadPng('test/fixtures/aba-expedicao-pt.png'))].map(
    (g) =>
      `  glyph('${g.digit}', ${g.width}, '${Buffer.from(g.pixels).toString('base64')}', '${Buffer.from(g.mask).toString('base64')}')`
  )
  writeFileSync(
    'src/shared/stashGlyphs.ts',
    `/* Gerado por scripts/stash-glyphs.mts a partir do print de referência. Não edite à mão. */

/** Desenho de um algarismo da quantidade, no tamanho padrão de countPatch. */
export interface Glyph {
  digit: string
  cols: number
  rows: number
  /** Colunas de contorno antes da tinta. */
  pad: number
  /** Linha do recorte onde o desenho começa. */
  top: number
  /** Largura da tinta. */
  width: number
  pixels: Uint8Array
  mask: Uint8Array
}

const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const glyph = (digit: string, width: number, pixels: string, mask: string): Glyph => ({
  digit,
  cols: width + ${2 * PAD},
  rows: ${ROWS},
  pad: ${PAD},
  top: ${TOP},
  width,
  pixels: bytes(pixels),
  mask: bytes(mask)
})

export const GLYPHS: Glyph[] = [
${rows.join(',\n')}
]
`
  )
}
