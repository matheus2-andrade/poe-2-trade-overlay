/* Descobre qual item está num espaço da aba comparando o desenho com os ícones do poe.ninja. */
import { sample, type Img, type Rect } from './stashTab'

/** Lado do ícone guardado, em pixels. */
export const ICON = 32
/** Cor de fundo do espaço ocupado. */
const NAVY: [number, number, number] = [3, 3, 29]
/** Canto onde fica a quantidade, que não existe no ícone (em pixels do ícone). */
const COUNT_W = 16
const COUNT_H = 11
const STEP = 2
/** Faixa do numeral romano, até o mais largo (XVIII), em pixels do ícone. */
const NUMERAL = { x: 9, y0: 20, y1: 28 }
/** Moldura de uma recompensa adiada do Ritual e o selo no canto de baixo à direita, em partes de um espaço. */
const FRAME = 0.11
const SEAL = 0.41

/** O que cobre o ícone além da quantidade: o numeral ou a moldura de um item de w × h espaços. */
type Cover = 'numeral' | `${number}x${number}` | undefined

/** Pontos do ícone que não valem na comparação. */
function maskOf(cover: Cover): (x: number, y: number) => boolean {
  const count = (x: number, y: number): boolean => x < COUNT_W && y < COUNT_H
  if (!cover) return count
  if (cover === 'numeral') return (x, y) => count(x, y) || (x >= NUMERAL.x && y >= NUMERAL.y0 && y < NUMERAL.y1)
  const [w, h] = cover.split('x').map(Number)
  const cell = ICON / Math.max(w, h)
  const [left, top] = [(ICON - w * cell) / 2, (ICON - h * cell) / 2]
  const [right, bottom] = [ICON - left, ICON - top]
  const edge = FRAME * cell
  const seal = SEAL * cell
  return (x, y) => {
    const [cx, cy] = [x + 0.5, y + 0.5]
    if (count(x, y) || (cx > right - seal && cy > bottom - seal)) return true
    // Fora do item os dois lados são só fundo; a moldura fica logo depois da borda dele.
    const inside = cx > left && cx < right && cy > top && cy < bottom
    return inside && (cx < left + edge || cx > right - edge || cy < top + edge || cy > bottom - edge)
  }
}

export interface IconTemplate<T> {
  ref: T
  /** RGBA, ICON × ICON. */
  rgba: Uint8Array
  /** Largura ÷ altura do desenho original (1 = quadrado). */
  aspect?: number
}

/** O que comparar no print. `area` é o quadrado onde o ícone caberia. */
export interface IconArea {
  area: Rect
  /** Parte de `area` que é mesmo do item (itens de 2×3 não enchem o quadrado). */
  item?: Rect
  /** Cor de fundo do espaço, quando não é o azul da aba de moedas. */
  bg?: [number, number, number]
  /** Tamanho do enfeite laranja que o Ritual põe em dois cantos do item (em cima à esquerda, embaixo à direita). */
  corner?: number
  /** Só ícones com esta proporção. */
  aspect?: number
  /** O jogo desenhou o item em cinza e apagado: compara só claro e escuro. */
  gray?: boolean
  /** Há um numeral romano por cima do item (o nível da gema bruta): deixa fora da conta a faixa onde ele fica. */
  numeral?: boolean
  /** Recompensa adiada, com moldura e selo por cima do item: o tamanho dele em espaços. */
  framed?: [w: number, h: number]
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

const light = (c: ArrayLike<number>): number => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]

/** O ícone como apareceria no espaço (sobre o azul), só nos pontos que valem na comparação. */
function vector(rgba: Uint8Array, v: Variant, step: number, gray: boolean, cover?: Cover): Float32Array {
  const hidden = maskOf(cover)
  const out: number[] = []
  const icon: Img = { data: rgba, width: ICON, height: ICON, order: 'rgba' }
  const c = (ICON - 1) / 2
  for (let y = 0; y < ICON; y += step) {
    for (let x = 0; x < ICON; x += step) {
      if (hidden(x, y)) continue
      const sx = (x - c - v.dx) / v.k + c
      const sy = (y - c - v.dy) / v.k + c
      const inside = sx >= 0 && sy >= 0 && sx <= ICON - 1 && sy <= ICON - 1
      const a = inside ? icon.data[(Math.round(sy) * ICON + Math.round(sx)) * 4 + 3] / 255 : 0
      const rgb = inside && a > 0 ? sample(icon, sx, sy) : NAVY
      if (gray) out.push(light(rgb) * a)
      else for (let i = 0; i < 3; i++) out.push(rgb[i] * a + NAVY[i] * (1 - a))
    }
  }
  return normalized(out)
}

const coverOf = (w: IconArea): Cover => (w.framed ? `${w.framed[0]}x${w.framed[1]}` : w.numeral ? 'numeral' : undefined)

/** Diferença de cor até onde o pixel ainda é fundo (o jogo desenha um relevo leve nele). */
const BG_NOISE = 14

/** Recorte do espaço no print, no mesmo formato (média de 2×2 amostras). */
function slotVector(img: Img, where: IconArea, step: number): Float32Array {
  const { area: slot, item, bg, corner = 0, gray } = where
  const hidden = maskOf(coverOf(where))
  const out: number[] = []
  const px = slot.width / ICON
  for (let y = 0; y < ICON; y += step) {
    for (let x = 0; x < ICON; x += step) {
      if (hidden(x, y)) continue
      const sum = [0, 0, 0]
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const sx = slot.x + (x + ox) * px - 0.5
          const sy = slot.y + (y + oy) * px - 0.5
          const outside = item && (sx < item.x || sy < item.y || sx > item.x + item.width || sy > item.y + item.height)
          let c = outside ? NAVY : sample(img, sx, sy)
          if (!outside && item && corner) {
            const first = sx < item.x + corner && sy < item.y + corner
            const last = sx > item.x + item.width - corner && sy > item.y + item.height - corner
            if ((first || last) && c[0] > 45 && c[0] > 1.35 * c[1] && c[1] >= c[2]) c = NAVY
          }
          if (!outside && bg && Math.max(...bg.map((v, i) => Math.abs(c[i] - v))) < BG_NOISE) c = NAVY
          // Em cinza o fundo vira preto: assim o quanto o item está apagado não muda a comparação.
          if (gray) sum[0] += c === NAVY ? 0 : light(c) / 4
          else for (let i = 0; i < 3; i++) sum[i] += c[i] / 4
        }
      }
      if (gray) out.push(sum[0])
      else out.push(...sum)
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

/** O item certo, mesmo um pouco deslocado, passa folgado disto na comparação grossa. */
const MIN_ROUGH = 0.65

export class IconMatcher<T> {
  private readonly coarse: Float32Array[]
  /** O mesmo em cinza, montado só quando aparece o primeiro item apagado. */
  private coarseGray: Float32Array[] | null = null
  /** E sem os pontos cobertos por numeral ou moldura. */
  private readonly coarseCovered = new Map<Cover, Float32Array[]>()

  constructor(private readonly icons: IconTemplate<T>[]) {
    this.coarse = icons.map((i) => vector(i.rgba, EXACT, STEP, false))
  }

  get size(): number {
    return this.icons.length
  }

  /** Vetores finos já calculados: o mesmo item costuma aparecer várias vezes. */
  private readonly fine = new Map<string, Float32Array[]>()
  private fineOf(i: number, gray: boolean, cover: Cover): Float32Array[] {
    const key = `${i}${gray}${cover}`
    let v = this.fine.get(key)
    if (!v) this.fine.set(key, (v = NEAR.map((n) => vector(this.icons[i].rgba, n, 1, gray, cover))))
    return v
  }

  /** Ícones mais parecidos com o espaço, do melhor para o pior. */
  rank(img: Img, slot: Rect | IconArea, keep = 12): IconHit<T>[] {
    const where: IconArea = 'area' in slot ? slot : { area: slot }
    const gray = where.gray ?? false
    const cover = coverOf(where)
    const rough = slotVector(img, where, STEP)
    if (gray) this.coarseGray ??= this.icons.map((i) => vector(i.rgba, EXACT, STEP, true))
    if (cover && !this.coarseCovered.has(cover)) this.coarseCovered.set(cover, this.icons.map((i) => vector(i.rgba, EXACT, STEP, false, cover)))
    const top = (gray ? this.coarseGray! : cover ? this.coarseCovered.get(cover)! : this.coarse)
      .map((v, i) => ({ i, score: this.fits(i, where.aspect) ? dot(v, rough) : -1 }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, keep)
    // Nada nem de longe parecido: não vale a comparação fina, que é a parte demorada.
    if (!top.length || top[0].score < MIN_ROUGH) return top.map(({ i, score }) => ({ ref: this.icons[i].ref, score }))
    const fine = slotVector(img, where, 1)
    return top
      .filter((c) => c.score > top[0].score - 0.25)
      .map(({ i }) => ({ ref: this.icons[i].ref, score: Math.max(...this.fineOf(i, gray, cover).map((v) => dot(v, fine))) }))
      .sort((a, b) => b.score - a.score)
  }

  /** Nota deste ícone no espaço, sem comparar com os outros. */
  scoreOf(img: Img, where: IconArea, ref: T): number {
    const i = this.icons.findIndex((t) => t.ref === ref)
    if (i < 0) return 0
    const seen = slotVector(img, where, 1)
    return Math.max(...this.fineOf(i, false, coverOf(where)).map((v) => dot(v, seen)))
  }

  /**
   * Diferença entre a cor média do espaço e a do ícone, em graus (0 = mesma cor).
   * Só olha o miolo opaco do desenho, e o brilho não conta.
   */
  colorGap(img: Img, area: Rect, ref: T, framed?: IconArea['framed']): number {
    const hidden = maskOf(coverOf({ area, framed }))
    const icon = this.icons.find((i) => i.ref === ref)
    if (!icon) return 180
    const seen = [0, 0, 0]
    const real = [0, 0, 0]
    const px = area.width / ICON
    for (let y = 0; y < ICON; y++) {
      for (let x = 0; x < ICON; x++) {
        const o = (y * ICON + x) * 4
        if (hidden(x, y) || icon.rgba[o + 3] < 230) continue
        const c = sample(img, area.x + (x + 0.5) * px - 0.5, area.y + (y + 0.5) * px - 0.5)
        for (let i = 0; i < 3; i++) {
          seen[i] += c[i]
          real[i] += icon.rgba[o + i]
        }
      }
    }
    const cos = seen.reduce((t, v, i) => t + v * real[i], 0) / (Math.hypot(...seen) * Math.hypot(...real) || 1)
    return (Math.acos(Math.min(1, cos)) * 180) / Math.PI
  }

  private fits(i: number, aspect: number | undefined): boolean {
    return aspect === undefined || Math.abs(Math.log((this.icons[i].aspect ?? 1) / aspect)) < 0.12
  }
}
