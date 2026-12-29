/* Atalhos que poupam digitação: comandos de chat, buscas no baú e páginas do item sob o mouse.
 * Regra da GGG para macros (https://www.pathofexile.com/developer/docs): só com tecla apertada pelo jogador, cada uma
 * com uma função fixa e uma única ação no jogo. Por isso não há sequência de comandos nem envio por tempo ou evento. */
import { tradeCategory } from './itemFeatures'
import type { ParsedItem } from './itemText'

export interface ChatCommand {
  text: string
  /** "F5", "Ctrl+Alt+H"… ou vazio, sem atalho. */
  hotkey: string
}

export interface StashSearch {
  name: string
  text: string
  hotkey: string
}

/** O que fazer com o item sob o mouse. */
export const ITEM_ACTIONS = {
  same: 'Procurar no baú itens iguais a este',
  poe2db: 'Abrir o item no poe2db',
  wiki: 'Abrir o item na wiki'
} as const
export type ItemAction = keyof typeof ITEM_ACTIONS

/** Os anéis que mostram o alcance das habilidades: só desenha na tela, não envia nada ao jogo. */
export const RING_ACTIONS = {
  toggle: { title: 'Mostrar ou esconder o alcance das habilidades', description: 'Desenha um anel no chão em volta do personagem para cada habilidade ligada na aba Alcance.' },
  adjust: {
    title: 'Ajustar o tamanho dos anéis de alcance',
    description: 'Tira um print e abre o ajuste sobre ele. Aperte com o círculo de Presença do jogo aparecendo: segure Alt e passe o mouse na palavra Presença, na descrição de um item.'
  }
} as const
export type RingAction = keyof typeof RING_ACTIONS

export interface QuickSettings {
  chat: ChatCommand[]
  searches: StashSearch[]
  item: Record<ItemAction, string>
  ring: Record<RingAction, string>
}

export type QuickAction = { kind: 'chat'; text: string } | { kind: 'search'; text: string } | { kind: 'item'; action: ItemAction } | { kind: 'ring'; action: RingAction }

export const DEFAULT_QUICK: QuickSettings = {
  chat: [
    { text: '/hideout', hotkey: 'F5' },
    { text: '/exit', hotkey: '' },
    { text: '/remaining', hotkey: '' },
    { text: '/kills', hotkey: '' },
    { text: '/deaths', hotkey: '' },
    { text: '/reset_xp', hotkey: '' }
  ],
  searches: [],
  item: { same: 'Ctrl+Alt+F', poe2db: 'Ctrl+Alt+B', wiki: '' },
  // O ajuste tem Alt porque o círculo de Presença só aparece com Alt apertado.
  ring: { toggle: 'F6', adjust: 'Alt+F6' }
}

/** Limite do campo de busca do jogo. */
export const MAX_SEARCH = 250
const MAX_CHAT = 200
const MAX_ENTRIES = 40

// ---- Atalhos ----

const MODIFIERS = ['Ctrl', 'Shift', 'Alt'] as const

/** Nome da barra de espaço, como aparece na tela. */
export const SPACE = 'Espaço'

/**
 * Escreve o atalho sempre do mesmo jeito. null: o app não aceita (letra solta digitaria no jogo; Shift+letra também).
 * `single`: aceita também tecla solta e espaço, para o atalho que só esconde os preços e não faz nada no jogo.
 */
export function normalizeHotkey(text: string, single = false): string | null {
  const parts = text.split('+').map((p) => p.trim())
  const key = parts.pop()!.toUpperCase()
  const mods = MODIFIERS.filter((m) => parts.some((p) => p.toLowerCase() === m.toLowerCase()))
  if (mods.length !== parts.length) return null
  if (single && (key === 'SPACE' || key === SPACE.toUpperCase())) return [...mods, SPACE].join('+')
  const fn = /^F([1-9]|1[0-2])$/.test(key)
  if (!fn && !(/^[A-Z0-9]$/.test(key) && (single || mods.includes('Ctrl') || mods.includes('Alt')))) return null
  return [...mods, key].join('+')
}

interface KeyPress {
  code: string
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** O atalho apertado na tela de configuração (code do navegador: "KeyH", "Digit1", "F5"). */
export function hotkeyFromPress(e: KeyPress, single = false): string | null {
  const key = e.code.replace(/^(Key|Digit)/, '')
  return normalizeHotkey([...(e.ctrlKey ? ['Ctrl'] : []), ...(e.shiftKey ? ['Shift'] : []), ...(e.altKey ? ['Alt'] : []), key].join('+'), single)
}

/** Do jogo, do Windows ou usados pelo app para falar com o jogo. */
const RESERVED = new Set(['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+F', 'Ctrl+Alt+C', 'Alt+F4', 'Ctrl+F4'])

type Letters = { priceKey: string; mapKey: string; hideKey?: string }

/** Quem já usa o atalho, em palavras; null se está livre. */
export function hotkeyOwner(hotkey: string, letters: Letters, quick?: QuickSettings): string | null {
  if (RESERVED.has(hotkey)) return 'o jogo ou o Windows'
  const { priceKey: p, mapKey: m } = letters
  if ([`Ctrl+${p}`, `Ctrl+Alt+${p}`, `Ctrl+Shift+${p}`].includes(hotkey)) return 'os preços'
  if (hotkey === `Ctrl+Shift+${m}`) return 'o começo e o fim de mapa'
  if (hotkey === letters.hideKey) return 'esconder os preços'
  if (!quick) return null
  const chat = quick.chat.find((c) => c.hotkey === hotkey)
  if (chat) return chat.text || 'outro comando'
  const search = quick.searches.find((s) => s.hotkey === hotkey)
  if (search) return `a busca "${search.name || search.text}"`
  const item = (Object.keys(ITEM_ACTIONS) as ItemAction[]).find((a) => quick.item[a] === hotkey)
  if (item) return `"${ITEM_ACTIONS[item]}"`
  const ring = (Object.keys(RING_ACTIONS) as RingAction[]).find((a) => quick.ring[a] === hotkey)
  return ring ? `"${RING_ACTIONS[ring].title}"` : null
}

/** O atalho de esconder os preços, se for válido e ninguém mais usar. */
export function sanitizeHideKey(value: unknown, letters: Letters, quick: QuickSettings): string {
  const key = typeof value === 'string' && value ? normalizeHotkey(value, true) : null
  return key && !hotkeyOwner(key, letters, quick) ? key : ''
}

/** O que cada atalho faz. */
export function quickActions(quick: QuickSettings): Map<string, QuickAction> {
  const out = new Map<string, QuickAction>()
  const add = (hotkey: string, action: QuickAction): void => {
    if (hotkey && !out.has(hotkey)) out.set(hotkey, action)
  }
  for (const c of quick.chat) if (c.text) add(c.hotkey, { kind: 'chat', text: c.text })
  for (const s of quick.searches) if (s.text) add(s.hotkey, { kind: 'search', text: s.text })
  for (const a of Object.keys(ITEM_ACTIONS) as ItemAction[]) add(quick.item[a], { kind: 'item', action: a })
  for (const a of Object.keys(RING_ACTIONS) as RingAction[]) add(quick.ring[a], { kind: 'ring', action: a })
  return out
}

/** Uma linha só: uma quebra no meio enviaria duas mensagens. */
const oneLine = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
        .trim()
        .slice(0, max)
    : ''

/** Arruma o que veio do arquivo ou da tela. Atalho repetido ou reservado fica só com o primeiro dono. */
export function sanitizeQuick(value: unknown, letters: Letters): QuickSettings {
  const v = (value && typeof value === 'object' ? value : DEFAULT_QUICK) as Partial<QuickSettings>
  const taken = new Set<string>()
  const hotkey = (h: unknown): string => {
    const key = typeof h === 'string' && h ? normalizeHotkey(h) : null
    if (!key || taken.has(key) || hotkeyOwner(key, letters)) return ''
    taken.add(key)
    return key
  }
  const list = <T>(x: T[] | undefined, fallback: T[]): Partial<T>[] => (Array.isArray(x) ? x : fallback).filter((e) => e && typeof e === 'object').slice(0, MAX_ENTRIES)
  const item: Partial<Record<ItemAction, string>> = v.item && typeof v.item === 'object' ? v.item : DEFAULT_QUICK.item
  const ring: Partial<Record<RingAction, string>> = v.ring && typeof v.ring === 'object' ? v.ring : DEFAULT_QUICK.ring
  return {
    chat: list(v.chat, DEFAULT_QUICK.chat).map((c) => ({ text: oneLine(c.text, MAX_CHAT), hotkey: hotkey(c.hotkey) })),
    searches: list(v.searches, DEFAULT_QUICK.searches).map((s) => ({ name: oneLine(s.name, 60), text: oneLine(s.text, MAX_SEARCH), hotkey: hotkey(s.hotkey) })),
    item: { same: hotkey(item.same), poe2db: hotkey(item.poe2db), wiki: hotkey(item.wiki) },
    // Por último: quem já usava estas teclas em outro atalho continua com ele.
    ring: { toggle: hotkey(ring.toggle), adjust: hotkey(ring.adjust) }
  }
}

// ---- Item sob o mouse ----

/** Nome a procurar: o do próprio item; num raro ou mágico, a base, porque o nome é sorteado. */
const plainName = (item: ParsedItem, baseType?: string): string | undefined =>
  item.rarity === 'Rare' || item.rarity === 'Magic' ? (baseType ?? item.baseType) : item.name

/** Texto para a busca do baú, entre aspas para valer a frase inteira. */
export function sameItemSearch(item: ParsedItem, baseType?: string): string | null {
  const name = plainName(item, baseType)
  return name ? `"${name.replace(/"/g, '')}"`.slice(0, MAX_SEARCH) : null
}

/** Páginas do poe2db com os mods possíveis de cada categoria. */
export const POE2DB_PAGES: Record<string, string> = {
  'armour.helmet': 'Helmets',
  'armour.chest': 'Body_Armours',
  'armour.gloves': 'Gloves',
  'armour.boots': 'Boots',
  'armour.quiver': 'Quivers',
  'armour.focus': 'Foci',
  'armour.buckler': 'Bucklers',
  'accessory.amulet': 'Amulets',
  'accessory.belt': 'Belts',
  'accessory.ring': 'Rings',
  'weapon.crossbow': 'Crossbows',
  'weapon.bow': 'Bows',
  'weapon.wand': 'Wands',
  'weapon.sceptre': 'Sceptres',
  'weapon.warstaff': 'Quarterstaves',
  'weapon.staff': 'Staves',
  'weapon.spear': 'Spears',
  'weapon.flail': 'Flails',
  'weapon.onemace': 'One_Hand_Maces',
  'weapon.twomace': 'Two_Hand_Maces',
  'weapon.onesword': 'One_Hand_Swords',
  'weapon.twosword': 'Two_Hand_Swords',
  'weapon.oneaxe': 'One_Hand_Axes',
  'weapon.twoaxe': 'Two_Hand_Axes',
  'weapon.dagger': 'Daggers',
  'weapon.claw': 'Claws',
  'weapon.talisman': 'Talismans'
}
export const BY_ATTRIBUTE = new Set(['armour.helmet', 'armour.chest', 'armour.gloves', 'armour.boots'])

/** Endereço da página do item. Raros, mágicos e brancos: no poe2db, os mods que a peça pode ter. null: nome não reconhecido. */
export function itemPage(site: 'poe2db' | 'wiki', item: ParsedItem, english: (name: string) => string | undefined, baseType?: string): string | null {
  const local = plainName(item, baseType)
  const name = local && (item.lang === 'pt' ? (english(local) ?? null) : local)
  if (site === 'wiki') return name ? `https://www.poe2wiki.net/wiki/${encodeURIComponent(name.replace(/ /g, '_'))}` : null
  const category = item.rarity === 'Unique' ? undefined : tradeCategory(item.itemClass)
  const page = category && POE2DB_PAGES[category]
  if (page) {
    const d = item.defences ?? {}
    const suffix = BY_ATTRIBUTE.has(category) ? `${d.ar ? '_str' : ''}${d.ev ? '_dex' : ''}${d.es ? '_int' : ''}` : ''
    return `https://poe2db.tw/pt/${page}${suffix}#ModifiersCalc`
  }
  return name ? `https://poe2db.tw/pt/${encodeURIComponent(name.replace(/'/g, '').replace(/ /g, '_'))}` : null
}
