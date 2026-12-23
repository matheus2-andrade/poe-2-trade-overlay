/* Gemas nas telas de escolha: "Nível da Habilidade 20: Céu em Queda", "Habilidade: Céu em Queda"
 * e "Reforço: Runas Curativas". O poe.ninja não tem preço delas, só o site de trade, e o nível muda o preço. */
import type { ParsedItem } from './itemText'
import { foldText, ScreenMatcher, type OcrLine, type ScreenMatch } from './screenMatch'

export interface GemMatch {
  match: ScreenMatch
  kind: 'skill' | 'support'
  /** Nível escrito na linha; sem ele, uma gema de habilidade não tem preço certo. */
  level?: number
}

const MAX_LEVEL = 21

interface Prefix {
  kind: GemMatch['kind']
  level?: number
  /** Índice da primeira palavra do nome. */
  next: number
}

function gemPrefix(words: string[]): Prefix | null {
  for (let i = 0; i < words.length; i++) {
    const w = foldText(words[i])
    if (w === 'habilidade' && foldText(words[i - 1] ?? '') === 'da' && foldText(words[i - 2] ?? '') === 'nivel') {
      const digits = /^(\d{1,2})\W*$/.exec(words[i + 1] ?? '')
      const level = digits ? parseInt(digits[1], 10) : 0
      return { kind: 'skill', level: level >= 1 && level <= MAX_LEVEL ? level : undefined, next: i + 2 }
    }
    // Os dois pontos separam "Habilidade: X" de "Gema de Habilidade Não Lapidada".
    if (/[:;.]$/.test(words[i])) {
      if (w === 'habilidade') return { kind: 'skill', next: i + 1 }
      if (w === 'reforco') return { kind: 'support', next: i + 1 }
    }
  }
  return null
}

const wordsOf = (line: OcrLine): string[] => line.words?.map((w) => w.text) ?? line.text.split(/\s+/)

export const isGemLine = (line: OcrLine): boolean => gemPrefix(wordsOf(line)) !== null

/** Reconhece a gema da linha. O nome é procurado só depois do prefixo, para o nível não virar quantidade. */
export function matchGemLine(line: OcrLine, gems: ScreenMatcher): GemMatch | null {
  const words = wordsOf(line)
  const p = gemPrefix(words)
  if (!p) return null
  const match = gems.matchLine({ text: words.slice(p.next).join(' '), bbox: line.bbox, words: line.words?.slice(p.next) })
  return match && { match, kind: p.kind, level: p.level }
}

/** A gema como o jogo a entrega na recompensa (sem qualidade nem corrupção), para a busca no trade. */
export function rewardGem(name: string, level?: number): ParsedItem {
  return { itemClass: level ? 'Skill Gems' : 'Support Gems', rarity: 'Gem', name, gemLevel: level, stackSize: 1, corrupted: false, hasLocalMods: false, lang: 'en', lines: [] }
}

const SUPPORT_CLASS = /support|suporte|reforço/i

/** Gema de habilidade com o nível ilegível: buscar assim misturaria preços de níveis diferentes. */
export const missingGemLevel = (item: ParsedItem): boolean =>
  item.rarity === 'Gem' && !item.gemLevel && !SUPPORT_CLASS.test(item.itemClass)
