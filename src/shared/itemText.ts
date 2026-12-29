/**
 * Lê o texto que o PoE2 coloca na área de transferência com Ctrl+C sobre um item.
 * Exemplo:
 *   Item Class: Stackable Currency
 *   Rarity: Currency
 *   Divine Orb
 *   --------
 *   Stack Size: 3/20
 */
export type Rarity = 'Normal' | 'Magic' | 'Rare' | 'Unique' | 'Currency' | 'Gem' | 'Other'

export interface ParsedItem {
  itemClass: string
  rarity: Rarity
  /** Nome do item (para únicos e raros, o nome próprio; senão, a base). */
  name: string
  /** Base do item, quando é diferente do nome (únicos, raros). */
  baseType?: string
  stackSize: number
  corrupted: boolean
  /** Cópia feita com o Espelho de Kalandra: não pode mais ser modificada. */
  mirrored?: boolean
  sanctified?: boolean
  gemLevel?: number
  /** Qualidade da gema, em %. */
  gemQuality?: number
  /** Qualidade de arma ou armadura, em %. */
  quality?: number
  unidentified?: boolean
  itemLevel?: number
  /** Soquetes de runa. */
  sockets?: number
  /** Só nas tábuas (Precursor Tablets): em quantos mapas ainda dá para usar. */
  uses?: number
  /** Dano médio por golpe e ataques por segundo. */
  weapon?: { physical: number; other: number; speed: number }
  defences?: { ar?: number; ev?: number; es?: number }
  /** Arma ou armadura (tem dano físico, armadura, evasão ou escudo de energia): mods locais. */
  hasLocalMods: boolean
  /** Língua dos rótulos do cliente. */
  lang: 'en' | 'pt'
  /** Linhas depois do cabeçalho (propriedades e mods); separadores viram '--------'. */
  lines: string[]
}

const SEP = /^-{4,}$/

/* O cliente pode estar em inglês ou em português (com nomes de itens em inglês,
 * que é o caso do Matheus). Os rótulos aceitam as duas línguas. */
const RARITY_LABEL = /^(Rarity|Raridade):\s*(.+)$/
const STACK_LABEL = /^(Stack Size|Tamanho d[ao] [Pp]ilha|Tamanho de [Pp]ilha):\s*(.+)$/
const CORRUPTED = /^(Corrupted|Twice Corrupted|Corrompid[oa]( Duas Vezes)?)$/i
const MIRRORED = /^(Mirrored|Espelhad[oa])$/
const SANCTIFIED = /^(Sanctified|Santificad[oa])$/
const LEVEL_LABEL = /^(Level|Nível):\s*(\d+)/
const ITEM_LEVEL_LABEL = /^(Item Level|Nível do Item):\s*(\d+)/
const QUALITY_LABEL = /^(Quality|Qualidade)[^:]*:\s*\+?(\d+)/
/** "Sem Identificação (Nível 3)": o nível aparece em alguns itens do fim do jogo. */
const UNIDENTIFIED = /^(Unidentified|Sem Identificação|Não Identificad[oa])(\s*\((Tier|Nível)\s*\d+\))?$/i
const SOCKETS_LABEL = /^(Sockets|Soquetes?|Encaixes?|Engastes?)[^:]*:\s*((?:[A-Z]\s*)+)$/
/** "10 uses remaining", "Restam 10 utilizações", "Resta 1 utilização". */
const USES = /(\d+) uses? remaining|Restam? (\d+) utiliza/i
const DAMAGE_LABEL = /^(Dano [^:]+|[^:]+ Damage):\s*(\d.*)$/
const SPEED_LABEL = /^(Attacks per Second|Ataques por Segundo):\s*(\d+(?:[.,]\d+)?)/
const DEFENCE_LABELS: ['ar' | 'ev' | 'es', RegExp][] = [
  ['ar', /^(?:Armour|Armadura):\s*([\d.,]+)/],
  ['ev', /^(?:Evasion Rating|Evasion|Evasão):\s*([\d.,]+)/],
  ['es', /^(?:Energy Shield|Escudo de Energia):\s*([\d.,]+)/i]
]
/** Arma ou armadura. Os dois-pontos importam: em português, "Armadura aumentada em 15%" é um mod, que amuletos, anéis e joias também têm. */
const OWN_PROPERTY =
  /^(Physical Damage|Dano Físico|Attacks per Second|Ataques por Segundo|Armour|Armadura|Evasion Rating|Evasão|Energy Shield|Escudo de Energia|Chance to Block|Block Chance|Chance de Bloqueio)(\s*\([^)]*\))?:/i
/** Qualidade ou soquete a mais no nome da base: antes dela em inglês, depois em português. */
const SUPERIOR = /^(Superior|Exceptional) | (Superior(es)?|Excepciona(l|is))$/

export function parseItemText(text: string): ParsedItem | null {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim())
  // A linha de raridade vem logo depois da classe do item ("Item Class:" / "Classe do Item:").
  const rarityIdx = lines.findIndex((l, i) => i > 0 && RARITY_LABEL.test(l) && lines[i - 1].includes(':'))
  if (rarityIdx < 0) return null
  const classLine = lines[rarityIdx - 1]
  const itemClass = classLine.slice(classLine.indexOf(':') + 1).trim()
  const rarity = toRarity(RARITY_LABEL.exec(lines[rarityIdx])![2].trim())

  // Bloco do cabeçalho: linhas até o primeiro separador.
  const header: string[] = []
  for (let i = rarityIdx + 1; i < lines.length && !SEP.test(lines[i]); i++) if (lines[i]) header.push(lines[i])
  if (!header.length) return null

  let name = header[0]
  // Itens mágicos e normais trazem o nome numa linha só.
  const baseType: string | undefined = header.length > 1 ? header[1] : undefined

  const stack = lines.map((l) => STACK_LABEL.exec(l)).find(Boolean)
  const stackSize = stack ? parseInt(stack[2].replace(/[.,\s]/g, '').split('/')[0], 10) || 1 : 1
  const corrupted = lines.some((l) => CORRUPTED.test(l))
  const level = rarity === 'Gem' ? lines.map((l) => LEVEL_LABEL.exec(l)).find(Boolean) : undefined
  const gemLevel = level ? parseInt(level[2], 10) : undefined
  const quality = rarity === 'Gem' ? lines.map((l) => QUALITY_LABEL.exec(l)).find(Boolean) : undefined
  const gemQuality = quality ? parseInt(quality[2], 10) : undefined

  // Só em equipamento: há moedas e runas com nome próprio parecido.
  if (rarity === 'Normal' || rarity === 'Magic') name = name.replace(SUPERIOR, '')

  const lang = lines[rarityIdx].startsWith('Raridade') ? 'pt' : 'en'
  const headerEnd = lines.findIndex((l, i) => i > rarityIdx && SEP.test(l))
  // Mantém os separadores (como '--------'): na cópia detalhada eles fecham o bloco de cada cabeçalho.
  const body = headerEnd < 0 ? [] : lines.slice(headerEnd + 1).filter(Boolean).map((l) => (SEP.test(l) ? '--------' : l))

  const hasLocalMods = body.some((l) => OWN_PROPERTY.test(l))

  return {
    itemClass,
    rarity,
    name,
    baseType,
    stackSize,
    corrupted,
    mirrored: lines.some((l) => MIRRORED.test(l)) || undefined,
    sanctified: lines.some((l) => SANCTIFIED.test(l)) || undefined,
    gemLevel,
    gemQuality,
    ...(rarity === 'Gem' ? {} : equipment(body)),
    hasLocalMods,
    lang,
    lines: body
  }
}

/** Propriedades de arma e armadura que pesam no preço. */
function equipment(body: string[]): Pick<ParsedItem, 'quality' | 'unidentified' | 'itemLevel' | 'sockets' | 'uses' | 'weapon' | 'defences'> {
  const first = (re: RegExp): RegExpExecArray | undefined => body.map((l) => re.exec(l)).find((m) => m !== null) ?? undefined
  const quality = first(QUALITY_LABEL)
  const sockets = first(SOCKETS_LABEL)
  const itemLevel = first(ITEM_LEVEL_LABEL)
  const speed = first(SPEED_LABEL)
  const uses = first(USES)
  let physical = 0
  let other = 0
  for (const l of body) {
    const m = DAMAGE_LABEL.exec(l)
    if (!m) continue
    // Uma linha pode ter vários tipos: "Dano Elemental: 10-20 (augmented), 4-221 (augmented)".
    const avg = [...m[2].matchAll(/(\d+)\s*[-–]\s*(\d+)/g)].reduce((t, r) => t + (Number(r[1]) + Number(r[2])) / 2, 0)
    if (/physical|físico/i.test(m[1])) physical += avg
    else other += avg
  }
  const defences: NonNullable<ParsedItem['defences']> = {}
  for (const [k, re] of DEFENCE_LABELS) {
    const m = first(re)
    if (m) defences[k] = parseInt(m[1].replace(/[.,]/g, ''), 10)
  }
  return {
    quality: quality ? parseInt(quality[2], 10) : undefined,
    itemLevel: itemLevel ? parseInt(itemLevel[2], 10) : undefined,
    unidentified: body.some((l) => UNIDENTIFIED.test(l)) || undefined,
    sockets: sockets ? sockets[2].replace(/\s/g, '').length : undefined,
    uses: uses ? parseInt(uses[1] ?? uses[2], 10) : undefined,
    weapon: speed && physical + other > 0 ? { physical, other, speed: parseFloat(speed[2].replace(',', '.')) } : undefined,
    defences: Object.keys(defences).length ? defences : undefined
  }
}

function toRarity(r: string): Rarity {
  const pt: Record<string, Rarity> = { Mágico: 'Magic', Mágica: 'Magic', Raro: 'Rare', Rara: 'Rare', Único: 'Unique', Única: 'Unique', Moeda: 'Currency', Gema: 'Gem' }
  if (pt[r]) return pt[r]
  switch (r) {
    case 'Normal':
    case 'Magic':
    case 'Rare':
    case 'Unique':
    case 'Currency':
    case 'Gem':
      return r
    default:
      return 'Other'
  }
}

/** Estado do item que a busca não separa, mas quem compra percebe. */
export function stateNote(item: Pick<ParsedItem, 'mirrored' | 'sanctified'>): string | null {
  if (item.mirrored) return 'Item espelhado: não pode mais ser modificado, e a busca inclui itens que podem.'
  if (item.sanctified) return 'Item santificado: não pode mais ser modificado, e a busca inclui itens que podem.'
  return null
}
