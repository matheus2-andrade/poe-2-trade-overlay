/* Poço das Almas: como o item fica com cada uma das três opções, e qual delas dá o item mais caro. */
import { HIDDEN, localEffect, withLocal, withMods, type Local } from './craft'
import { IN_DPS, rareFeatures, type Feature } from './itemFeatures'
import type { ParsedItem } from './itemText'
import { foldText, levenshtein } from './screenMatch'
import { normLine, readMods, readOptions, type MatchedMod, type StatMatcher } from './tradeData'
import { rareSteps, type Step } from './tradeQuery'

/** Também a frase de ajuda do jogo: "Leve este item ao Poço das Almas para revelar…". */
const HINT = /Poço das Almas|Well of Souls/i
/** Nome do afixo enquanto ele está escondido, como o site de trade o chama nas duas línguas. */
const VEILED = /["“”](Veiled|of the Veil|Oculta|do Ocultamento)["“”]/i

/** O item tem um mod profanado ainda escondido. */
export const hasHiddenMod = (item: ParsedItem): boolean => item.rarity === 'Rare' && item.lines.some((l) => HIDDEN.test(l) || HINT.test(l) || VEILED.test(l))

const NUMBER = /\+?\d+(?:[.,]\d+)?/g
/** Compara o texto sem os números, que mudam de item para item. */
const shape = (s: string): string => foldText(s.replace(NUMBER, ' 0 ').replace(/#/g, ' 0 '))
const MIN_SCORE = 0.85

/** O trade só tem a forma "aumentado"; o jogo escreve "reduzido" quando o valor é negativo. */
const NEGATED: [RegExp, string][] = [
  [/\baumentad([oa]s?)\b/i, 'reduzid$1'],
  [/\bmais\b/i, 'menos'],
  [/\bincreased\b/i, 'reduced'],
  [/\bmore\b/i, 'less']
]

interface Template {
  text: string
  shape: string
  numbers: number
}

/** Os textos de mod que podem aparecer no Poço, também na forma "reduzido". */
export function optionTemplates(matchers: StatMatcher[]): Template[] {
  const texts = new Set<string>()
  for (const m of matchers) {
    if (m.group !== 'explicit' && m.group !== 'desecrated') continue
    const text = normLine(m.text.replace(/\s*\(local\)$/i, ''))
    texts.add(text)
    for (const [from, to] of NEGATED) if (from.test(text)) texts.add(text.replace(from, to))
  }
  return [...texts].map((text) => ({ text, shape: shape(text), numbers: text.split('#').length - 1 }))
}

/** O mod mais parecido com o que o OCR leu, já com os números lidos. */
function closest(read: string, templates: Template[]): string | null {
  const numbers = read.match(NUMBER) ?? []
  const s = shape(read)
  let best: { t: Template; score: number } | null = null
  for (const t of templates) {
    if (t.numbers !== numbers.length || Math.abs(t.shape.length - s.length) > s.length * (1 - MIN_SCORE) + 1) continue
    const score = 1 - levenshtein(s, t.shape) / Math.max(s.length, t.shape.length)
    if (score >= MIN_SCORE && (!best || score > best.score)) best = { t, score }
  }
  let i = 0
  return best && best.t.text.replace(/#/g, () => numbers[i++])
}

/** As linhas de uma opção viram mods: um mod pode ocupar duas linhas, e uma opção pode ter dois mods. null: não deu para ler tudo. */
function toMods(lines: string[], templates: Template[]): string[] | null {
  if (!lines.length) return []
  for (let n = lines.length; n > 0; n--) {
    const text = closest(lines.slice(0, n).join(' '), templates)
    const rest = text && toMods(lines.slice(n), templates)
    if (rest) return [text, ...rest]
  }
  return null
}

export function readOption(lines: string[], templates: Template[], item: ParsedItem, own: StatMatcher[]): MatchedMod[] | null {
  const texts = toMods(lines, templates)
  if (!texts?.length) return null
  const { mods, unread } = readMods(['{ Desecrated Modifier }', ...texts], own, readOptions(item))
  return mods.length && !unread.length ? mods : null
}

/** O mesmo mod em inglês, de onde sai o efeito dele nas defesas ou no dano da peça. */
function inEnglish(mod: MatchedMod, english: StatMatcher[]): string {
  const text = english.find((m) => m.id === mod.id)?.text.replace(/\s*\(local\)$/i, '') ?? ''
  const numbers = text.split('#').length === 2 && mod.value !== null ? [String(mod.value)] : (mod.text.match(NUMBER) ?? [])
  let i = 0
  // O trade escreve "# to Armour"; na tabela de mods é "+# to Armour".
  return text.replace(/#/g, () => (numbers[i++] ?? '0').replace('+', '')).replace(/^(?=\d+ to )/, '+')
}

export interface WellOption {
  /** O mod como foi lido, para o jogador conferir. */
  label: string
  /** O item com a opção. */
  features: Feature[]
  /** O que a opção melhora: sem isto na busca, as três pareceriam iguais. */
  gained: string[]
}

/** Mod que muda a própria peça. Nem todo dano de arma vem marcado como local no texto do trade. */
const isLocal = (item: ParsedItem, m: MatchedMod): boolean => !!m.local || (!!item.weapon && IN_DPS.has(m.id.slice(m.id.indexOf('.') + 1)))

export function withOption(item: ParsedItem, mods: MatchedMod[], own: StatMatcher[], english: StatMatcher[]): WellOption {
  const current = readMods(item.lines, own, readOptions(item)).mods
  const has: Local['inc'] = {}
  for (const m of current) {
    if (!isLocal(item, m)) continue
    for (const [k, v] of Object.entries(localEffect([inEnglish(m, english)]).inc) as [keyof Local['inc'], number][]) has[k] = (has[k] ?? 0) + v
  }
  const effect = localEffect(mods.filter((m) => isLocal(item, m)).map((m) => inEnglish(m, english)))
  const before = new Map(rareFeatures(item, current).map((f) => [f.id, f.value]))
  const features = rareFeatures(withLocal(item, effect, has), withMods(current, mods))
  const gained = features.filter((f) => !f.lowerBetter && (f.value === null ? !before.has(f.id) : f.value > (before.get(f.id) ?? 0))).map((f) => f.id)
  return { label: mods.map((m) => m.text).join(' e '), features, gained }
}

/**
 * As comparações, da mais exigente à mais folgada. As três opções usam sempre a mesma: preços de buscas diferentes não se comparam.
 * O que a opção acrescenta nunca pode faltar no item comparado.
 */
export function wellSteps({ features, gained }: WellOption): Step[] {
  // O trade aceita um número limitado de filtros: o que a opção traz vem primeiro, para nunca ser cortado.
  const first = (list: Feature[]): Feature[] => [...list.filter((f) => gained.includes(f.id)), ...list.filter((f) => !gained.includes(f.id))]
  const [strict] = rareSteps(features)
  const equal = { ...strict, features: first(strict.features) }
  const main = first(features).filter((f) => !f.addon && !f.id.startsWith('skill.') && (!f.minor || gained.includes(f.id))).map((f) => ({ ...f, minor: false }))
  // Deixar faltar um mod não serve aqui: a opção comum se enche de itens ruins, a rara não, e a rara pareceria valer cem vezes mais.
  return [equal, { basis: 'wide', features: main, slack: { value: 0.25 } }, { basis: 'wide', features: main, slack: { value: 0.4 } }]
}

/** Com menos diferença que isto, a escolha é acaso dos anúncios. */
const CLEAR_RATIO = 1.3
const CLEAR_EXALTED = 2

export type WellVerdict = { kind: 'best'; index: number } | { kind: 'close' } | { kind: 'unknown' }

/** Só aponta a melhor quando todas têm preço e a diferença é clara. */
export function pickBest(prices: (number | null)[]): WellVerdict {
  if (prices.length < 2 || prices.some((p) => p === null)) return { kind: 'unknown' }
  const [first, second] = (prices as number[]).map((price, index) => ({ price, index })).sort((a, b) => b.price - a.price)
  return first.price >= second.price * CLEAR_RATIO && first.price - second.price >= CLEAR_EXALTED ? { kind: 'best', index: first.index } : { kind: 'close' }
}
