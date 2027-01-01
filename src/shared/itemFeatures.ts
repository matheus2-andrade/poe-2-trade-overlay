/* O que faz o preço de um único ou raro variar: rolagens, nível da habilidade concedida, corrupção, soquetes, DPS, defesas…
 * Cada característica vira um filtro do trade, para comparar só com itens equivalentes. */
import type { ParsedItem } from './itemText'
import type { MatchedMod } from './tradeData'

export interface Feature {
  /** Id do stat no trade, ou o filtro de equipamento (ev, dps, rune_sockets…) ou de tipo (ilvl, quality). */
  id: string
  kind: 'stat' | 'equipment' | 'type'
  /** Stats diferentes com o mesmo texto no jogo: a busca aceita qualquer um. */
  alternatives?: string[]
  label: string
  /** null: o mod não tem número, basta existir. */
  value: number | null
  /** Faixa possível da rolagem, quando o jogo mostra. */
  range?: [min: number, max: number]
  /** Um nível a menos já é outro item (nível de habilidade, velocidade de movimento, corrupção): nunca afrouxa. */
  exact?: boolean
  /** Quanto menor, melhor (requisitos, custo, dano recebido). */
  lowerBetter?: boolean
  /** Nunca pode ser o que falta na busca mais folgada. */
  required?: boolean
  /** Limites escolhidos pelo jogador, no lugar dos calculados. */
  limits?: { min?: number; max?: number }
  /** Pesa pouco no preço: fica fora da busca, mas é mostrado. */
  minor?: boolean
  /** Posto por cima do item (runa ou óleo) e trocável: só conta na comparação com itens iguais ou melhores. */
  addon?: boolean
}

const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const statNumber = (id: string): string => id.slice(id.indexOf('.') + 1)

/** Classe do item (inglês ou português, no plural) → categoria do trade. Sem correspondência, a busca usa a base. */
const CATEGORIES: [RegExp, string][] = [
  [/^(helmets?|elmos?|capacetes?)$/, 'armour.helmet'],
  [/^(body armours?|peitora(l|is)|armaduras? (de|do) (corpo|peito))$/, 'armour.chest'],
  [/^(gloves|luvas?)$/, 'armour.gloves'],
  [/^(boots|botas?)$/, 'armour.boots'],
  [/^(quivers?|aljavas?)$/, 'armour.quiver'],
  [/^(foci|focus(es)?|focos?)$/, 'armour.focus'],
  [/^(bucklers?|broque(l|is))$/, 'armour.buckler'],
  [/^((tower |crest )?shields?|targes?|tarjas?|escudos?.*)$/, 'armour.shield'],
  [/^(amulets?|amuletos?)$/, 'accessory.amulet'],
  [/^(belts?|cintos?)$/, 'accessory.belt'],
  [/^(rings?|ane(l|is))$/, 'accessory.ring'],
  [/^(crossbows?|bestas?)$/, 'weapon.crossbow'],
  [/^(bows?|arcos?)$/, 'weapon.bow'],
  [/^(wands?|varinhas?)$/, 'weapon.wand'],
  [/^(sceptres?|cetros?)$/, 'weapon.sceptre'],
  [/^(quarterstaves|quarterstaff|bastao|bastoes|bordao|bordoes)$/, 'weapon.warstaff'],
  [/^(staves|staff|cajados?)$/, 'weapon.staff'],
  [/^(spears?|lancas?)$/, 'weapon.spear'],
  [/^(flails?|manguais|mangual)$/, 'weapon.flail'],
  [/^(one hand(ed)? maces?|macas? de uma mao)$/, 'weapon.onemace'],
  [/^(two hand(ed)? maces?|macas? de duas maos)$/, 'weapon.twomace'],
  [/^(one hand(ed)? swords?|espadas? de uma mao)$/, 'weapon.onesword'],
  [/^(two hand(ed)? swords?|espadas? de duas maos)$/, 'weapon.twosword'],
  [/^(one hand(ed)? axes?|machados? de uma mao)$/, 'weapon.oneaxe'],
  [/^(two hand(ed)? axes?|machados? de duas maos)$/, 'weapon.twoaxe'],
  [/^(daggers?|adagas?)$/, 'weapon.dagger'],
  [/^(claws?|garras?)$/, 'weapon.claw'],
  [/^(talismans?|talismas?|talismaes)$/, 'weapon.talisman']
]

export const tradeCategory = (itemClass: string): string | undefined => {
  const c = fold(itemClass).trim()
  return CATEGORIES.find(([re]) => re.test(c))?.[1]
}

const LIFE = 'stat_3299347043'
const STR = 'stat_4080418644'
const ALL_ATTR = 'stat_1379411836'
const ALL_RES = 'stat_2901986750'
/** Mods que dão duas resistências de uma vez: o total do trade conta as duas. */
export const RES_PAIRS = {
  fireCold: 'stat_2915988346',
  coldLightning: 'stat_4277795662',
  fireLightning: 'stat_3441501978',
  fireChaos: 'stat_378817135',
  coldChaos: 'stat_3393628375',
  lightningChaos: 'stat_3465022881'
} as const
const R = RES_PAIRS
/** Mods que o trade soma num total ("pseudo"): vida de vários mods, resistências de qualquer elemento… */
const PSEUDO: { id: string; label: string; from: Record<string, number>; minor?: boolean; exact?: boolean }[] = [
  // Cada ponto de Força dá 2 de vida, e o total do trade conta isso.
  { id: 'pseudo.pseudo_total_life', label: 'Vida total', from: { [LIFE]: 1, [STR]: 2, [ALL_ATTR]: 2 } },
  {
    id: 'pseudo.pseudo_total_elemental_resistance',
    label: 'Resistência elemental total',
    from: { stat_3372524247: 1, stat_4220027924: 1, stat_1671376347: 1, [ALL_RES]: 3, [R.fireCold]: 2, [R.coldLightning]: 2, [R.fireLightning]: 2, [R.fireChaos]: 1, [R.coldChaos]: 1, [R.lightningChaos]: 1 }
  },
  { id: 'pseudo.pseudo_total_chaos_resistance', label: 'Resistência a caos', from: { stat_2923486259: 1, [R.fireChaos]: 1, [R.coldChaos]: 1, [R.lightningChaos]: 1 } },
  { id: 'pseudo.pseudo_increased_movement_speed', label: 'Velocidade de movimento', from: { stat_2250533757: 1 }, exact: true },
  { id: 'pseudo.pseudo_total_mana', label: 'Mana', from: { stat_1050105434: 1 }, minor: true },
  { id: 'pseudo.pseudo_total_attributes', label: 'Atributos', from: { [STR]: 1, stat_3261801346: 1, stat_328541901: 1, [ALL_ATTR]: 3 }, minor: true }
]

/** Já contados no DPS da arma: dano físico %, dano adicionado (físico, fogo, frio, raio, caos) e velocidade de ataque. */
export const IN_DPS = new Set(['stat_1509134228', 'stat_1940865751', 'stat_709508406', 'stat_1037193709', 'stat_3336890334', 'stat_2223678961', 'stat_210067635'])

/** Raramente mudam o preço de um raro. */
const MINOR =
  /precis|accuracy|campo de vis|light radius|atordoamento|stun|espinho|thorns|requisitos?|requirements|regenera..o de (vida|mana)|(life|mana) regeneration|roubado como|leech|por inimigo morto|per enemy killed|on kill|duracao .*em voce|duration on you|duration of .* on you/

/** Defesa % da própria peça, já contada na propriedade. */
const OWN_DEFENCE = /^\+?\d+% increased (armour|evasion|energy shield)|^(armadura|evasao|escudo de energia)(,? .*)? aumentad[oa]s? em/

/** "Aumentado" aqui é ruim. "Dano recebido recuperado como vida" é bom, por isso a exceção. */
const COSTLY = /requisitos?|requirements|custo|costs?\b|em voce|on you\b|dano recebido|damage taken/
const RELATIVE = /aumentad|reduzid|increased|reduced|\bmais\b|\bmenos\b|\bmore\b|\bless\b/
const RECOVER = /recuper|recoup|antes|before/

const lowerBetter = (text: string): boolean => {
  const t = fold(text)
  // A névoa do Delírio que demora mais a sumir é a boa.
  if (/dissip/.test(t) && /faster|slower|mais (rapid|lent|devagar)/.test(t)) return true
  // Precisar de menos inimigos para estar cercado ajuda quem usa esse bônus.
  if (/cercado|surrounded/.test(t) && /a menos|fewer/.test(t)) return true
  return COSTLY.test(t) && RELATIVE.test(t) && !RECOVER.test(t)
}

/** O trade não separa: a busca por um stat explícito também acha o mesmo stat profanado, fraturado ou criado. */
const searchId = (id: string): string => id.replace(/^(desecrated|fractured|crafted)\.(?=stat_)/, 'explicit.')

/** "+3 ao nível de…", "+1 projétil": cada unidade muda o preço. Porcentagens pequenas não entram aqui. */
const isStep = (m: MatchedMod): boolean => m.value !== null && Number.isInteger(m.value) && Math.abs(m.value) < 10 && !m.text.includes('%') && m.text.match(/\d+/g)?.length === 1

function fromMod(m: MatchedMod): Feature {
  return {
    id: m.group === 'desecrated' || m.group === 'fractured' || m.group === 'crafted' ? searchId(m.id) : m.id,
    kind: 'stat',
    alternatives: m.alternatives?.map(searchId),
    label: m.text,
    value: m.value,
    range: m.range,
    exact: m.group === 'skill' || m.group === 'enchant' || isStep(m),
    lowerBetter: !m.reduces && lowerBetter(m.text)
  }
}

/** Só valem para uma classe de personagem. */
const BONDED = /^(Bonded|Vinculad[oa]):/i
const isAddon = (m: MatchedMod): boolean => m.group === 'rune' || (m.group === 'enchant' && isVariant(m))
/** "Concede Afinidade…", "Atribui…": um mod escolhido entre muitos, com um id do trade para cada. */
export const isVariant = (m: Pick<MatchedMod, 'id'>): boolean => m.id.includes('|')

/** Quantos soquetes qualquer um consegue pôr nesta peça. */
const normalSockets = (item: ParsedItem): number =>
  /armour\.chest|weapon\.(two|warstaff|staff|bow|crossbow|talisman)/.test(tradeCategory(item.itemClass) ?? '') ? 2 : 1

/** Num item pronto, soquetes a mais só vêm de corrupção. */
function extraSockets(item: ParsedItem): Feature[] {
  const n = item.sockets ?? 0
  return item.corrupted && n > normalSockets(item) ? [{ id: 'rune_sockets', kind: 'equipment', label: `${n} soquetes`, value: n, exact: true }] : []
}

/** Uma tábua com 1 uso vale bem menos que a mesma com 10. */
const usesLeft = (item: ParsedItem): Feature[] =>
  item.uses ? [{ id: 'pseudo.pseudo_number_of_uses_remaining', kind: 'stat', label: 'Usos restantes', value: item.uses, exact: true, required: true }] : []

/** Único: cada rolagem do item, o nível da habilidade que ele concede e o que a corrupção trouxe. */
export function uniqueFeatures(item: ParsedItem, mods: MatchedMod[]): Feature[] {
  // Tábuas: os usos têm filtro próprio, e os mods sem número mudam de uma para outra (o bioma, o chefe).
  const tablet = !!item.uses
  const own = mods.filter((m) => !isAddon(m) && !(tablet && m.group === 'implicit') && (m.value !== null || tablet || isVariant(m)))
  // Rolagem fixa (30–30) é igual em todos, a não ser que a corrupção tenha mexido nela.
  const varies = own.filter((m) => !m.range || m.range[0] !== m.range[1] || m.value !== m.range[0])
  // Runa comum qualquer um troca; as que dão nível ou liberam mods custam caro.
  const addons = mods.filter((m) => isAddon(m) && !BONDED.test(m.text) && (m.value === null || isStep(m)))
  // Bioma ou chefe da tábua: nunca sai da busca.
  const read = (m: MatchedMod): Feature => (tablet && m.value === null ? { ...fromMod(m), exact: true } : fromMod(m))
  return [...usesLeft(item), ...varies.map(read), ...extraSockets(item), ...addons.map((m) => ({ ...fromMod(m), minor: true, addon: true }))]
}

const to20 = (value: number, quality: number): number => (quality >= 20 ? value : (value / (1 + quality / 100)) * 1.2)

/** Raro ou mágico: DPS, defesas, totais de vida e resistência, e os mods que sobram. */
export function rareFeatures(item: ParsedItem, mods: MatchedMod[]): Feature[] {
  const out: Feature[] = usesLeft(item)
  const category = tradeCategory(item.itemClass) ?? ''
  const q = item.quality ?? 0
  const equip = (id: string, label: string, value: number, minor = false): void => {
    out.push({ id, kind: 'equipment', label, value: Math.round(value * 10) / 10, minor })
  }

  const caster = /wand|sceptre|weapon\.staff/.test(category)
  const w = caster ? undefined : item.weapon
  if (w) {
    // O trade calcula com 20% de qualidade, que só aumenta o dano físico.
    const phys = to20(w.physical, q) * w.speed
    const total = phys + w.other * w.speed
    equip('dps', 'DPS', total)
    if (phys >= total * 0.7) equip('pdps', 'DPS físico', phys)
  }
  const d = item.defences ?? {}
  if (d.ar) equip('ar', 'Armadura', to20(d.ar, q))
  if (d.ev) equip('ev', 'Evasão', to20(d.ev, q))
  if (d.es) equip('es', 'Escudo de energia', to20(d.es, q))
  const hasDefence = !!(d.ar || d.ev || d.es)

  // Os totais do trade incluem implícitos e runas.
  const inPseudo = new Set<string>()
  for (const p of PSEUDO) {
    const parts = mods.filter((m) => m.value !== null && m.group !== 'skill' && p.from[statNumber(m.id)])
    for (const m of parts) inPseudo.add(statNumber(m.id))
    const value = parts.reduce((t, m) => t + m.value! * p.from[statNumber(m.id)], 0)
    if (value <= 0) continue
    // Vida que vem só da Força não é um atrativo.
    const minor = p.minor || (p.id.endsWith('life') && !parts.some((m) => statNumber(m.id) === LIFE))
    out.push({ id: p.id, kind: 'stat', label: p.label, value, exact: p.exact, minor })
  }

  for (const m of mods) {
    const n = statNumber(m.id)
    if (m.group === 'implicit' || BONDED.test(m.text) || inPseudo.has(n)) continue
    if (w && IN_DPS.has(n)) continue
    const accuracy = /precis|accuracy/i.test(m.text)
    if (hasDefence && ((m.local && !accuracy) || OWN_DEFENCE.test(fold(m.text)))) continue
    const f = fromMod(m)
    if (m.group === 'skill') {
      // O nível vem da base; o que importa é qual habilidade é.
      out.push({ ...f, value: null })
      continue
    }
    if (isAddon(m)) out.push({ ...f, exact: m.value === null || isStep(m), minor: true, addon: true })
    else out.push({ ...f, minor: MINOR.test(fold(m.text)) })
  }
  out.push(...extraSockets(item))
  // Só mods fracos: melhor comparar por eles do que por nada.
  if (out.some((f) => !f.minor)) return out
  const weak = out.some((f) => !f.addon)
  return out.map((f) => (weak && f.addon ? f : { ...f, minor: false, addon: undefined }))
}

/**
 * A base muda o preço? Sim, quando o implícito dela não entra em nenhum total: espírito do Amuleto Solar, raridade do Anel de Ouro, espaços de patuá…
 * A busca então começa pela mesma base, que sempre tem esse implícito e custa menos ao trade do que mais um filtro.
 */
export const baseCounts = (item: ParsedItem, mods: MatchedMod[], unreadImplicit = false): boolean =>
  (item.rarity === 'Rare' || item.rarity === 'Magic') &&
  !item.uses &&
  !!tradeCategory(item.itemClass) &&
  // Os que entram em totais são sempre reconhecidos: um implícito desconhecido é dos outros.
  (unreadImplicit || mods.some((m) => m.group === 'implicit' && !PSEUDO.some((p) => p.from[statNumber(m.id)])))

/** Acima disto o nível do item não libera mods melhores. */
const topItemLevel = (category: string): number => (/weapon\.(wand|staff)$/.test(category) ? 81 : 82)

/** Item branco: vale pelo que dá para criar nele, ou seja, nível do item, qualidade e soquetes acima do comum. */
export function baseFeatures(item: ParsedItem): Feature[] {
  const out: Feature[] = usesLeft(item)
  const category = tradeCategory(item.itemClass) ?? ''
  if (item.itemLevel) out.push({ id: 'ilvl', kind: 'type', label: 'Nível do item', value: Math.min(item.itemLevel, topItemLevel(category)) })
  // Até 20% de qualidade e o número normal de soquetes, qualquer um consegue com moedas baratas.
  if (item.quality) out.push({ id: 'quality', kind: 'type', label: 'Qualidade', value: item.quality, minor: item.quality <= 20 })
  if (item.sockets) out.push({ id: 'rune_sockets', kind: 'equipment', label: 'Soquetes', value: item.sockets, exact: true, minor: item.sockets <= normalSockets(item) })
  return out
}

/** Onde a rolagem está na faixa: 0 = pior, 1 = melhor (corrompido pode passar de 1). */
export function rollQuality(f: Feature): number | null {
  if (f.value === null || !f.range || f.range[0] === f.range[1]) return null
  const [a, b] = f.range
  const t = (f.value - Math.min(a, b)) / Math.abs(b - a)
  return f.lowerBetter ? 1 - t : t
}
