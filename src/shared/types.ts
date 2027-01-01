import type { UpgradeResult, UpgradeSearch } from './upgrade'
import type { AdjustData, AdjustResult, AdjustSearch, AdjustStart } from './adjust'
import type { ReleaseNote, UpdateSnooze } from './changelog'
import type { FilterSettings, FilterState } from './lootFilter'
import type { MapAction } from './mapBatch'
import type { MapLog } from './mapSession'
import type { QuickSettings } from './quick'
import type { RingSettings, RingView } from './ring'

/** Um item com preço, já normalizado a partir das respostas do poe.ninja. */
export interface PriceEntry {
  /** Id estável do poe.ninja (ex.: "divine", "the-adorned"). */
  id: string
  name: string
  /** Categoria do poe.ninja (ex.: "Currency", "Runes", "UniqueWeapons"). */
  category: string
  /** URL do ícone (base para o reconhecimento de imagem da fase 3). */
  icon?: string
  /** Valor de 1 unidade em Exalted Orbs. */
  exalted: number
  /** Valor de 1 unidade em Divine Orbs. */
  divine: number
  /** Quantidade de anúncios ou volume, quando o poe.ninja informa. */
  volume?: number
  /** Para únicos: variação (ex.: número de links) quando existir. */
  variant?: string
}

export interface League {
  id: string
  name: string
}

/** O "JSON único" do plano: tudo que o overlay precisa para precificar. */
export interface PriceSnapshot {
  version: 1
  league: League
  fetchedAt: string
  /** Quantos Exalted vale 1 Divine nesta coleta. */
  divineInExalted: number
  items: PriceEntry[]
  /** Categorias que falharam nesta coleta (o resto continua valendo). */
  failedCategories: string[]
}

export interface Settings {
  /** "auto" usa a liga atual (primeira da lista do poe.ninja). */
  league: string
  /** Minutos entre atualizações automáticas (mínimo 30). */
  refreshMinutes: number
  /** Contato opcional enviado no User-Agent, como o poe.ninja pede. */
  contact: string
  /** Abre junto com o Windows, direto na bandeja. */
  openAtLogin: boolean
  /** Letra do atalho de preço (Ctrl + letra). */
  priceKey: string
  /** Letra do atalho que começa e encerra um mapa (Ctrl + Shift + letra). */
  mapKey: string
  /** Atalho que esconde os preços na hora, além do Esc; vazio, sem atalho. */
  hideKey: string
  /** Segundos que a etiqueta de preço fica na tela. */
  popupSeconds: number
  /** Mostra a seção de crafting no Ctrl + letra; vem desligada, e assim não faz as buscas dela. */
  showCraft: boolean
  /** Comandos de chat, buscas no baú e páginas do item, cada um com seu atalho. */
  quick: QuickSettings
  /** Anéis com o alcance das habilidades. */
  ring: RingSettings
  /** Filtro de itens do jogo. */
  filter: FilterSettings
  /** Aviso de versão nova que o jogador adiou. */
  updateSnooze?: UpdateSnooze
}

/** Abas da janela do app, na ordem em que aparecem. */
export const TABS = ['prices', 'commands', 'quick', 'ring', 'maps', 'filter', 'settings'] as const
export type TabId = (typeof TABS)[number]

export type UpdateState =
  | { state: 'idle' }
  | { state: 'disabled'; reason: string }
  | { state: 'checking' }
  | { state: 'none'; checkedAt: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string; notes: ReleaseNote[] }
  | { state: 'error'; message: string }

export type PriceStatus =
  | { state: 'idle' }
  | { state: 'updating'; done: number; total: number }
  | { state: 'error'; message: string; at: string }

export interface PriceState {
  snapshot: PriceSnapshot | null
  status: PriceStatus
  /** Ligas disponíveis na última consulta. */
  leagues: League[]
  /** true quando o snapshot veio do disco e a internet falhou. */
  offline: boolean
  nextRefreshAt: string | null
}

/** Resultado de uma busca no site de trade (em Exalted). */
export type TradeResult =
  | { kind: 'searching' }
  | {
      kind: 'listings'
      total: number
      min: number | null
      median: number | null
      suggested: number | null
      url: string
      /** Os anúncios mais baratos, um por vendedor. */
      rows?: ListingRow[]
      /** Com o que o preço foi comparado; ausente em gemas e itens brancos (mesma base ou mesmo nível). */
      compared?: Comparison
    }
  | { kind: 'wait'; seconds: number }
  | { kind: 'error'; message: string }

/** Um anúncio do trade. */
export interface ListingRow {
  amount: number
  /** Moeda como o jogador a chama: "ex", "div", "caos" ou o nome dela. */
  currency: string
  /** null quando a moeda não tem cotação. */
  exalted: number | null
  /** Quando foi anunciado (ISO). */
  indexed?: string
}

export interface Comparison {
  /** equal = iguais ou melhores; near = um pouco abaixo do seu; wide = os mesmos mods, bem mais fracos; part = parte dos mods sorteados de um único; loose = só parte do que ele tem. */
  basis: 'equal' | 'near' | 'wide' | 'part' | 'loose'
  /** Qual das comparações do item (stepsFor) deu o preço. */
  step: number
  features: import('./itemFeatures').Feature[]
  /** Quantos atributos fracos contaram, com folga no mínimo. */
  weak: number
  /** Os iguais ou melhores, quando foram poucos para dar o preço: é o teto do que dá para pedir. */
  better?: { total: number; min: number | null }
  /** Quando a base muda o preço: os anúncios iguais ou melhores com ela, e se foram eles que deram o preço. */
  base?: { name: string; total: number; min: number | null; used: boolean }
  /** Ids dos atributos que saíram porque o trade recusou a busca com todos. */
  dropped?: string[]
  /** Mods do item que o app não reconheceu e ficaram fora da busca. */
  unread: number
}

export interface PopupData {
  result: import('./priceCheck').PriceCheckResult
  fetchedAt: string | null
  /** Nome em inglês quando o item veio do cliente em português. */
  englishName?: string
  trade?: TradeResult
  /** Raros e mágicos: se compensa fazer crafting. Chega depois do preço. */
  craft?: import('./craft').CraftSection
  /** Letra do atalho, para lembrar da janela ajustável. */
  adjustKey?: string
  /** A etiqueta está acima do mouse (preenchido pela janela). */
  above?: boolean
  rates: import('./money').Rates
}

/** Etiqueta de preço desenhada ao lado de uma linha da tela do jogo. */
export interface ScreenLabel {
  x: number
  y: number
  height: number
  name: string
  price: string
  /** "×3 = 1.2 ex" quando a linha tem quantidade maior que 1. */
  total?: string
  /** Preço total em Exalted, para destacar a melhor opção. */
  exalted: number
  quantity: number
  /** Gema cujo preço ainda não foi buscado no trade. */
  pending?: boolean
  best?: boolean
}

/** Baú, inventário ou janela de recompensa: valor de cada item e o total, em coordenadas da tela. */
export interface StashView {
  stacks: { x: number; y: number; width: number; height: number; text: string; ok: boolean; best?: boolean; fontSize?: number }[]
  summary?: StashSummary
}

export interface StashSummary {
  title: string
  /** Caixa baixa e larga, para caber embaixo da grade. */
  compact?: boolean
  /** Linha de aviso que não é problema de leitura. */
  note?: string
  /** Onde desenhar o total. */
  area: { x: number; y: number; width: number; height: number }
  total?: string
  /** O mesmo total em Exalted, quando ele aparece em outra moeda. */
  exalted?: string
  /** O que ficou fora da soma; vazio = total completo. */
  missing: string[]
}

export interface ScreenOverlayData {
  labels: ScreenLabel[]
  views?: StashView[]
  /** Área lida, para a mensagem de "lendo…" ou "nada reconhecido". */
  region?: { x: number; y: number; width: number; height: number }
  status?: string
}

export interface OverlayApi {
  /** O menu da bandeja pediu uma aba específica. */
  onOpenTab(cb: (tab: TabId) => void): () => void
  getMaps(): Promise<MapLog>
  /** Cria, muda ou apaga lotes e mapas. */
  changeMaps(action: MapAction): Promise<MapLog>
  onMaps(cb: (log: MapLog) => void): () => void
  onScreen(cb: (data: ScreenOverlayData) => void): () => void
  onRing(cb: (view: RingView) => void): () => void
  /** Fecha o ajuste do anel; null desiste das mudanças. */
  endRing(ring: RingSettings | null): Promise<void>
  /** As configurações mudaram fora desta janela. */
  onSettings(cb: (settings: Settings) => void): () => void
  version(): Promise<string>
  checkUpdates(): Promise<UpdateState>
  installUpdate(): Promise<void>
  getUpdateState(): Promise<UpdateState>
  onUpdate(cb: (state: UpdateState) => void): () => void
  /** Ctrl+Alt+letra: um item para ajustar a busca. */
  onAdjust(cb: (data: AdjustData) => void): () => void
  /** Busca feita ao abrir a janela: a mesma do Ctrl+letra. */
  startAdjusted(id: number): Promise<AdjustStart>
  searchAdjusted(search: AdjustSearch): Promise<AdjustResult>
  searchUpgrade(search: UpgradeSearch): Promise<UpgradeResult>
  /** Abre no navegador a última busca de cada modo da janela. */
  openAdjustSite(mode: 'price' | 'upgrade'): Promise<void>
  closeAdjust(): Promise<void>
  getFilter(): Promise<FilterState>
  /** Grava o filtro na pasta do jogo. */
  createFilter(): Promise<FilterState>
  openFilterFolder(): Promise<void>
  onFilter(cb: (state: FilterState) => void): () => void
  onPopup(cb: (data: PopupData) => void): () => void
  getState(): Promise<PriceState>
  refresh(): Promise<PriceState>
  /** Nomes em português pelo nome em inglês normalizado (normKey); null enquanto não carregam. */
  getNames(): Promise<Record<string, string> | null>
  onNames(cb: (names: Record<string, string>) => void): () => void
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  onState(cb: (state: PriceState) => void): () => void
}
