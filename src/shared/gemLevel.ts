/* Lê o nível da gema bruta: o numeral romano branco, com contorno preto, no canto de baixo do ícone. */
import { sample, type Img } from './stashTab'

/* Tinta de cada letra (0 a 9) num print de 1080 de altura, um caractere por pixel. O jogo desenha
 * sempre os mesmos pixels, no inventário e na aba de gemas. */
const INK: Record<string, string[]> = {
  I: [
    '795',
    '595',
    '595',
    '595',
    '595',
    '595',
    '595',
    '595',
    '595',
    '595',
    '000'
  ],
  V: [
    '7950200694',
    '4970020580',
    '0890000770',
    '0695000940',
    '0097006800',
    '0079008500',
    '0059648000',
    '0008876000',
    '0007980000',
    '0000970000',
    '0000440000'
  ],
  X: [
    '59700097',
    '07940494',
    '04970860',
    '00797800',
    '00099400',
    '00089500',
    '00778800',
    '04906960',
    '08500880',
    '68000597',
    '00000000'
  ]
}
const ROWS = 11

/** Espaço entre letras vizinhas, em pixels. IX e XX não aparecem no print: valem as opções próximas. */
const GAPS: Record<string, number[]> = { XV: [0], VI: [0], II: [2], IV: [1], XI: [1], IX: [0, 1, 2], XX: [-1, 0, 1, 2] }

const MAX_LEVEL = 20
const ROMAN = Array.from({ length: MAX_LEVEL }, (_, i) => {
  const n = i + 1
  return 'X'.repeat(Math.floor(n / 10)) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10]
})

interface Dot {
  /** Coluna a partir da direita do numeral (-1 = última) e linha a partir do alto. */
  x: number
  y: number
  ink: number
}

interface Template {
  level: number
  width: number
  /** Pontos de cada letra e do contorno de 1 pixel em volta dela. */
  letters: Dot[][]
}

function draw(level: number, gaps: number[]): Template {
  const letters = [...ROMAN[level - 1]]
  const at: number[] = []
  let width = 0
  letters.forEach((l, i) => {
    if (i) width += gaps[i - 1]
    at.push(width)
    width += INK[l][0].length
  })
  const ink = new Map<string, number>()
  letters.forEach((l, i) =>
    INK[l].forEach((row, y) =>
      [...row].forEach((c, x) => {
        const key = `${at[i] + x},${y}`
        ink.set(key, Math.max(ink.get(key) ?? 0, (Number(c) / 9) * 255))
      })
    )
  )
  const value = (x: number, y: number): number => ink.get(`${x},${y}`) ?? 0
  return {
    level,
    width,
    letters: letters.map((l, i) => {
      const dots: Dot[] = []
      for (let y = -1; y <= ROWS; y++) {
        for (let x = at[i] - 1; x <= at[i] + INK[l][0].length; x++) {
          const near = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => value(x + dx, y + dy) > 0))
          if (near) dots.push({ x: x - width, y, ink: value(x, y) })
        }
      }
      return dots
    })
  }
}

/** Todas as combinações de espaços do numeral. */
function variants(level: number): Template[] {
  const roman = ROMAN[level - 1]
  let combos: number[][] = [[]]
  for (let i = 1; i < roman.length; i++) combos = combos.flatMap((c) => GAPS[roman[i - 1] + roman[i]].map((g) => [...c, g]))
  return combos.map((c) => draw(level, c))
}

/** Do mais largo para o mais estreito: "XVIII" também contém "VIII", "III"… */
const TEMPLATES = ROMAN.flatMap((_, i) => variants(i + 1)).sort((a, b) => b.width - a.width)

/** Parecença mínima da pior letra. */
const MIN_LETTER = 0.8
/** Um numeral mais largo que quase serve: pode ser ele com uma letra atrapalhada. */
const DOUBT = 0.65

/** Canto de baixo à direita do espaço, em meios pixels de uma tela de 1080: `at` conta a partir das linhas do espaço. */
interface Corner {
  ink: Float32Array
  at(x: number, y: number): number
}

const WIDTH = 56
const HEIGHT = 26

function corner(img: Img, right: number, bottom: number, k: number): Corner {
  const cols = WIDTH * 2
  const ink = new Float32Array(cols * HEIGHT * 2)
  for (let i = 0; i < ink.length; i++) {
    const x = (i % cols) / 2 - WIDTH
    const y = Math.floor(i / cols) / 2 - HEIGHT
    // O canal mais escuro: só o branco fica claro.
    ink[i] = Math.min(...sample(img, right + (x + 0.5) * k - 0.5, bottom + (y + 0.5) * k - 0.5))
  }
  return { ink, at: (x, y) => ink[(y + HEIGHT) * 2 * cols + (x + WIDTH) * 2] ?? 0 }
}

function likeness(c: Corner, dots: Dot[], x: number, y: number): number {
  let sa = 0
  let sb = 0
  let saa = 0
  let sbb = 0
  let sab = 0
  for (const d of dots) {
    const a = c.at(x + d.x, y + d.y)
    sa += a
    sb += d.ink
    saa += a * a
    sbb += d.ink * d.ink
    sab += a * d.ink
  }
  const n = dots.length
  const va = saa - (sa * sa) / n
  const vb = sbb - (sb * sb) / n
  return va < n * 400 ? 0 : (sab - (sa * sb) / n) / Math.sqrt(va * vb)
}

interface Fit {
  level: number
  width: number
  score: number
  x: number
  y: number
}

/** O melhor lugar do numeral no canto, com a nota da pior letra. */
function place(c: Corner, t: Template): Fit {
  const best: Fit = { level: t.level, width: t.width, score: 0, x: 0, y: 0 }
  for (let y = -20; y <= -15; y += 0.5) {
    for (let x = -8; x <= -2; x += 0.5) {
      let worst = 1
      for (const dots of t.letters) {
        worst = Math.min(worst, likeness(c, dots, x, y))
        if (worst <= best.score) break
      }
      if (worst > best.score) Object.assign(best, { score: worst, x, y })
    }
  }
  return best
}

const LETTERS = [1, 5, 10].map((n) => draw(n, []).letters[0])

/** Há outra letra encostada à esquerda? Um "XX" com espaço diferente do previsto não pode virar "X". */
function continues(c: Corner, f: Fit): boolean {
  for (const dots of LETTERS)
    for (const dy of [-0.5, 0, 0.5])
      for (let gap = -2; gap <= 4; gap += 0.5) if (likeness(c, dots, f.x - f.width - gap, f.y + dy) >= DOUBT) return true
  return false
}

/**
 * Nível escrito no canto do espaço, ou null quando não dá para ter certeza.
 * `right` e `bottom` são as linhas do espaço no print; `k`, a escala da interface (1 = tela de 1080).
 */
export function readGemLevel(img: Img, right: number, bottom: number, k: number): number | null {
  const c = corner(img, right, bottom, k)
  const wider: Fit[] = []
  for (const t of TEMPLATES) {
    const fit = place(c, t)
    if (fit.score < MIN_LETTER) {
      wider.push(fit)
      continue
    }
    if (wider.some((f) => f.level !== fit.level && f.score >= DOUBT) || continues(c, fit)) return null
    return fit.level
  }
  return null
}
