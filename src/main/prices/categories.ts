/**
 * Categorias da API de economia do PoE2 no poe.ninja (https://poe.ninja/docs/api).
 * "exchange" = itens do Currency Exchange; "stash" = itens únicos anunciados.
 */
export const EXCHANGE_TYPES = [
  'Currency',
  'Fragments',
  'Abyss',
  'UncutGems',
  'LineageSupportGems',
  'Essences',
  'SoulCores',
  'Idols',
  'Runes',
  'Ritual',
  'Expedition',
  'Delirium',
  'Breach',
  'Verisium',
  'Forgemarks'
] as const

export const STASH_TYPES = [
  'UniqueWeapons',
  'UniqueArmours',
  'UniqueAccessories',
  'UniqueFlasks',
  'UniqueCharms',
  'UniqueJewels',
  'UniqueSanctumRelics',
  'UniqueTablets',
  'PrecursorTablets'
] as const

export const NINJA_BASE = 'https://poe.ninja/poe2/api/economy'

export const leaguesUrl = (): string => `${NINJA_BASE}/leagues`

export const exchangeUrl = (league: string, type: string): string =>
  `${NINJA_BASE}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`

export const stashUrl = (league: string, type: string): string =>
  `${NINJA_BASE}/stash/current/item/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`
