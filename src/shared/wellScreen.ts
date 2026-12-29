/* A janela do Poço das Almas no print: o botão Confirmar serve de âncora, e as três opções ficam sempre à mesma distância dele. */
import { foldText, levenshtein, type Box, type OcrLine } from './screenMatch'
import type { Img, Rect } from './stashTab'

/** Medidas na tela de 1080, do centro do botão Confirmar para cima. */
const ROW = { width: 512, height: 76, centers: [230, 149, 68] }
/** O OCR lê letra pequena bem melhor ampliada. */
const ZOOM = 3

/** Onde estão as opções, de cima para baixo. null: a janela do Poço não está neste print. `scale`: altura da tela ÷ 1080. */
export function findWellOptions(lines: OcrLine[], scale: number): Rect[] | null {
  for (const line of lines) {
    const words = line.words?.length ? line.words : [{ text: line.text, bbox: line.bbox }]
    const button = words.find((w) => /^confirm/.test(foldText(w.text)) || levenshtein(foldText(w.text), 'confirmar') <= 1)
    if (!button) continue
    const cx = (button.bbox.x0 + button.bbox.x1) / 2
    const cy = (button.bbox.y0 + button.bbox.y1) / 2
    const rows = ROW.centers.map((d) => ({
      x: Math.round(cx - (ROW.width / 2) * scale),
      y: Math.round(cy - (d + ROW.height / 2) * scale),
      width: Math.round(ROW.width * scale),
      height: Math.round(ROW.height * scale)
    }))
    if (rows[0].y >= 0) return rows
  }
  return null
}

/** Uma opção em preto sobre branco e ampliada: o texto dela é verde apagado, que a leitura das outras telas descarta. */
export function optionPixels(img: Img, area: Rect): { data: Uint8Array; width: number; height: number } {
  const [r, b] = img.order === 'bgra' ? [2, 0] : [0, 2]
  const gray = (x: number, y: number): number => {
    const i = (Math.min(img.height - 1, Math.max(0, y)) * img.width + Math.min(img.width - 1, Math.max(0, x))) * 4
    return 0.299 * img.data[i + r] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + b]
  }
  const width = area.width * ZOOM
  const height = area.height * ZOOM
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = area.x + x / ZOOM
      const sy = area.y + y / ZOOM
      const [x0, y0] = [Math.floor(sx), Math.floor(sy)]
      const [fx, fy] = [sx - x0, sy - y0]
      const g =
        (gray(x0, y0) * (1 - fx) + gray(x0 + 1, y0) * fx) * (1 - fy) + (gray(x0, y0 + 1) * (1 - fx) + gray(x0 + 1, y0 + 1) * fx) * fy
      const v = 255 - Math.round(Math.min(1, Math.max(0, (g - 45) / 95)) * 255)
      const o = (y * width + x) * 4
      data[o] = data[o + 1] = data[o + 2] = v
      data[o + 3] = 255
    }
  }
  return { data, width, height }
}

/** Retângulo do texto lido numa opção, de volta às coordenadas do print. */
export const fromOption = (area: Rect, b: Box): Box => ({
  x0: area.x + b.x0 / ZOOM,
  y0: area.y + b.y0 / ZOOM,
  x1: area.x + b.x1 / ZOOM,
  y1: area.y + b.y1 / ZOOM
})
