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

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrLine {
  text: string
  bbox: Box
  /** Palavras com posição: o tesseract junta na linha lixo da tela ao lado, então a etiqueta usa só as palavras do nome. */
  words?: { text: string; bbox: Box }[]
}

export interface ScreenMatch {
  line: OcrLine
  candidate: NameCandidate
  quantity: number
  score: number
  /** Retângulo só do nome reconhecido (e da quantidade), quando o OCR deu as palavras. */
  bbox: Box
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
  digits: string
}

const digits = (words: string[]): string => words.filter((w) => /^\d+$/.test(w)).join(' ')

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
      const entry: Indexed = { candidate, folded, words: words.length, digits: digits(words) }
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
    // Cada token lembra de qual palavra do OCR veio, para achar a posição do nome depois.
    const words: string[] = []
    const origin: number[] = []
    if (line.words?.length) {
      line.words.forEach((w, i) => {
        for (const t of foldText(w.text).split(' ').filter(Boolean)) {
          words.push(t)
          origin.push(i)
        }
      })
    } else {
      words.push(...foldText(line.text).split(' ').filter(Boolean))
    }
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

    let best: { e: Indexed; score: number; start: number; n: number } | null = null
    for (const e of pool) {
      for (let n = Math.max(1, e.words - 1); n <= e.words + 1; n++) {
        for (let start = 0; start + n <= words.length; start++) {
          const score = similarity(words.slice(start, start + n).join(' '), e.folded)
          if (score < minScore) continue
          // "(Nível 19)" e "(Nível 20)" são itens diferentes: os números têm que ser iguais.
          if (digits(words.slice(start, start + n)) !== e.digits) continue
          // Empate (ex.: "Runa da Visão" dentro de "Runa da Visão Maior"): fica o nome mais longo.
          const better =
            !best ||
            score > best.score + 0.03 ||
            (score >= best.score - 0.03 && e.folded.length > best.e.folded.length)
          if (better) best = { e, score, start, n }
        }
      }
    }
    if (!best) return null

    // Quantidade: número logo antes do nome ("1 Runa da Visão", "3x Orbe Exaltado").
    const before = words[best.start - 1]
    const hasQty = !!before && /^\d{1,3}x?$/.test(before)
    const qty = hasQty ? parseInt(before, 10) : 1

    let bbox = line.bbox
    if (line.words?.length) {
      const first = origin[best.start - (hasQty ? 1 : 0)]
      const last = origin[best.start + best.n - 1]
      const ws = line.words.slice(first, last + 1)
      bbox = {
        x0: Math.min(...ws.map((w) => w.bbox.x0)),
        y0: Math.min(...ws.map((w) => w.bbox.y0)),
        x1: Math.max(...ws.map((w) => w.bbox.x1)),
        y1: Math.max(...ws.map((w) => w.bbox.y1))
      }
    }
    return { line, candidate: best.e.candidate, quantity: qty > 0 ? qty : 1, score: Math.round(best.score * 100) / 100, bbox }
  }

  /** Casa todas as linhas; cada linha vira no máximo uma etiqueta, e o mesmo nome no mesmo lugar só uma vez. */
  matchLines(lines: OcrLine[], minScore?: number): ScreenMatch[] {
    const out: ScreenMatch[] = []
    for (const line of lines) {
      const m = this.matchLine(line, minScore)
      if (!m) continue
      const dup = out.findIndex((o) => o.candidate.en === m.candidate.en && overlaps(o.bbox, m.bbox))
      if (dup < 0) out.push(m)
      else if (m.score > out[dup].score) out[dup] = m
    }
    return out
  }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
}

/**
 * Preto e branco "por contraste local": um pixel vira texto (preto) quando é escuro
 * e a vizinhança é clara (texto do pergaminho) ou quando é claro e a vizinhança é
 * escura (texto claro em painel escuro). O resto vira branco. Assim o cenário do jogo
 * atrás do painel (escuro e cheio de detalhes) não vira lixo para o OCR.
 */
export function binarize(pixels: Uint8Array, order: 'rgba' | 'bgra', width?: number, height?: number): Uint8Array {
  const n = pixels.length / 4
  const w = width ?? n
  const h = height ?? 1
  const [r, b] = order === 'rgba' ? [0, 2] : [2, 0]
  const gray = new Float32Array(n)
  for (let i = 0; i < n; i++) gray[i] = 0.299 * pixels[i * 4 + r] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + b]

  // Média da vizinhança com imagem integral.
  const W = w + 1
  const integral = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x]
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + row
    }
  }
  const R = Math.max(8, Math.round(Math.min(w, h) / 40))
  const out = new Uint8Array(pixels.length)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R)
    const y1 = Math.min(h, y + R + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - R)
      const x1 = Math.min(w, x + R + 1)
      const sum = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0]
      const mean = sum / ((x1 - x0) * (y1 - y0))
      const g = gray[y * w + x]
      const text = (mean > 110 && g < Math.min(115, mean - 35)) || (mean < 80 && g > Math.max(170, mean + 60))
      const o = (y * w + x) * 4
      const v = text ? 0 : 255
      out[o] = out[o + 1] = out[o + 2] = v
      out[o + 3] = 255
    }
  }
  return out
}
