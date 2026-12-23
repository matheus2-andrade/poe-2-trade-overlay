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
  gemLevel?: number
  /** Qualidade da gema, em %. */
  gemQuality?: number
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
const CORRUPTED = /^(Corrupted|Corrompid[oa])$/
const LEVEL_LABEL = /^(Level|Nível):\s*(\d+)/
const QUALITY_LABEL = /^(Quality|Qualidade):\s*\+?(\d+)/
const SUPERIOR = /^(Superior |Superiores? )/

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

  // Itens com qualidade às vezes vêm como "Superior X".
  if (rarity !== 'Unique' && rarity !== 'Rare') name = name.replace(SUPERIOR, '')

  const lang = lines[rarityIdx].startsWith('Raridade') ? 'pt' : 'en'
  const headerEnd = lines.findIndex((l, i) => i > rarityIdx && SEP.test(l))
  // Mantém os separadores (como '--------'): na cópia detalhada eles fecham o bloco de cada cabeçalho.
  const body = headerEnd < 0 ? [] : lines.slice(headerEnd + 1).filter(Boolean).map((l) => (SEP.test(l) ? '--------' : l))

  const hasLocalMods = body.some((l) =>
    /^(Physical Damage|Dano Físico|Armour|Armadura|Evasion Rating|Evasão|Energy Shield|Escudo de Energia|Chance to Block|Chance de Bloqueio)\b/i.test(l)
  )

  return { itemClass, rarity, name, baseType, stackSize, corrupted, gemLevel, gemQuality, hasLocalMods, lang, lines: body }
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
