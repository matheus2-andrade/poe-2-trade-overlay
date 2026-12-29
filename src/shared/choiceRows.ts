/* Tela "Combinações de Formas Rúnicas" (Expedição): cada opção é uma tira clara do
 * pergaminho, com os símbolos à esquerda e o nome encostado na direita. O OCR da tela
 * inteira se perde com os símbolos e com as bordas das tiras, então aqui cada nome é
 * achado e recortado sozinho, e o OCR lê um por vez. */
import type { Box } from './screenMatch'
import type { Img } from './stashTab'

/** Largura da tira na tela de 1080 linhas. */
const STRIP_WIDTH = 492
/** Altura de uma linha da tira; a que tem símbolos em cima e nome embaixo tem quase o dobro. */
const LINE_HEIGHT = 40
/** Claro como o papel da tira; o pergaminho de trás é mais escuro. */
const BRIGHT = 150
/** O papel perto do nome chega a escurecer um pouco; entre duas tiras quase nada passa disto. */
const PAPER = 135
/** Espaço vazio que separa os símbolos do nome (entre palavras são uns 7 pixels). */
const GAP = 16

function grayOf(img: Img): Float32Array {
  const [r, b] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const out = new Float32Array(img.width * img.height)
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * img.data[i * 4 + r] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + b]
  return out
}

/** Tiras claras da largura certa, todas na mesma coluna. */
function findStrips(gray: Float32Array, width: number, height: number, scale: number): Box[] {
  const maxGap = 12 * scale
  const wanted = STRIP_WIDTH * scale
  const lefts = new Map<number, number>()
  const rights = new Map<number, number>()
  const vote = (m: Map<number, number>, x: number): Map<number, number> => m.set(x, (m.get(x) ?? 0) + 1)
  for (let y = 0; y < height; y++) {
    let start = -1
    let last = -1
    for (let x = 0; x <= width; x++) {
      const bright = x < width && gray[y * width + x] > BRIGHT
      if (start >= 0 && (x === width || (bright && x - last > maxGap))) {
        if (Math.abs(last - start - wanted) < 10 * scale) {
          vote(lefts, start)
          vote(rights, last)
        }
        start = -1
      }
      if (bright) {
        if (start < 0) start = x
        last = x
      }
    }
  }
  // A borda do papel é rasgada: soma as colunas vizinhas.
  const near = (m: Map<number, number>, x: number): number => [-2, -1, 0, 1, 2].reduce((n, d) => n + (m.get(x + d) ?? 0), 0)
  const winner = (m: Map<number, number>): number => [...m.keys()].reduce((a, x) => (near(m, x) > near(m, a) ? x : a))
  if (!lefts.size) return []
  const x0 = winner(lefts)
  const x1 = winner(rights)
  if (near(lefts, x0) < 10 * scale) return []

  const strips: Box[] = []
  let top = -1
  let bottom = -1
  for (let y = 0; y <= height; y++) {
    let n = 0
    if (y < height) for (let x = x0; x < x1; x++) if (gray[y * width + x] > PAPER) n++
    if (n > (x1 - x0) * 0.4) {
      if (top < 0) top = y
      bottom = y + 1
    } else if (top >= 0 && (y === height || y - bottom >= 3 * scale)) {
      if (bottom - top > LINE_HEIGHT * 0.6 * scale) strips.push({ x0, y0: top, x1, y1: bottom })
      top = -1
    }
  }
  return strips
}

/** Onde está o nome de cada opção, de cima para baixo. Vazio quando a tela não é essa. */
export function findChoiceNames(img: Img, scale: number): Box[] {
  const { width, height } = img
  const gray = grayOf(img)
  const names: Box[] = []
  for (const s of findStrips(gray, width, height, scale)) {
    const lines = Math.max(1, Math.round((s.y1 - s.y0) / (LINE_HEIGHT * scale)))
    for (let i = 0; i < lines; i++) {
      // Sem as beiradas da tira, que são escuras.
      const pad = 5 * scale
      const y0 = Math.round(s.y0 + ((s.y1 - s.y0) * i) / lines + pad)
      const y1 = Math.round(s.y0 + ((s.y1 - s.y0) * (i + 1)) / lines - pad)
      const right = Math.round(s.x1 - 5 * scale)
      const ink = (x: number): boolean => {
        for (let y = y0; y < y1; y++) if (gray[y * width + x] < 95) return true
        return false
      }
      let end = -1
      let start = -1
      for (let x = right; x >= s.x0; x--) {
        if (ink(x)) {
          if (end < 0) end = x
          start = x
        } else if (start >= 0 && start - x > GAP * scale) break
      }
      // O nome encosta na direita; uma linha só de símbolos termina bem antes.
      if (end < 0 || right - end > 25 * scale || end - start < 30 * scale) continue
      names.push({ x0: start, y0, x1: end + 1, y1 })
    }
  }
  return names
}

/** O nome recortado em cinza e ampliado, com uma margem clara em volta, como o OCR lê melhor. */
export function cropName(img: Img, box: Box, scale: number): Img {
  const zoom = 3 / scale
  const margin = Math.round(4 * scale)
  const w = Math.round((box.x1 - box.x0 + margin * 2) * zoom)
  const h = Math.round((box.y1 - box.y0) * zoom)
  const [r, b] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const at = (x: number, y: number): number => {
    const i = (Math.min(box.y1 - 1, Math.max(box.y0, y)) * img.width + Math.min(img.width - 1, Math.max(0, x))) * 4
    return 0.299 * img.data[i + r] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + b]
  }
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const sy = box.y0 + (y + 0.5) / zoom - 0.5
    const iy = Math.floor(sy)
    for (let x = 0; x < w; x++) {
      const sx = box.x0 - margin + (x + 0.5) / zoom - 0.5
      const ix = Math.floor(sx)
      const [fx, fy] = [sx - ix, sy - iy]
      const g =
        (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy
      const o = (y * w + x) * 4
      data[o] = data[o + 1] = data[o + 2] = Math.round(g)
      data[o + 3] = 255
    }
  }
  return { data, width: w, height: h, order: img.order }
}
