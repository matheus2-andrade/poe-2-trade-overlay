/* O site de trade remove da lista em português os nomes que ficaram repetidos na
 * tradução (ex.: duas gemas com o mesmo nome), então ela é a lista em inglês, na
 * mesma ordem, com alguns itens a menos. Aqui descobrimos onde estão os buracos
 * pelos nomes próprios ("Uhtred") e números romanos, que não mudam na tradução. */

/** Acima disso as listas são diferentes demais para confiar na ordem. */
const MAX_MISSING = 30
/** Vantagem mínima sobre a segunda melhor opção; abaixo disso o nome fica sem tradução. */
const MARGIN = 4

interface Clues {
  words: Set<string>
  numeral: string
}

function clues(name: string): Clues {
  const words = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return {
    words: new Set(words.filter((w) => w.length >= 3)),
    numeral: /\s([IVX]+|\(.*\d+\))$/.exec(name)?.[1].replace(/\D*(\d+)\D*/, '$1') ?? ''
  }
}

function score(a: Clues, b: Clues): number {
  let s = 0
  for (const w of a.words) if (b.words.has(w)) s += 3
  if (a.numeral !== b.numeral) s -= 2
  else if (a.numeral) s += 1
  return s
}

/**
 * Para cada nome em português, a posição do nome em inglês correspondente,
 * ou null quando não dá para ter certeza.
 */
export function alignNames(en: string[], pt: string[]): (number | null)[] {
  const missing = en.length - pt.length
  if (missing === 0) return pt.map((_, i) => i)
  if (!pt.length || missing < 0 || missing > MAX_MISSING) return pt.map(() => null)

  const e = en.map(clues)
  const p = pt.map(clues)
  const shifts = Array.from({ length: missing + 1 }, (_, d) => d)
  // O nome pt[j] corresponde a en[j + d], e d só cresce ao longo da lista.
  const own = p.map((c, j) => shifts.map((d) => score(e[j + d], c)))
  const before: number[][] = []
  for (let j = 0; j < p.length; j++) {
    let best = j ? -Infinity : 0
    before.push(
      shifts.map((d) => {
        if (j) best = Math.max(best, before[j - 1][d] + own[j - 1][d])
        return best
      })
    )
  }
  const after: number[][] = new Array(p.length)
  for (let j = p.length - 1; j >= 0; j--) {
    const row = new Array<number>(missing + 1)
    let best = j === p.length - 1 ? 0 : -Infinity
    for (let d = missing; d >= 0; d--) {
      if (j < p.length - 1) best = Math.max(best, after[j + 1][d] + own[j + 1][d])
      row[d] = best
    }
    after[j] = row
  }
  return p.map((_, j) => {
    const total = shifts.map((d) => before[j][d] + own[j][d] + after[j][d])
    const top = Math.max(...total)
    const d = total.indexOf(top)
    return total.every((t, i) => i === d || top - t >= MARGIN) ? j + d : null
  })
}
