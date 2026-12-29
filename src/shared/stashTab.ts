/* Reconhece as abas de moedas, de essências, do Abismo, da Expedição, do Delirium, do Ritual e de aprimoramentos do baú num print do jogo e lê a quantidade de cada pilha.
 * Só aritmética de pixels (sem Electron), para rodar igual no app, nos testes e no CI.
 *
 * As medidas estão em "unidades": pixels do print de referência (test/fixtures/aba-moedas-pt.png).
 * Outras resoluções só mudam a escala. */
import { GLYPHS, type Glyph } from './stashGlyphs'
import { ANCIENT_TAB, IDOL_TAB, SOUL_CORE_TAB, SPECIAL_TAB } from './stashUpgrades'

export interface Img {
  data: Uint8Array | Uint8Array<ArrayBufferLike>
  width: number
  height: number
  order: 'rgba' | 'bgra'
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface TabSlot {
  x: number
  y: number
  /** Nome em inglês do item, nos espaços fixos. Os sem nome aceitam qualquer item. */
  item?: string
  /** Lado da parte de dentro, nos espaços maiores que os comuns. */
  size?: number
  /** Largura da parte de dentro, nos espaços deitados. */
  width?: number
  /** Espaço fundo, com um chanfro claro junto da moldura. */
  bevel?: boolean
}

/** Lado da parte de dentro de um espaço. */
export const SLOT = 53

const tiers = (y: number, name: string): TabSlot[] => [
  { x: 0, y, item: name },
  { x: 61, y, item: `Greater ${name}` },
  { x: 122, y, item: `Perfect ${name}` }
]

/** Posição de cada espaço, a partir do primeiro (Orb of Transmutation). Os 14 de baixo aceitam qualquer moeda. */
export const CURRENCY_TAB: TabSlot[] = [
  ...tiers(0, 'Orb of Transmutation'),
  ...tiers(67, 'Orb of Augmentation'),
  ...tiers(135, 'Regal Orb'),
  ...tiers(202, 'Exalted Orb'),
  ...tiers(270, 'Chaos Orb'),
  { x: 202.5, y: 0, item: 'Orb of Alchemy' },
  { x: 270, y: 0, item: 'Vaal Orb' },
  { x: 337.5, y: 0, item: 'Orb of Annulment' },
  { x: 202.5, y: 67, item: 'Orb of Chance' },
  { x: 270, y: 67, item: 'Fracturing Orb' },
  { x: 337.5, y: 67, item: 'Divine Orb' },
  { x: 236, y: 135, item: 'Mirror of Kalandra' },
  { x: 304, y: 135, item: "Hinekora's Lock" },
  { x: 418.5, y: 0, item: "Lesser Jeweller's Orb" },
  { x: 479, y: 0, item: "Greater Jeweller's Orb" },
  { x: 540, y: 0, item: "Perfect Jeweller's Orb" },
  { x: 540, y: 67, item: "Artificer's Orb" },
  { x: 405, y: 155, item: "Arcanist's Etcher" },
  { x: 472.5, y: 155, item: "Armourer's Scrap" },
  { x: 540, y: 155, item: "Blacksmith's Whetstone" },
  { x: 472.5, y: 222.5, item: "Glassblower's Bauble" },
  { x: 540, y: 222.5, item: "Gemcutter's Prism" },
  { x: 540, y: 310, item: 'Scroll of Wisdom' },
  { x: 168.5, y: 398, item: 'Transmutation Shard' },
  { x: 236, y: 398, item: 'Regal Shard' },
  { x: 303.5, y: 398, item: 'Chance Shard' },
  { x: 371, y: 398, item: "Artificer's Shard" },
  ...[472, 533].flatMap((y) => [88, 149, 209.5, 270, 331, 392, 452].map((x) => ({ x, y })))
]

/** Uma linha por essência: Lesser, normal, Greater e Perfect (a moldura dourada da última é mais larga). */
const essences = (x: number, names: string[]): TabSlot[] =>
  names.flatMap((name, row) =>
    ['Lesser ', '', 'Greater ', 'Perfect '].map((tier, i) => ({
      x: x + [0, 60.2, 120.4, 184.3][i],
      y: row * 67.5,
      item: `${tier}Essence of ${name}`
    }))
  )

/** Aba de essências, a partir do primeiro espaço (Lesser Essence of the Body). Conferida com os ícones do poe.ninja. */
export const ESSENCE_TAB: TabSlot[] = [
  ...essences(0, ['the Body', 'the Mind', 'Enhancement', 'Flames', 'Insulation', 'Ice', 'Thawing', 'Electricity', 'Grounding', 'Ruin']),
  ...essences(401, ['Command', 'Abrasion', 'Sorcery', 'Haste', 'Alacrity', 'Seeking', 'Battle', 'the Infinite', 'Opulence']),
  { x: 262.4, y: 472.5, item: 'Essence of Hysteria' },
  { x: 323.8, y: 472.5, item: 'Essence of Horror' },
  { x: 262.4, y: 540, item: 'Essence of Delirium' },
  { x: 323.8, y: 540, item: 'Essence of Insanity' },
  { x: 262.4, y: 607.5, item: 'Essence of the Abyss' },
  { x: 323.8, y: 607.5, item: 'Essence of the Breach' },
  ...[270, 337.5].flatMap((y) => [262.4, 323.8].map((x) => ({ x, y })))
]

/** Uma runa em três níveis: Lesser, normal e Greater. */
const runes = (x: number, y: number, name: string): TabSlot[] => [
  { x, y, item: `Lesser ${name} Rune` },
  { x: x + 61, y, item: `${name} Rune` },
  { x: x + 121.5, y, item: `Greater ${name} Rune` }
]

/** Primeira sub-aba dos Aprimoramentos, a partir da Lesser Desert Rune. Conferida com os ícones do poe.ninja. */
export const RUNE_TAB: TabSlot[] = [
  ...[
    ['Desert', 'Glacial', 'Storm'],
    ['Iron', 'Body', 'Mind'],
    ['Rebirth', 'Inspiration', 'Stone'],
    ['Robust', 'Adept', 'Resolve']
  ].flatMap((names, row) => names.flatMap((name, i) => runes([0, 209, 419][i], row * 67.5, name))),
  ...runes(105, 270, 'Ward'),
  ...runes(314, 270, 'Charging'),
  ...[
    ['Greater Rune of Leadership', 'Greater Rune of Tithing', 'Greater Rune of Alacrity', 'Greater Rune of Nobility', '', '',
      "Farrul's Rune of the Hunt", "Thane Myrk's Rune of Summer", "Lady Hestra's Rune of Winter"],
    ["Thane Leld's Rune of Spring", "Fenumus' Rune of Agony", "Thane Girt's Rune of Wildness", "Hedgewitch Assandra's Rune of Wisdom",
      "Saqawal's Rune of the Sky", "The Greatwolf's Rune of Willpower", "Craiceann's Rune of Recovery", "Craiceann's Rune of Warding",
      "Countess Seske's Rune of Archery"],
    ["Saqawal's Rune of Erosion", "Saqawal's Rune of Memory", "The Greatwolf's Rune of Claws", "Courtesan Mannan's Rune of Cruelty",
      "Thane Grannell's Rune of Mastery", "Fenumus' Rune of Spinning", "Fenumus' Rune of Draining", "Farrul's Rune of Grace",
      "Farrul's Rune of the Chase"]
  ].flatMap((names, row) => names.flatMap((item, i) => (item ? [{ x: i * 67.5, y: 351 + row * 67.5, item }] : [])))
]

/** Presságios na fileira de baixo da aba do Abismo. */
const ABYSS_OMENS = [
  'Omen of Abyssal Echoes', 'Omen of the Sovereign', 'Omen of the Liege', 'Omen of the Blackblooded', 'Omen of Putrefaction',
  'Omen of Light', 'Omen of Sinistral Necromancy', 'Omen of Dextral Necromancy'
]

/**
 * Aba do Abismo, com x a partir do primeiro presságio e y a partir do convite, no alto. Os nomes foram conferidos com os
 * ícones do poe.ninja, inclusive nos espaços vazios; o da Preserved Vertebrae, que ele não lista, com o do poe2db.
 */
export const ABYSS_TAB: TabSlot[] = [
  { x: 231, y: 0, item: "Kulemak's Invitation" },
  { x: 231, y: 101, item: 'Preserved Cranium' },
  { x: 165, y: 167, item: 'Gnawed Jawbone' },
  { x: 231, y: 167, item: 'Preserved Jawbone' },
  { x: 297, y: 167, item: 'Ancient Jawbone' },
  { x: 132, y: 233, item: 'Gnawed Collarbone' },
  { x: 198, y: 233, item: 'Preserved Collarbone' },
  { x: 264.5, y: 233, item: 'Ancient Collarbone' },
  { x: 331, y: 233, item: 'Altered Collarbone' },
  { x: 165, y: 299, item: 'Gnawed Rib' },
  { x: 231, y: 299, item: 'Preserved Rib' },
  { x: 297, y: 299, item: 'Ancient Rib' },
  { x: 231, y: 366, item: 'Preserved Vertebrae' },
  ...ABYSS_OMENS.map((item, i) => ({ x: i * 66.2, y: 464, item }))
]

const EXPEDITION_ALLOYS = [
  'Runic Alloy', 'Adaptive Alloy', 'Protective Alloy', 'Expansive Alloy', 'Swift Alloy', 'Cyclonic Alloy', 'Prismatic Alloy'
]
const EXPEDITION_RARE_ALLOYS = [
  'Mystic Alloy', 'Sovereign Alloy', 'Celestial Alloy', 'Transcendent Alloy', "The Runebinder's Alloy", "The Runefather's Alloy"
]
const across = (x: number, y: number, items: string[]): TabSlot[] => items.map((item, i) => ({ x: x + i * 67.5, y, item }))

/**
 * Aba da Expedição, com x a partir da primeira liga e y a partir do Expedition Logbook, no alto. Os nomes foram
 * conferidos com os ícones do poe.ninja, inclusive nos espaços vazios.
 */
export const EXPEDITION_TAB: TabSlot[] = [
  ...across(67.5, 0, ['Expedition Logbook', "Medved's Saga", "Vorana's Saga", "Uhtred's Saga", "Olroth's Saga"]),
  { x: 116, y: 95, item: 'Shattered Triskelion', size: 106 },
  { x: 236, y: 95, item: 'The Triskelion Reforged', size: 106 },
  ...across(101.25, 223, ['Verisium', 'Exceptional Verisium']),
  { x: 303.75, y: 223, item: 'Liquid Verisium' },
  ...across(101.25, 290.5, [
    "Medved's Crest of the Circle", "Vorana's Crest of the Scythe", "Uhtred's Crest of the Chalice", "Olroth's Crest of the Sun"
  ]),
  ...across(0, 364.5, EXPEDITION_ALLOYS),
  ...across(33.75, 432, EXPEDITION_RARE_ALLOYS),
  ...across(101.25, 506, ['Blazing Flux', 'Chilling Flux', 'Crackling Flux', 'Void Flux'])
]

const DELIRIUM_LEFT = [['Diluted Liquid Ire', 'Diluted Liquid Guilt', 'Diluted Liquid Greed'], ['Liquid Paranoia', 'Liquid Envy']]
const DELIRIUM_RIGHT = [
  ['Liquid Disgust', 'Liquid Despair', 'Concentrated Liquid Fear'],
  ['Concentrated Liquid Suffering', 'Concentrated Liquid Isolation']
]
const POTENT = ['Potent Liquid Melancholy', 'Potent Liquid Ferocity', 'Potent Liquid Contempt']
const ancient = (items: string[]): string[] => items.map((i) => `Ancient ${i}`)
/** Três líquidos em cima e dois embaixo, de cada lado da aba. */
const liquids = (y: number, name: (items: string[]) => string[]): TabSlot[] =>
  [DELIRIUM_LEFT, DELIRIUM_RIGHT].flatMap(([top, bottom], side) => [
    ...across(side * 310.5, y, name(top)),
    ...across(side * 310.5 + 33.75, y + 67, name(bottom))
  ])

/**
 * Aba do Delirium, com x a partir do primeiro líquido e y a partir do Simulacrum Splinter, no alto. Os nomes foram
 * conferidos com os ícones do poe.ninja, inclusive nos espaços vazios. Os três do meio aceitam qualquer item.
 */
export const DELIRIUM_TAB: TabSlot[] = [
  { x: 183, y: 0, item: 'Simulacrum Splinter' },
  { x: 264, y: 0, item: 'Simulacrum' },
  { x: 222.75, y: 67.25, item: "Raven's Reflection" },
  ...liquids(142.4, (items) => items),
  ...[179, 246.5, 314].map((y) => ({ x: 222.75, y, bevel: true })),
  ...liquids(294.1, ancient),
  ...POTENT.map((item, i) => ({ x: 13.5 + i * 69.25, y: 449.2, item })),
  ...ancient(POTENT).map((item, i) => ({ x: 290 + i * 69.25, y: 449.2, item }))
]

/** Presságios da aba do Ritual em volta da moeda ou essência que cada grupo melhora. */
const omens = (x: number, y: number, names: string[]): TabSlot[] =>
  names.map((name, i) => ({ x: x + i * 60.75, y, item: `Omen of ${name}` }))

/**
 * Aba do Ritual, com x a partir do Omen of Sinistral Exaltation e y a partir do An Audience with the King, no alto. Os
 * nomes foram conferidos com os ícones do poe.ninja, inclusive nos espaços vazios. Os que ele não lista (Homogenising
 * Coronation, Homogenising Exaltation e Chaotic Effectiveness) vêm do grupo em que estão e da lista do poe2db.
 */
export const RITUAL_TAB: TabSlot[] = [
  { x: 95, y: 0, item: 'An Audience with the King' },
  { x: 170, y: 0, item: 'Head of the King', width: 106 },
  { x: 297, y: 0, item: 'Call of the Shadows' },
  ...omens(95, 101, ['Homogenising Coronation']),
  ...omens(240, 101, ['Gambling', 'Bartering']),
  ...omens(0, 189, ['Sinistral Exaltation', 'Dextral Exaltation', 'Greater Exaltation']),
  ...omens(209.5, 189, ['Sinistral Erasure', 'Dextral Erasure', 'Whittling']),
  ...omens(31, 250, ['Homogenising Exaltation', 'Catalysing Exaltation']),
  ...omens(209.5, 250, ['Chaotic Rarity', 'Chaotic Quantity', 'Chaotic Monsters', 'Chaotic Effectiveness']),
  ...omens(17, 337, ['Sinistral Annulment', 'Dextral Annulment']),
  ...omens(165.75, 337, ['Chance', 'the Ancients']),
  ...omens(314, 337, ['the Blessed', 'Sanctification']),
  ...omens(17, 425, ['Dextral Crystallisation', 'Sinistral Crystallisation']),
  ...omens(0, 526, ['Resurgence', 'Amelioration', 'Refreshment']),
  ...omens(209.5, 526, ['the Hunt', 'Answered Prayers', 'Secret Compartments', 'Reinforcements'])
]

export interface TabLayout {
  /** Uma das telas de dentro da aba: o total é só dela. */
  sub?: boolean
  slots: TabSlot[]
  /** Tamanho dos números em relação aos espaços: o jogo encolhe algumas abas, mas não os números. */
  text: number
  /** Vão livre da aba, onde cabe o total sem cobrir nenhum espaço. */
  total: Rect
  /** O vão é baixo: o total sai em uma linha, com os avisos embaixo. */
  compact?: boolean
}

export const TABS = {
  // Entre o espaço grande e o pergaminho.
  currency: { slots: CURRENCY_TAB, text: 1, total: { x: 346, y: 288, width: 186, height: 98 } },
  // Embaixo da última linha da direita.
  essence: { slots: ESSENCE_TAB, text: 1 / 0.9, total: { x: 396, y: 606, width: 248, height: 50 }, compact: true },
  // No alto, à esquerda do convite.
  abyss: { slots: ABYSS_TAB, text: 1, total: { x: -10, y: 5, width: 200, height: 98 } },
  // À direita do Verisium e dos brasões.
  expedition: { slots: EXPEDITION_TAB, text: 1, total: { x: 369, y: 219, width: 164, height: 98 } },
  // No alto, à esquerda do Simulacrum Splinter.
  delirium: { slots: DELIRIUM_TAB, text: 1, total: { x: -10, y: 20, width: 180, height: 98 } },
  // Embaixo dos presságios de anulação, à direita dos de essência.
  ritual: { slots: RITUAL_TAB, text: 1, total: { x: 170, y: 408, width: 200, height: 98 } },
  // Aprimoramentos: fora da aba, à direita do botão Melhorar. Dentro dela não há vão que caiba os avisos.
  rune: { sub: true, slots: RUNE_TAB, text: 1, total: { x: 372, y: 565, width: 236, height: 50 }, compact: true },
  ancient: { sub: true, slots: ANCIENT_TAB, text: 1, total: { x: 371, y: 565, width: 236, height: 50 }, compact: true },
  soulCore: { sub: true, slots: SOUL_CORE_TAB, text: 1, total: { x: 337, y: 555, width: 236, height: 50 }, compact: true },
  idol: { sub: true, slots: IDOL_TAB, text: 1, total: { x: 337, y: 542, width: 236, height: 50 }, compact: true },
  special: { sub: true, slots: SPECIAL_TAB, text: 1, total: { x: 202, y: 552, width: 236, height: 50 }, compact: true }
} satisfies Record<string, TabLayout>

export type TabKind = keyof typeof TABS

export interface TabFit {
  kind: TabKind
  /** Canto do primeiro espaço no print, em pixels. */
  x: number
  y: number
  /** Pixels do print por unidade. */
  scale: number
  matched: number
}

/** Azul-marinho que o jogo põe atrás dos itens: só existe em espaço ocupado. */
function navyMask(img: Img): Uint8Array {
  const { data, width, height } = img
  const [r, b] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const out = new Uint8Array(width * height)
  for (let i = 0, o = 0; i < out.length; i++, o += 4) {
    const m = Math.max(data[o + r], data[o + 1])
    const blue = data[o + b]
    if (m < 26 && blue < 70 && blue - m >= 12) out[i] = 1
  }
  return out
}

/** Retângulos das manchas de azul-marinho mais ou menos quadradas. */
function navySquares(mask: Uint8Array, width: number, height: number): Rect[] {
  const seen = new Uint8Array(mask.length)
  const stack: number[] = []
  const out: Rect[] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    let x0 = width
    let x1 = 0
    let y0 = height
    let y1 = 0
    seen[start] = 1
    stack.push(start)
    const visit = (p: number): void => {
      if (mask[p] && !seen[p]) {
        seen[p] = 1
        stack.push(p)
      }
    }
    while (stack.length) {
      const p = stack.pop()!
      const x = p % width
      const y = (p - x) / width
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0) visit(p - 1)
      if (x < width - 1) visit(p + 1)
      if (y > 0) visit(p - width)
      if (y < height - 1) visit(p + width)
    }
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    if (w >= 28 && h >= 28 && Math.abs(w - h) <= Math.max(2, 0.05 * w)) out.push({ x: x0, y: y0, width: w, height: h })
  }
  return out
}

/** Largura da área das abas e quanto dela olhar em volta de um encaixe, em unidades. */
const TAB_WIDTH = 650
/** Com estas pilhas nos lugares certos, a posição e a escala saem delas mesmas. */
const MIN_PAIRS = 4
/** Parte dos espaços que a descrição de um item pode encobrir; acima disso, as molduras não são as desta aba. */
const MAX_HIDDEN = 0.5
/** Com poucas pilhas, são as molduras dos espaços vazios que dizem qual é a aba: quase todas têm que aparecer. */
const MAX_HIDDEN_SPARSE = 0.15

/** Um encaixe possível, com o que decide entre dois deles. */
interface Candidate {
  fit: TabFit
  hidden: number
}

/** Quantos encaixes vale a pena conferir pelos ícones. */
const MAX_FITS = 6

/** O encaixe mais provável de `findStashTabs`. */
export function findStashTab(img: Img, uiScale?: number): TabFit | null {
  return findStashTabs(img, uiScale)[0] ?? null
}

/**
 * Procura no print as abas de desenho conhecido, da mais para a menos provável. Vazio nas outras: abas especiais têm
 * espaços do mesmo tamanho e distância, e um encaixe parcial cobraria um item pelo preço de outro. Pelo mesmo motivo,
 * poucas pilhas podem caber em mais de um lugar da mesma aba: quem chama confere os ícones com `tabHasItems`.
 *
 * `uiScale` é a altura da tela dividida por 1080. Com ela, abas com menos de quatro pilhas também são achadas.
 */
export function findStashTabs(img: Img, uiScale?: number): TabFit[] {
  const squares = navySquares(navyMask(img), img.width, img.height)
  const kinds = Object.keys(TABS) as TabKind[]
  const full = kinds.flatMap((kind) => fitTab(img, squares, kind))
  const sparse = uiScale ? kinds.flatMap((kind) => fitSparse(img, squares, kind, uiScale)) : []
  const out: TabFit[] = []
  for (const { fit } of [...full.sort(byScore), ...sparse.sort(byScore)]) {
    const near = 5 * fit.scale
    if (!out.some((o) => o.kind === fit.kind && Math.abs(o.x - fit.x) < near && Math.abs(o.y - fit.y) < near)) out.push(fit)
  }
  return out.slice(0, MAX_FITS)
}

/** Pilha no lugar conta a favor; moldura que devia estar ali e não está, contra. */
const scoreOf = (c: Candidate): number => c.fit.matched - c.hidden
const visible = (c: Candidate): number => TABS[c.fit.kind].slots.length - c.hidden
const byScore = (a: Candidate, b: Candidate): number => scoreOf(b) - scoreOf(a) || visible(b) - visible(a)

/** Quantos espaços não têm moldura à vista; null quando passa de `max`. */
function countHidden(img: Img, fit: TabFit, max: number): number | null {
  let hidden = 0
  for (const s of TABS[fit.kind].slots) {
    if (stateOf(img, fit, s) === 'hidden' && ++hidden > max) return null
  }
  return hidden
}

/** Em volta, inclusive à esquerda do primeiro espaço, quase todo quadrado azul tem que cair num espaço conhecido. */
function shareInside(same: Rect[], pairs: Pair[], at: { x: number; y: number; scale: number }): number {
  const reach = TAB_WIDTH * at.scale
  const inside = same.filter((s) => Math.abs(s.x - at.x) <= reach && Math.abs(s.y - at.y) <= reach).length
  return pairs.length / Math.max(1, inside)
}

function fitTab(img: Img, squares: Rect[], kind: TabKind): Candidate[] {
  const { slots } = TABS[kind]
  // Muitos pares levam ao mesmo encaixe, e conferir as molduras é a parte demorada.
  const checked = new Map<string, Candidate | null>()
  let best = 0
  for (const scale of new Set(squares.map((s) => (s.width + s.height) / 2 / SLOT))) {
    const same = squares.filter((s) => Math.abs((s.width + s.height) / 2 / SLOT / scale - 1) < 0.05)
    if (same.length < MIN_PAIRS) continue
    const tol = 3 * scale
    const near = nearestSquare(img, same, tol)
    for (const a of same) {
      for (const slot of slots) {
        const ox = a.x - slot.x * scale
        const oy = a.y - slot.y * scale
        const pairs = pairUp(slots, near, ox, oy, scale)
        if (pairs.length < MIN_PAIRS || pairs.length < best) continue
        const at = refine(pairs) ?? { x: ox, y: oy, scale }
        if (shareInside(same, pairs, at) < 0.8) continue
        const key = `${Math.round(at.x)},${Math.round(at.y)},${at.scale.toFixed(2)},${pairs.length}`
        if (checked.has(key)) continue
        const fit: TabFit = { kind, ...at, matched: pairs.length }
        const hidden = countHidden(img, fit, MAX_HIDDEN * slots.length)
        const found = hidden === null ? null : { fit, hidden }
        checked.set(key, found)
        if (found) best = Math.max(best, scoreOf(found))
      }
    }
  }
  return [...checked.values()].filter((c) => c !== null)
}

/** Aba com poucas pilhas: a escala vem da tela, e cada pilha é testada em cada espaço. */
function fitSparse(img: Img, squares: Rect[], kind: TabKind, uiScale: number): Candidate[] {
  const { slots, text } = TABS[kind]
  const scale = uiScale / text
  const side = SLOT * scale
  // Alinha pelo centro: a moldura dourada come um pouco do azul de cada lado.
  const same = squares
    .filter((s) => Math.abs((s.width + s.height) / 2 / side - 1) < 0.08)
    .map((s) => ({ x: s.x + (s.width - side) / 2, y: s.y + (s.height - side) / 2, width: side, height: side }))
  const near = nearestSquare(img, same, 3 * scale)
  const out: Candidate[] = []
  for (const a of same) {
    for (const slot of slots) {
      const at = { x: a.x - slot.x * scale, y: a.y - slot.y * scale, scale }
      const pairs = pairUp(slots, near, at.x, at.y, scale)
      if (shareInside(same, pairs, at) < 0.8) continue
      const fit: TabFit = { kind, ...at, matched: pairs.length }
      const hidden = countHidden(img, fit, MAX_HIDDEN_SPARSE * slots.length)
      if (hidden !== null) out.push({ fit, hidden })
    }
  }
  return out
}

type Pair = { s: Rect; slot: TabSlot }

type Near = (x: number, y: number) => Rect | undefined

/** Quadrado com o canto a até `tol` de um ponto, sem percorrer a lista: esta busca se repete milhões de vezes. */
function nearestSquare(img: Img, squares: Rect[], tol: number): Near {
  // Casas do tamanho da tolerância toda: o canto procurado só pode estar na casa do ponto ou nas vizinhas.
  const cell = 2 * tol
  const cols = Math.ceil(img.width / cell) + 3
  const rows = Math.ceil(img.height / cell) + 3
  const at = new Int16Array(cols * rows)
  squares.forEach((s, i) => (at[(Math.floor(s.y / cell) + 1) * cols + Math.floor(s.x / cell) + 1] ||= i + 1))
  return (x, y) => {
    const col = Math.floor((x - tol) / cell) + 1
    const row = Math.floor((y - tol) / cell) + 1
    if (col < 0 || row < 0 || col + 1 >= cols || row + 1 >= rows) return undefined
    for (let k = 0; k < 4; k++) {
      const s = squares[at[(row + (k >> 1)) * cols + col + (k & 1)] - 1]
      if (s && Math.abs(s.x - x) <= tol && Math.abs(s.y - y) <= tol) return s
    }
    return undefined
  }
}

function pairUp(slots: TabSlot[], near: Near, ox: number, oy: number, scale: number): Pair[] {
  const out: Pair[] = []
  for (const slot of slots) {
    const s = near(ox + slot.x * scale, oy + slot.y * scale)
    if (s) out.push({ s, slot })
  }
  return out
}

/** Ajuste por mínimos quadrados: a escala sai da distância entre os espaços, não do tamanho deles. */
function refine(pairs: Pair[]): { x: number; y: number; scale: number } | null {
  const mean = (f: (p: Pair) => number): number => pairs.reduce((t, p) => t + f(p), 0) / pairs.length
  const mx = mean((p) => p.slot.x)
  const my = mean((p) => p.slot.y)
  const px = mean((p) => p.s.x)
  const py = mean((p) => p.s.y)
  let num = 0
  let den = 0
  for (const { s, slot } of pairs) {
    num += (slot.x - mx) * (s.x - px) + (slot.y - my) * (s.y - py)
    den += (slot.x - mx) ** 2 + (slot.y - my) ** 2
  }
  if (den < 1000) return null
  const scale = num / den
  return { x: px - mx * scale, y: py - my * scale, scale }
}

export function slotRect(fit: TabFit, slot: TabSlot): Rect {
  const side = (slot.size ?? SLOT) * fit.scale
  return { x: fit.x + slot.x * fit.scale, y: fit.y + slot.y * fit.scale, width: slot.width ? slot.width * fit.scale : side, height: side }
}

/** Quantidade da pilha neste espaço, no tamanho de número da aba. */
export function readSlotCount(img: Img, fit: TabFit, slot: TabSlot): CountRead {
  const { x, y } = slotRect(fit, slot)
  // O número tem o mesmo tamanho também nos espaços grandes.
  const side = SLOT * fit.scale * TABS[fit.kind].text
  return readCount(countPatch(img, { x, y, width: side, height: side }))
}

export type SlotState = 'filled' | 'empty' | 'hidden'

/** O que há neste espaço da aba. */
export const stateOf = (img: Img, fit: TabFit, slot: TabSlot): SlotState =>
  slotState(img, slotRect(fit, slot), fit.scale, slot.bevel)

/** Brilho que só o desenho de um item de verdade alcança. */
const LIT = 110

/**
 * Ocupado = tem o azul-marinho nos cantos (vazio fica marrom ou preto) ou um desenho aceso: o brilho
 * das essências Perfect cobre o azul, e o desenho apagado do espaço vazio nunca passa de 65.
 * Escondido = fora do print, ou a moldura não aparece dos quatro lados (a descrição de um item
 * por cima, por exemplo): não dá para dizer se tem algo ali.
 * `unit` = pixels do print por unidade; só não sai do próprio espaço quando ele é maior que os comuns.
 * `bevel` = espaço com chanfro: o escuro que contrasta com a moldura fica mais para dentro.
 */
export function slotState(img: Img, r: Rect, unit = r.width / SLOT, bevel = false): SlotState {
  const [wide, tall] = [r.width / unit, r.height / unit]
  const m = 5 * unit
  if (r.x < m || r.y < m || r.x + r.width + m > img.width || r.y + r.height + m > img.height) return 'hidden'

  /**
   * Brilho médio de uma linha paralela a um dos lados, `d` unidades para fora da borda. Sem o azul, que só o
   * fundo do espaço tem: em resoluções menores ele quase igualava as molduras mais escuras.
   */
  const line = (edge: number, d: number): number => {
    let sum = 0
    let n = 0
    for (let k = 8; k < (edge < 2 ? wide : tall) - 8; k++, n++) {
      const [u, v] = edge === 0 ? [k, -d] : edge === 1 ? [k, tall - 1 + d] : edge === 2 ? [-d, k] : [wide - 1 + d, k]
      sum += redGreen(img, r.x + u * unit, r.y + v * unit)
    }
    return sum / n
  }
  for (let s = 0; s < 4; s++) {
    const frame = Math.max(...[1, 1.5, 2, 2.5, 3, 3.5, 4].map((d) => line(s, d)))
    if (frame - Math.min(line(s, 0), line(s, 1), bevel ? line(s, -6) : 255) < 10) return 'hidden'
  }

  const [ri, bi] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const edge = 0.09 * r.height
  let blue = 0
  let n = 0
  for (let y = Math.ceil(r.y + 1); y < r.y + r.height - 1; y++) {
    for (let x = Math.ceil(r.x + 1); x < r.x + r.width - 1; x++) {
      const border = x < r.x + edge || x > r.x + r.width - edge || y < r.y + edge || y > r.y + r.height - edge
      if (!border) continue
      const o = (y * img.width + x) * 4
      n++
      if (img.data[o + bi] - Math.max(img.data[o + ri], img.data[o + 1]) >= 10) blue++
    }
  }
  if (blue / n > 0.3) return 'filled'
  let lit = 0
  let all = 0
  for (let y = Math.ceil(r.y + edge); y < r.y + r.height - edge; y++) {
    for (let x = Math.ceil(r.x + edge); x < r.x + r.width - edge; x++, all++) {
      const o = (y * img.width + x) * 4
      if (Math.max(img.data[o], img.data[o + 1], img.data[o + 2]) > LIT) lit++
    }
  }
  return lit / all > 0.1 ? 'filled' : 'empty'
}

// ---- Quantidade ----

/** Pixels por unidade no recorte onde os números são lidos. */
export const DPU = 2
export const COUNT_AREA = { width: 50, height: 20 }

/** Recorte do canto do número, em tamanho padrão. Usa o canal mais escuro: só o branco fica claro. */
export function countPatch(img: Img, slot: Rect): Float32Array {
  const w = COUNT_AREA.width * DPU
  const h = COUNT_AREA.height * DPU
  const unit = slot.width / SLOT
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = sample(img, slot.x + ((x + 0.5) / DPU) * unit - 0.5, slot.y + ((y + 0.5) / DPU) * unit - 0.5)
      out[y * w + x] = Math.min(r, g, b)
    }
  }
  return out
}

/** Cor no ponto (bilinear). */
export function sample(img: Img, x: number, y: number): [number, number, number] {
  const cx = Math.min(Math.max(x, 0), img.width - 1)
  const cy = Math.min(Math.max(y, 0), img.height - 1)
  const x0 = Math.floor(cx)
  const y0 = Math.floor(cy)
  const x1 = Math.min(x0 + 1, img.width - 1)
  const y1 = Math.min(y0 + 1, img.height - 1)
  const fx = cx - x0
  const fy = cy - y0
  const at = (px: number, py: number, c: number): number => img.data[(py * img.width + px) * 4 + c]
  const ch = (c: number): number =>
    (at(x0, y0, c) * (1 - fx) + at(x1, y0, c) * fx) * (1 - fy) + (at(x0, y1, c) * (1 - fx) + at(x1, y1, c) * fx) * fy
  return img.order === 'rgba' ? [ch(0), ch(1), ch(2)] : [ch(2), ch(1), ch(0)]
}

/** O maior entre vermelho e verde de `sample`, para a conferência das molduras, que é quase todo o tempo da busca. */
function redGreen({ data, width, height, order }: Img, x: number, y: number): number {
  const cx = Math.min(Math.max(x, 0), width - 1)
  const cy = Math.min(Math.max(y, 0), height - 1)
  const x0 = Math.floor(cx)
  const y0 = Math.floor(cy)
  const fx = cx - x0
  const fy = cy - y0
  const a = (y0 * width + x0) * 4
  const right = x0 + 1 < width ? 4 : 0
  const down = y0 + 1 < height ? width * 4 : 0
  const ch = (c: number): number =>
    (data[a + c] * (1 - fx) + data[a + right + c] * fx) * (1 - fy) + (data[a + down + c] * (1 - fx) + data[a + down + right + c] * fx) * fy
  return Math.max(ch(order === 'rgba' ? 0 : 2), ch(1))
}

/** Numeral branco no canto de baixo dos orbes melhorados, em unidades do espaço. */
const TIER = { x0: 30, x1: 51.5, y0: 37.5, y1: 44.5 }

/** 1 = sem numeral, 2 = "II" (Greater), 3 = "III" (Perfect); null = não deu para ter certeza. */
export function readTier(img: Img, slot: Rect): 1 | 2 | 3 | null {
  const unit = slot.width / SLOT
  const step = 0.5
  /** Pior ponto da coluna `u`, com folga de 1 unidade na altura. */
  const column = (u: number): number => {
    let best = 0
    for (const dy of [-1, -0.5, 0, 0.5, 1]) {
      let worst = 255
      for (let v = TIER.y0; v <= TIER.y1 && worst > best; v += step) {
        worst = Math.min(worst, ...sample(img, slot.x + u * unit, slot.y + (v + dy) * unit))
      }
      best = Math.max(best, worst)
    }
    return best
  }
  let bars = 0
  let width = 0
  for (let u = TIER.x0; u <= TIER.x1; u += step) {
    if (column(u) >= 120) {
      width += step
      continue
    }
    if (width > 5) return null
    if (width >= 1) bars++
    width = 0
  }
  return bars === 0 ? 1 : bars === 2 || bars === 3 ? bars : null
}

export interface CountRead {
  value: number | null
  /** O jogo mostra as pilhas enormes em milhares ("36K"): o valor é aproximado. */
  approx?: boolean
  /** Parecença do pior algarismo com o modelo (0 a 1). */
  score: number
  /** Distância do pior algarismo para o segundo colocado. */
  margin: number
  /** Nada no canto tem o brilho de um algarismo: não há número ali, só o desenho do item. */
  blank?: boolean
}

/** Abaixo disso o número é tratado como não lido, nunca como 1. */
const MIN_SCORE = 0.8
const MIN_MARGIN = 0.05
/** Depois do último algarismo não pode sobrar nada parecido com outro. */
const MAX_TAIL = 0.7
/** Os algarismos são quase brancos; um graveto do ícone com a forma de um 1 não chega perto disto. */
const MIN_INK = 110
/** O primeiro algarismo de uma pilha à vista nunca fica abaixo de 195; o desenho de um item sem número chegou a 166. */
const FIRST_INK = 180
/** O K multiplica a pilha por mil: só vale bem desenhado e com tudo encostado (um vão pode ser uma vírgula). */
const MIN_THOUSANDS = 0.87
const MAX_GAP = 5

/** Lê o número branco com contorno preto do canto da pilha, algarismo por algarismo. */
export function readCount(patch: Float32Array, glyphs: Glyph[] = GLYPHS): CountRead {
  const fail = (score = 0, margin = 0): CountRead => ({ value: null, score, margin })
  let digits = ''
  let score = 1
  let margin = 1
  // O número começa sempre no mesmo canto; os seguintes, logo depois do anterior.
  let from = 2 * DPU
  let to = 7 * DPU
  let row: number | null = null
  let end: number | null = null
  let gap = 0
  let thousands = false
  for (;;) {
    const hit = bestGlyph(patch, glyphs, from, to, row)
    if (!digits) {
      if (!hit || hit.score < MIN_SCORE) return { ...fail(hit?.score), blank: !hit || inkOf(patch, hit) < FIRST_INK }
    } else if (!hit || hit.score < MIN_SCORE || inkOf(patch, hit) < MIN_INK) {
      if (hit && hit.score > MAX_TAIL && inkOf(patch, hit) >= MIN_INK) return fail(hit.score)
      break
    }
    if (thousands || digits.length >= 5) return fail()
    if (end !== null) gap = Math.max(gap, hit.x - end)
    end = hit.x + hit.glyph.width
    if (hit.glyph.digit === 'K') {
      if (!digits || hit.score < MIN_THOUSANDS || gap > MAX_GAP) return fail(hit.score)
      thousands = true
    } else digits += hit.glyph.digit
    score = Math.min(score, hit.score)
    margin = Math.min(margin, hit.margin)
    row = hit.y
    from = hit.x + hit.glyph.width - 3
    to = from + 8
  }
  if (margin < MIN_MARGIN || digits.startsWith('0')) return fail(score, margin)
  const value = parseInt(digits, 10)
  return thousands ? { value: value * 1000, approx: true, score, margin } : { value, score, margin }
}

interface Hit {
  glyph: Glyph
  /** Coluna e linha da tinta do algarismo. */
  x: number
  y: number
  score: number
  margin: number
}

/** Brilho médio do print onde o algarismo teria tinta. */
function inkOf(patch: Float32Array, { glyph: g, x, y }: Hit): number {
  let sum = 0
  let n = 0
  for (let i = 0; i < g.pixels.length; i++) {
    if (g.pixels[i] < 200) continue
    const gx = i % g.cols
    sum += patch[(g.top + y + (i - gx) / g.cols) * COUNT_AREA.width * DPU + x - g.pad + gx]
    n++
  }
  return sum / n
}

function bestGlyph(patch: Float32Array, glyphs: Glyph[], from: number, to: number, row: number | null): Hit | null {
  const hits: Hit[] = []
  for (const glyph of glyphs) {
    let best: Hit | null = null
    const [y0, y1] = row === null ? [-3, 3] : [row - 1, row + 1]
    for (let y = y0; y <= y1; y++) {
      for (let x = from; x <= to; x++) {
        const score = similarityAt(patch, glyph, x, y)
        if (!best || score > best.score) best = { glyph, x, y, score, margin: 0 }
      }
    }
    if (best) hits.push(best)
  }
  hits.sort((a, b) => b.score - a.score)
  const top = hits[0]
  if (!top) return null
  const rival = hits.find((h) => h.glyph.digit !== top.glyph.digit)
  return { ...top, margin: top.score - (rival?.score ?? 0) }
}

/** Correlação só na tinta e no contorno do algarismo; o ícone em volta não conta. */
function similarityAt(patch: Float32Array, g: Glyph, x: number, y: number): number {
  const w = COUNT_AREA.width * DPU
  const h = COUNT_AREA.height * DPU
  const left = x - g.pad
  if (left < 0 || left + g.cols > w) return -1
  let n = 0
  let sa = 0
  let sb = 0
  let saa = 0
  let sbb = 0
  let sab = 0
  for (let gy = 0; gy < g.rows; gy++) {
    const py = g.top + y + gy
    for (let gx = 0; gx < g.cols; gx++) {
      const i = gy * g.cols + gx
      if (!g.mask[i]) continue
      if (py < 0 || py >= h) return -1
      const a = patch[py * w + left + gx]
      const b = g.pixels[i]
      n++
      sa += a
      sb += b
      saa += a * a
      sbb += b * b
      sab += a * b
    }
  }
  const va = saa - (sa * sa) / n
  const vb = sbb - (sb * sb) / n
  if (va < n * 400 || vb <= 0) return 0
  return (sab - (sa * sb) / n) / Math.sqrt(va * vb)
}
