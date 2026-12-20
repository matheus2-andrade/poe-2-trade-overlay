/* Reconhece nomes de itens em linhas lidas por OCR de uma tela do jogo
 * (combinações de runas, Expedição, Ritual...). O OCR erra letras e junta
 * pedaços de ícones na mesma linha, então a comparação é aproximada e por
 * "janela" de palavras: procura dentro da linha o trecho mais parecido com
 * algum nome conhecido. */

export interface NameCandidate {
  /** Nome como o jogo mostra (português ou inglês). */
  display: string
  /** Nome em inglês usado na tabela de preços. */
  en: string
}

export interface OcrLine {
  text: string
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

export interface ScreenMatch {
  line: OcrLine
  candidate: NameCandidate
  quantity: number
  score: number
}

/** Minúsculas, sem acentos e só letras/números separados por um espaço. */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let cur = new Array<number>(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    ;[prev, cur] = [cur, prev]
  }
  return prev[b.length]
}

const similarity = (a: string, b: string): number => 1 - levenshtein(a, b) / Math.max(a.length, b.length)

interface Indexed {
  candidate: NameCandidate
  folded: string
  words: number
}

/** Índice para casar linhas de OCR com uma lista grande de nomes. */
export class ScreenMatcher {
  private readonly byWord = new Map<string, Indexed[]>()

  constructor(candidates: NameCandidate[]) {
    const seen = new Set<string>()
    for (const candidate of candidates) {
      const folded = foldText(candidate.display)
      // Nomes muito curtos dão falso positivo com lixo do OCR.
      if (folded.length < 5 || seen.has(folded)) continue
      seen.add(folded)
      const words = folded.split(' ')
      const entry: Indexed = { candidate, folded, words: words.length }
      for (const w of new Set(words)) {
        if (w.length < 4) continue
        const list = this.byWord.get(w)
        if (list) list.push(entry)
        else this.byWord.set(w, [entry])
      }
    }
  }

  get size(): number {
    return this.byWord.size
  }

  /** Melhor nome contido na linha, ou null se nada for parecido o bastante. */
  matchLine(line: OcrLine, minScore = 0.82): ScreenMatch | null {
    const words = foldText(line.text).split(' ').filter(Boolean)
    if (!words.length) return null

    // Candidatos: nomes que dividem ao menos uma palavra longa (ou quase igual) com a linha.
    const pool = new Set<Indexed>()
    for (const w of words) {
      if (w.length < 4) continue
      for (const e of this.byWord.get(w) ?? []) pool.add(e)
    }
    if (!pool.size) {
      for (const [key, list] of this.byWord) {
        if (words.some((w) => w.length >= 5 && Math.abs(w.length - key.length) <= 1 && levenshtein(w, key) <= 1)) {
          for (const e of list) pool.add(e)
        }
      }
    }

    let best: { e: Indexed; score: number; start: number } | null = null
    for (const e of pool) {
      for (let n = Math.max(1, e.words - 1); n <= e.words + 1; n++) {
        for (let start = 0; start + n <= words.length; start++) {
          const score = similarity(words.slice(start, start + n).join(' '), e.folded)
          if (score < minScore) continue
          // Empate (ex.: "Runa da Visão" dentro de "Runa da Visão Maior"): fica o nome mais longo.
          const better =
            !best ||
            score > best.score + 0.03 ||
            (score >= best.score - 0.03 && e.folded.length > best.e.folded.length)
          if (better) best = { e, score, start }
        }
      }
    }
    if (!best) return null

    // Quantidade: número logo antes do nome ("1 Runa da Visão", "3x Orbe Exaltado").
    const before = words[best.start - 1]
    const qty = before && /^\d{1,3}x?$/.test(before) ? parseInt(before, 10) : 1
    return { line, candidate: best.e.candidate, quantity: qty > 0 ? qty : 1, score: Math.round(best.score * 100) / 100 }
  }

  /** Casa todas as linhas; cada linha vira no máximo uma etiqueta. */
  matchLines(lines: OcrLine[], minScore?: number): ScreenMatch[] {
    const out: ScreenMatch[] = []
    for (const line of lines) {
      const m = this.matchLine(line, minScore)
      if (m) out.push(m)
    }
    return out
  }
}

/** Converte a imagem para preto e branco (texto escuro → preto), o que mais ajudou o OCR. */
export function binarize(pixels: Uint8Array, order: 'rgba' | 'bgra', threshold = 110): Uint8Array {
  const out = new Uint8Array(pixels.length)
  const [r, b] = order === 'rgba' ? [0, 2] : [2, 0]
  for (let i = 0; i < pixels.length; i += 4) {
    const g = 0.299 * pixels[i + r] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + b]
    const v = g < threshold ? 0 : 255
    out[i] = out[i + 1] = out[i + 2] = v
    out[i + 3] = 255
  }
  return out
}
