/* Descobre qual item está num espaço da aba comparando o desenho com os ícones do poe.ninja. */
import { sample, type Img, type Rect } from './stashTab'

/** Lado do ícone guardado, em pixels. */
export const ICON = 32
/** Cor de fundo do espaço ocupado. */
const NAVY = [3, 3, 29]
/** Canto onde fica a quantidade, que não existe no ícone (em pixels do ícone). */
const COUNT_W = 16
const COUNT_H = 11
const STEP = 2

export interface IconTemplate<T> {
  ref: T
  /** RGBA, ICON × ICON. */
  rgba: Uint8Array
}

export interface IconHit<T> {
  ref: T
  score: number
}

interface Variant {
  dx: number
  dy: number
  k: number
}
const EXACT: Variant = { dx: 0, dy: 0, k: 1 }
const NEAR: Variant[] = [0.92, 0.96, 1, 1.04].flatMap((k) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy, k }))))

/** O ícone como apareceria no espaço (sobre o azul), só nos pontos que valem na comparação. */
function vector(rgba: Uint8Array, v: Variant, step: number): Float32Array {
  const out: number[] = []
  const icon: Img = { data: rgba, width: ICON, height: ICON, order: 'rgba' }
  const c = (ICON - 1) / 2
  for (let y = 0; y < ICON; y += step) {
    for (let x = 0; x < ICON; x += step) {
      if (x < COUNT_W && y < COUNT_H) continue
      const sx = (x - c - v.dx) / v.k + c
      const sy = (y - c - v.dy) / v.k + c
      const inside = sx >= 0 && sy >= 0 && sx <= ICON - 1 && sy <= ICON - 1
      const a = inside ? icon.data[(Math.round(sy) * ICON + Math.round(sx)) * 4 + 3] / 255 : 0
      const rgb = inside && a > 0 ? sample(icon, sx, sy) : NAVY
      for (let i = 0; i < 3; i++) out.push(rgb[i] * a + NAVY[i] * (1 - a))
    }
  }
  return normalized(out)
}

/** Recorte do espaço no print, no mesmo formato (média de 2×2 amostras). */
function slotVector(img: Img, slot: Rect, step: number): Float32Array {
  const out: number[] = []
  const px = slot.width / ICON
  for (let y = 0; y < ICON; y += step) {
    for (let x = 0; x < ICON; x += step) {
      if (x < COUNT_W && y < COUNT_H) continue
      const sum = [0, 0, 0]
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const c = sample(img, slot.x + (x + ox) * px - 0.5, slot.y + (y + oy) * px - 0.5)
          for (let i = 0; i < 3; i++) sum[i] += c[i] / 4
        }
      }
      out.push(...sum)
    }
  }
  return normalized(out)
}

function normalized(v: number[]): Float32Array {
  const mean = v.reduce((t, x) => t + x, 0) / v.length
  const norm = Math.sqrt(v.reduce((t, x) => t + (x - mean) ** 2, 0)) || 1
  return Float32Array.from(v, (x) => (x - mean) / norm)
}

function dot(a: Float32Array, b: Float32Array): number {
  let t = 0
  for (let i = 0; i < a.length; i++) t += a[i] * b[i]
  return t
}

export class IconMatcher<T> {
  private readonly coarse: Float32Array[]

  constructor(private readonly icons: IconTemplate<T>[]) {
    this.coarse = icons.map((i) => vector(i.rgba, EXACT, STEP))
  }

  get size(): number {
    return this.icons.length
  }

  /** Ícones mais parecidos com o espaço, do melhor para o pior. */
  rank(img: Img, slot: Rect, keep = 12): IconHit<T>[] {
    const rough = slotVector(img, slot, STEP)
    const fine = slotVector(img, slot, 1)
    return this.coarse
      .map((v, i) => ({ i, score: dot(v, rough) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, keep)
      .map(({ i }) => ({
        ref: this.icons[i].ref,
        score: Math.max(...NEAR.map((n) => dot(vector(this.icons[i].rgba, n, 1), fine)))
      }))
      .sort((a, b) => b.score - a.score)
  }
}

