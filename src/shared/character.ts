/* Meu personagem: as peças que o jogador veste, lidas uma a uma no jogo, e quanto elas valem juntas. */
import { tradeCategory } from './itemFeatures'
import type { ParsedItem } from './itemText'

export const PIECE_GROUPS = ['weapon', 'offhand', 'helmet', 'chest', 'gloves', 'boots', 'amulet', 'ring', 'belt', 'life', 'mana', 'charm', 'jewel'] as const
export type PieceGroup = (typeof PIECE_GROUPS)[number]

/** `size`: quantas cabem. `needed`: quantas todo personagem tem; sem elas, o valor da build fica parcial. */
const GROUPS: Record<PieceGroup, { name: string; size: number; needed: number }> = {
  // Os dois conjuntos de armas, com uma arma em cada mão.
  weapon: { name: 'Arma', size: 4, needed: 1 },
  offhand: { name: 'Mão secundária', size: 2, needed: 0 },
  helmet: { name: 'Elmo', size: 1, needed: 1 },
  chest: { name: 'Peitoral', size: 1, needed: 1 },
  gloves: { name: 'Luvas', size: 1, needed: 1 },
  boots: { name: 'Botas', size: 1, needed: 1 },
  amulet: { name: 'Amuleto', size: 1, needed: 1 },
  ring: { name: 'Anel', size: 2, needed: 2 },
  belt: { name: 'Cinto', size: 1, needed: 1 },
  life: { name: 'Frasco de vida', size: 1, needed: 0 },
  mana: { name: 'Frasco de mana', size: 1, needed: 0 },
  charm: { name: 'Patuá', size: 3, needed: 0 },
  jewel: { name: 'Joia', size: 30, needed: 0 }
}

export interface Piece {
  id: number
  group: PieceGroup
  /** O texto copiado do jogo: é dele que sai o preço, também nas próximas vezes. */
  text: string
  name: string
  /** Os atributos que mais contam, em uma linha. */
  about: string
  readAt: string
  /** Raros e mágicos de equipamento: dá para procurar uma melhoria. */
  upgradable: boolean
  /** Em Divine, para não mudar com a cotação do Exalted. `approx`: comparado com itens piores ou com poucos anúncios. */
  price?: { divine: number; approx: boolean }
  /** Por que ficou sem preço. */
  problem?: string
}

/** Quanto a build valia no fim de uma leitura: um por dia. */
export interface BuildValue {
  at: string
  divine: number
  partial: boolean
}

export interface Character {
  pieces: Piece[]
  history: BuildValue[]
}

/** O que a janela mostra: o personagem e o que o app está fazendo com ele. */
export interface CharacterState extends Character {
  /** Lendo no jogo; com `swap`, só a peça que vai para o lugar desta. */
  reading: { swap?: number } | null
  /** Ids das peças que esperam preço; a primeira é a que está sendo buscada. */
  queue: number[]
}

export type CharacterAction =
  | { type: 'read'; swap?: number }
  | { type: 'stop' }
  | { type: 'remove'; id: number }
  | { type: 'reprice' }
  | { type: 'upgrade'; id: number }

export const EMPTY_CHARACTER: Character = { pieces: [], history: [] }
const MAX_HISTORY = 400
/** Peças lidas há menos tempo que isto são da mesma leitura. */
const SAME_READING = 30 * 60_000

const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Em que lugar do personagem a peça vai; null se não é de vestir. */
export function pieceGroup(item: Pick<ParsedItem, 'itemClass' | 'weapon'>): PieceGroup | null {
  const category = tradeCategory(item.itemClass)
  if (category) {
    const [kind, sub] = category.split('.')
    if (kind === 'weapon') return 'weapon'
    return /^(quiver|focus|buckler|shield)$/.test(sub) ? 'offhand' : (sub as PieceGroup)
  }
  const c = fold(item.itemClass)
  if (/flask|frasco/.test(c)) return /mana/.test(c) ? 'mana' : 'life'
  if (/^(charms?|patuas?)$/.test(c)) return 'charm'
  if (/^(jewels?|joias?)$/.test(c)) return 'jewel'
  return item.weapon ? 'weapon' : null
}

const ofGroup = (c: Character, group: PieceGroup): Piece[] => c.pieces.filter((p) => p.group === group)

/** "Anel 2"; sem número quando só há uma. */
export function pieceLabel(c: Character, piece: Piece): string {
  const { name, needed } = GROUPS[piece.group]
  const same = ofGroup(c, piece.group)
  return same.length > 1 || needed > 1 ? `${name} ${same.indexOf(piece) + 1}` : name
}

/** As peças que todo personagem tem e ainda não foram lidas: "Anel 2", "Cinto". */
export function missingPieces(c: Character): { group: PieceGroup; label: string }[] {
  return PIECE_GROUPS.flatMap((group) => {
    const { name, needed } = GROUPS[group]
    const read = ofGroup(c, group).length
    return Array.from({ length: Math.max(0, needed - read) }, (_, i) => ({ group, label: needed > 1 ? `${name} ${read + i + 1}` : name }))
  })
}

const sorted = (pieces: Piece[]): Piece[] => [...pieces].sort((a, b) => PIECE_GROUPS.indexOf(a.group) - PIECE_GROUPS.indexOf(b.group))

/**
 * Põe no personagem uma peça lida. Com `swap`, no lugar daquela; null se ela não serve ali.
 * Onde cabe mais de uma (anéis, armas, joias), as de uma leitura antiga saem: ler de novo substitui, não soma.
 */
export function addPiece(c: Character, read: Omit<Piece, 'id' | 'readAt'>, now: string, swap?: number): { character: Character; piece: Piece } | null {
  const same = c.pieces.find((p) => p.text === read.text)
  const old = swap === undefined ? undefined : c.pieces.find((p) => p.id === swap)
  if (old && old.group !== read.group) return null
  // A mesma peça de novo: continua com o preço que já tem.
  if (same) {
    const piece = { ...same, readAt: now }
    return { character: { ...c, pieces: c.pieces.map((p) => (p === same ? piece : p)) }, piece }
  }
  const piece: Piece = { ...read, id: Math.max(0, ...c.pieces.map((p) => p.id)) + 1, readAt: now }
  if (old) return { character: { ...c, pieces: c.pieces.map((p) => (p === old ? piece : p)) }, piece }
  const fresh = ofGroup(c, read.group).filter((p) => Date.parse(now) - Date.parse(p.readAt) < SAME_READING)
  // Não cabe mais: sai a que foi lida há mais tempo.
  const kept = fresh.sort((a, b) => Date.parse(a.readAt) - Date.parse(b.readAt)).slice(Math.max(0, fresh.length + 1 - GROUPS[read.group].size))
  return { character: { ...c, pieces: sorted([...c.pieces.filter((p) => p.group !== read.group || kept.includes(p)), piece]) }, piece }
}

export const removePiece = (c: Character, id: number): Character => ({ ...c, pieces: c.pieces.filter((p) => p.id !== id) })

export const pricePiece = (c: Character, id: number, result: Pick<Piece, 'price' | 'problem'>): Character => ({
  ...c,
  pieces: c.pieces.map((p) => (p.id === id ? { ...p, price: result.price, problem: result.problem } : p))
})

export interface BuildSummary {
  divine: number
  /** Peças lidas que não entraram na soma. */
  unpriced: number
  /** Peças que faltam ler. */
  missing: number
  partial: boolean
  /** Alguma peça tem só um preço aproximado. */
  approx: boolean
  top?: { piece: Piece; share: number }
}

export function summarizeBuild(c: Character): BuildSummary {
  const priced = c.pieces.filter((p) => p.price)
  const divine = priced.reduce((t, p) => t + p.price!.divine, 0)
  const unpriced = c.pieces.length - priced.length
  const missing = missingPieces(c).length
  const best = priced.reduce<Piece | undefined>((a, p) => (!a || p.price!.divine > a.price!.divine ? p : a), undefined)
  return {
    divine,
    unpriced,
    missing,
    partial: unpriced + missing > 0,
    approx: priced.some((p) => p.price!.approx),
    top: best && divine > 0 ? { piece: best, share: best.price!.divine / divine } : undefined
  }
}

const day = (iso: string): string => new Date(iso).toLocaleDateString('pt-BR')

/** Guarda o valor de hoje. Faltando peças não: a próxima leitura pareceria um ganho que não houve. */
export function recordValue(c: Character, now: string): Character {
  const { divine, missing, partial } = summarizeBuild(c)
  if (missing || divine <= 0) return c
  return { ...c, history: [...c.history.filter((h) => day(h.at) !== day(now)), { at: now, divine, partial }].slice(-MAX_HISTORY) }
}

/** Quanto a build mudou desde o último dia em que foi lida inteira. */
export function buildChange(c: Character, now: string): { since: BuildValue; divine: number; partial: boolean } | null {
  const sum = summarizeBuild(c)
  const since = c.history.filter((h) => day(h.at) !== day(now)).at(-1)
  if (!since || sum.missing) return null
  return { since, divine: sum.divine - since.divine, partial: sum.partial || since.partial }
}
