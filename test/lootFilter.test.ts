import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LootFilter } from '../src/main/lootFilter'
import { buildFilter, DEFAULT_FILTER, FILTER_FILE, FILTER_MARK, HIDE_LEVELS, planFilter, readBase, sanitizeFilter, type FilterSettings } from '../src/shared/lootFilter'
import type { PriceEntry, PriceSnapshot } from '../src/shared/types'

const bases = join(__dirname, '../resources/filters')
const baseText = (level: string): string => readFileSync(join(bases, `${level}.filter`), 'utf8')
const soft = baseText('soft')

const item = (name: string, exalted: number, more: Partial<PriceEntry> = {}): PriceEntry => ({ id: name, name, category: 'Currency', exalted, divine: exalted / 300, volume: 100, ...more })
const snapshot = (...items: PriceEntry[]): PriceSnapshot => ({
  version: 1,
  league: { id: 'x', name: 'Liga' },
  fetchedAt: '2027-01-01T12:00:00Z',
  divineInExalted: 300,
  failedCategories: [],
  items: [item('Divine Orb', 300, { id: 'divine', volume: undefined }), item('Chaos Orb', 20, { id: 'chaos' }), item('Exalted Orb', 1, { id: 'exalted' }), ...items]
})
const plan = (...items: PriceEntry[]): ReturnType<typeof planFilter> => planFilter(snapshot(...items), readBase(soft))
const tier = (p: ReturnType<typeof planFilter>, id: string) => p.tiers.find((t) => t.id === id)!

/** A primeira regra que serve no item, como o jogo faz. Só olha nome e pilha. */
function firstRule(text: string, name: string, stack = 1): string | undefined {
  return text.split(/^(?=(?:Show|Hide)\b)/m).find((b) => {
    const names = /^\s+BaseType == (.+)$/m.exec(b)?.[1]
    const min = Number(/^\s+StackSize >= (\d+)/m.exec(b)?.[1] ?? 1)
    return /^(Show|Hide)/.test(b) && names?.includes(`"${name}"`) && stack >= min
  })
}

describe('faixas de preço', () => {
  it('separa por valor de agora, e a soma da pilha conta', () => {
    const p = plan(item('Orb of Annulment', 120), item('Vaal Orb', 4))
    expect(tier(p, 'div').items).toEqual(['Divine Orb'])
    expect(tier(p, 'high').items).toEqual(['Orb of Annulment'])
    expect(tier(p, 'caos').items).toEqual(['Chaos Orb'])
    expect(tier(p, 'caos').stacks).toContainEqual({ name: 'Vaal Orb', count: 5 })
    expect(tier(p, 'high').stacks).toContainEqual({ name: 'Vaal Orb', count: 30 })
    expect(tier(p, 'div').stacks).toContainEqual({ name: 'Orb of Annulment', count: 3 })
  })
  it('deixa de fora nome que o NeverSink não cita, preço sem troca e únicos', () => {
    const p = plan(item('Orbe Inventado', 900), item('Mirror of Kalandra', 9000, { volume: 0 }), item('Hinekora\'s Lock', 9000, { category: 'UniqueArmours' }))
    expect(tier(p, 'div').items).toEqual(['Divine Orb'])
  })
  it('tira o destaque do que o NeverSink elogia e hoje está barato, mas não mexe no que ele já mostra simples', () => {
    const p = plan(item('Orb of Annulment', 3), item('Orb of Transmutation', 0.1))
    expect(p.cheap).toEqual(['Orb of Annulment'])
  })
  it('no começo da liga, com 1 Divine abaixo de 5 Caos, nenhum item fica em duas faixas', () => {
    const snap = snapshot(item('Orb of Annulment', 120))
    snap.items[1].exalted = 100
    const all = planFilter(snap, readBase(soft)).tiers.flatMap((t) => t.items)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('arquivo do filtro', () => {
  const snap = snapshot(item('Orb of Annulment', 120), item('Vaal Orb', 4))
  it.each(HIDE_LEVELS)('no nível %s, as regras do preço vêm antes e só citam nomes que o jogo conhece', (level) => {
    const base = baseText(level)
    const text = buildFilter(snap, base, DEFAULT_FILTER)
    expect(text.startsWith(FILTER_MARK)).toBe(true)
    expect(text.endsWith(base)).toBe(true)
    expect(firstRule(text, 'Divine Orb')).toContain('Vaalet: 1 Divine ou mais')
    expect(firstRule(text, 'Vaal Orb', 5)).toContain('pilha de 1 Caos ou mais')
    expect(firstRule(text, 'Vaal Orb', 4)).not.toContain('Vaalet')
    const { known } = readBase(base)
    const ours = text.slice(0, -base.length)
    for (const line of ours.match(/^\tBaseType == .*$/gm)!) for (const m of line.matchAll(/"([^"]+)"/g)) expect(known).toContain(m[1])
    // Fora dos comentários, só linhas que o jogo entende.
    for (const line of ours.split('\n')) expect(line).toMatch(/^(#.*|Show # .*|\t(StackSize >= \d+|BaseType == ("[^"]+" ?)+|Set\w+( \d+)+|PlayAlertSound \d+ 300|PlayEffect \w+|MinimapIcon \d \w+ \w+)|)$/)
  })
  it('o som respeita a faixa escolhida, e sem som não sobra nenhum', () => {
    const rule = (sound: FilterSettings['sound'], name: string): string => firstRule(buildFilter(snap, soft, { sound }), name)!
    expect(rule('high', 'Orb of Annulment')).toContain('PlayAlertSound')
    expect(rule('high', 'Chaos Orb')).not.toContain('PlayAlertSound')
    expect(buildFilter(snap, soft, { sound: 'none' })).not.toMatch(/^\s+(PlayAlertSound|CustomAlertSound)/m)
  })
  it('leva a licença do NeverSink e as mesmas cores do exemplo da aba', () => {
    const text = buildFilter(snap, soft, DEFAULT_FILTER)
    for (const line of readFileSync(join(bases, 'LICENSE'), 'utf8').split(/\r?\n/).filter(Boolean)) expect(text).toContain(line.trim())
    const css = readFileSync(join(__dirname, '../src/renderer/src/styles.css'), 'utf8')
    for (const [id, name] of [['div', 'Divine Orb'], ['high', 'Orb of Annulment'], ['caos', 'Chaos Orb']]) {
      const hex = (what: string): string => '#' + new RegExp(`${what} (\\d+) (\\d+) (\\d+)`).exec(firstRule(text, name)!)!.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('')
      expect(css).toContain(`.drop.${id} { background: ${hex('SetBackgroundColor')}; color: ${hex('SetTextColor')}; }`)
    }
  })
})

describe('gravação na pasta do jogo', () => {
  async function setup(): Promise<{ dir: string; filter: LootFilter; opts: FilterSettings }> {
    const dir = await mkdtemp(join(tmpdir(), 'vaalet-'))
    const opts = { ...DEFAULT_FILTER }
    return { dir, opts, filter: new LootFilter({ folder: () => dir, bases, settings: () => opts, snapshot: () => snapshot() }) }
  }
  it('só cria com o clique, e depois acompanha as mudanças', async () => {
    const { dir, filter, opts } = await setup()
    await filter.rewrite()
    expect(await readdir(dir)).toEqual([])
    await filter.create()
    expect(await readdir(dir)).toEqual([FILTER_FILE])
    expect(await filter.state()).toMatchObject({ file: 'ready', folder: dir, error: undefined })
    opts.sound = 'none'
    await filter.rewrite()
    expect(await readFile(join(dir, FILTER_FILE), 'utf8')).not.toMatch(/^\s+PlayAlertSound/m)
  })
  it('não toca em um Vaalet.filter que a pessoa fez nem nos outros filtros', async () => {
    const { dir, filter } = await setup()
    await writeFile(join(dir, FILTER_FILE), 'Show\n')
    await writeFile(join(dir, 'meu.filter'), 'Hide\n')
    await filter.create()
    await filter.rewrite()
    expect((await filter.state()).file).toBe('foreign')
    expect(await readFile(join(dir, FILTER_FILE), 'utf8')).toBe('Show\n')
    expect(await readFile(join(dir, 'meu.filter'), 'utf8')).toBe('Hide\n')
  })
  it('sem a pasta do jogo, avisa e não cria nada', async () => {
    const { dir, filter } = await setup()
    await rm(dir, { recursive: true })
    await filter.create()
    expect((await filter.state()).file).toBe('no-game')
    await mkdir(dir)
    expect(await readdir(dir)).toEqual([])
  })
})

it('opções estranhas no arquivo de configurações voltam ao padrão', () => {
  expect(sanitizeFilter({ hide: 'x', sound: 3, auto: false })).toEqual({ ...DEFAULT_FILTER, auto: false })
  expect(sanitizeFilter(undefined)).toEqual(DEFAULT_FILTER)
})
