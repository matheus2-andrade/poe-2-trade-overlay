import { useState } from 'react'
import { batchOf, costMissing, costPerMap, ENOUGH_MAPS, gainOf, MAX_COSTS, mapsOf, netOf, summarize, type BatchCost, type MapAction, type MapBatch, type MapSummary } from '../../shared/mapBatch'
import { openMap, type MapLog, type MapRecord } from '../../shared/mapSession'
import { formatPrice, ratesOf, signedPrice, type Rates } from '../../shared/money'
import { normKey } from '../../shared/tradeData'
import type { PriceSnapshot, Settings } from '../../shared/types'
import { Keys } from './Commands'
import { comma, decimal, fmtDate } from './format'
import { Price } from './Price'
import { Remove, Text } from './Quick'
import { Row } from './SettingsPage'

interface Props {
  log: MapLog
  snap: PriceSnapshot | null
  /** Nomes em português pelo nome em inglês normalizado. */
  names: Record<string, string> | null
  settings: Settings
}

const change = (action: MapAction): Promise<MapLog> => window.overlay.changeMaps(action)
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

export function Maps(props: Props): React.JSX.Element {
  const { log, snap } = props
  const [viewing, setViewing] = useState<number | null>(null)
  const rates = ratesOf(snap)
  const batch = log.batches.find((b) => b.id === viewing)
  return batch ? (
    <BatchPage key={batch.id} {...props} rates={rates} batch={batch} view={setViewing} />
  ) : (
    <AllMaps {...props} rates={rates} view={setViewing} />
  )
}

/** Cria e já abre o lote: o nome e o custo se preenchem na página dele. */
async function create(view: (id: number | null) => void, copy?: number): Promise<void> {
  const log = await change({ type: 'create', copy })
  view(log.batches[0].id)
}

type PageProps = Props & { rates: Rates; view: (id: number | null) => void }

function AllMaps({ log, rates, settings, view }: PageProps): React.JSX.Element {
  const loose = log.maps.filter((m) => m.batch === undefined).length
  return (
    <div className="page maps">
      {log.maps.length > 0 && <Stats sum={summarize(log, log.maps, rates)} rates={rates} />}

      <section>
        <div className="section-head">
          <h2>Lotes</h2>
          <button className="small" onClick={() => void create(view)}>
            Novo lote
          </button>
        </div>
        {log.batches.length === 0 ? (
          <p className="hint">
            Testando um setup de tabuletas e mapas? Crie um lote, diga quanto ele custou, e os próximos mapas entram nele. Cada lote tem a sua média de lucro, já
            sem o custo, e de tempo.
          </p>
        ) : (
          <>
            <div className="rows">
              <Row label="Próximos mapas entram em">
                {(id) => (
                  <select id={id} value={log.activeBatch ?? ''} onChange={(e) => void change({ type: 'use', id: e.target.value ? Number(e.target.value) : null })}>
                    <BatchOptions log={log} />
                  </select>
                )}
              </Row>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Lote</th>
                  <th className="num">Mapas</th>
                  <th className="num wide">Custo por mapa</th>
                  <th className="num">Lucro por mapa</th>
                  <th className="num">Por hora</th>
                  <th className="num wide">Tempo médio</th>
                </tr>
              </thead>
              <tbody>
                {log.batches.map((b) => (
                  <BatchRow key={b.id} log={log} batch={b} rates={rates} open={() => view(b.id)} />
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>{log.maps.length ? 'Histórico' : 'Nenhum mapa medido ainda'}</h2>
          {loose > 0 && (
            <Confirm label="Apagar histórico" question={log.batches.length ? 'Apagar os mapas sem lote?' : 'Apagar todos os mapas?'} onConfirm={() => void change({ type: 'clear' })} />
          )}
        </div>
        {log.maps.length ? <History log={log} maps={log.maps} rates={rates} /> : <Steps settings={settings} />}
      </section>
    </div>
  )
}

function Steps({ settings }: { settings: Settings }): React.JSX.Element {
  return (
    <>
      <ol className="steps">
        <li>
          Ao começar o mapa, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} />.
        </li>
        <li>No fim, antes de guardar os itens no baú, abra o inventário de novo e aperte o mesmo atalho para encerrar.</li>
      </ol>
      <p className="hint">O lucro é a diferença entre as duas leituras. O que você guardar no baú ou vender no meio do mapa não é contado.</p>
    </>
  )
}

function BatchRow({ log, batch, rates, open }: { log: MapLog; batch: MapBatch; rates: Rates; open: () => void }): React.JSX.Element {
  const sum = summarize(log, mapsOf(log, batch), rates)
  const cost = costPerMap(batch, rates)
  return (
    <tr>
      <td>
        <button className="link" onClick={open}>
          {batch.name}
        </button>
      </td>
      <td className="num">{sum.maps}</td>
      <td className="num wide dim">
        {cost > 0 ? <Price text={formatPrice(cost, rates)} /> : '—'}
        {costMissing(batch) && ' (parcial)'}
      </td>
      <Profit value={sum.maps ? sum.exalted / sum.maps : undefined} rates={rates} partial={sum.partial > 0 || costMissing(batch)} />
      <Profit value={perHour(sum)} rates={rates} />
      <td className="num wide">{sum.maps ? minutes(sum.minutes / sum.maps) : '—'}</td>
    </tr>
  )
}

function BatchPage({ log, snap, names, settings, rates, batch, view }: PageProps & { batch: MapBatch }): React.JSX.Element {
  const maps = mapsOf(log, batch)
  const sum = summarize(log, maps, rates)
  const cost = costPerMap(batch, rates)
  const setCost = (index: number, patch: Partial<Omit<BatchCost, 'divine'>>): void => void change({ type: 'editCost', id: batch.id, index, patch })
  /** Campo vazio ou texto que não é número mantém o que estava. */
  const setNumber = (index: number, key: 'amount' | 'maps', text: string): void => {
    const value = Number(text.replace(',', '.'))
    if (text.trim() && Number.isFinite(value)) setCost(index, { [key]: value })
  }
  return (
    <div className="page maps">
      <div className="section-head batch-head">
        <button className="ghost small" onClick={() => view(null)}>
          ← Todos os mapas
        </button>
        <div className="maps-actions">
          <button className="ghost small" onClick={() => void create(view, batch.id)}>
            Duplicar
          </button>
          <Confirm
            label="Apagar lote"
            question="Apagar o lote? Os mapas ficam no histórico."
            onConfirm={() => {
              view(null)
              void change({ type: 'remove', id: batch.id })
            }}
          />
        </div>
      </div>

      <div className="rows">
        <Row label="Nome do lote">
          {(id) => <Text id={id} label="Nome do lote" placeholder="Abismo com 3 tabuletas" value={batch.name} max={40} commit={(name) => void change({ type: 'rename', id: batch.id, name })} />}
        </Row>
        <Row label="Receber os próximos mapas" help="Cada mapa que você começar entra neste lote.">
          {(id) => (
            <input id={id} type="checkbox" checked={log.activeBatch === batch.id} onChange={(e) => void change({ type: 'use', id: e.target.checked ? batch.id : null })} />
          )}
        </Row>
      </div>

      {sum.maps > 0 && (
        <div>
          <Stats sum={sum} rates={rates} time />
          <p className="hint batch-note">{notes(sum, cost, rates).join(' ')}</p>
        </div>
      )}

      <section>
        <h2>Custo</h2>
        <p className="hint">
          Diga o que comprou e quantos mapas dura: uma tabuleta normal dura 10, um mapa dura 1. O custo é dividido por esses mapas; se passar deles, conta como se
          você comprasse de novo.
        </p>
        {batch.costs.length > 0 && (
          <div className="rows cost-list">
            <div className="cost cost-head">
              <span>O que é</span>
              <span>Valor total</span>
              <span>Moeda</span>
              <span>Dura (mapas)</span>
              <span className="num">Por mapa</span>
              <span />
            </div>
            {batch.costs.map((c, i) => {
              const name = c.label || `custo ${i + 1}`
              return (
                <div className="cost" key={i}>
                  <Text label={`O que é o custo ${i + 1}`} placeholder="Tabuletas" value={c.label} max={60} commit={(v) => setCost(i, { label: v })} />
                  <Text label={`Valor de ${name}`} placeholder="0" value={comma(c.amount)} max={9} commit={(v) => setNumber(i, 'amount', v)} />
                  <CurrencySelect label={`Moeda de ${name}`} value={c.currency} snap={snap} names={names} commit={(currency) => setCost(i, { currency })} />
                  <Text label={`Quantos mapas dura ${name}`} placeholder="10" value={String(c.maps)} max={4} commit={(v) => setNumber(i, 'maps', v)} />
                  <span className="num">
                    {c.amount > 0 && c.divine === undefined ? 'sem cotação' : <Price text={formatPrice(costPerMap({ ...batch, costs: [c] }, rates), rates)} />}
                  </span>
                  <Remove label={name} onClick={() => void change({ type: 'removeCost', id: batch.id, index: i })} />
                </div>
              )
            })}
          </div>
        )}
        {batch.costs.length < MAX_COSTS && (
          <button className="ghost small cost-add" onClick={() => void change({ type: 'addCost', id: batch.id })}>
            Adicionar custo
          </button>
        )}
      </section>

      <section>
        <h2>Mapas</h2>
        {maps.length ? (
          <History log={log} maps={maps} rates={rates} gains />
        ) : (
          <p className="hint">
            Nenhum mapa neste lote ainda. Use as tabuletas e o mapa no dispositivo, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} /> para
            começar. Para trazer um mapa já feito, escolha este lote ao lado dele no histórico.
          </p>
        )}
      </section>
    </div>
  )
}

/** O que ajuda a decidir se dá para confiar na média. */
function notes(sum: MapSummary, cost: number, rates: Rates): string[] {
  const average = sum.exalted / sum.maps
  return [
    ...(cost > 0 ? [`Cada mapa rendeu em média ${signedPrice(average + cost, rates)} e custou ${formatPrice(cost, rates)}.`] : []),
    ...(sum.withoutBest !== undefined ? [`Sem o melhor mapa, a média seria ${signedPrice(sum.withoutBest, rates)}.`] : []),
    ...(sum.partial ? [`${plural(sum.partial, 'mapa tem', 'mapas têm')} leitura parcial.`] : []),
    ...(sum.maps < ENOUGH_MAPS ? [`Com menos de ${ENOUGH_MAPS} mapas, um drop de sorte ainda muda muito a média.`] : []),
    'O tempo vai do começo ao fim de cada mapa, sem os intervalos.'
  ]
}

/** As três moedas de sempre primeiro; depois as outras da tabela de preços, em ordem alfabética. */
function CurrencySelect(p: { label: string; value: string; snap: PriceSnapshot | null; names: Props['names']; commit: (id: string) => void }): React.JSX.Element {
  const main = [
    ['divine', 'Divine'],
    ['chaos', 'Caos'],
    ['exalted', 'Exalted']
  ]
  const others = (p.snap?.items ?? [])
    .filter((i) => i.category === 'Currency' && !main.some(([id]) => id === i.id))
    .map((i) => [i.id, p.names?.[normKey(i.name)] ?? i.name])
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  const missing = ![...main, ...others].some(([id]) => id === p.value)
  const option = ([id, name]: string[]): React.JSX.Element => (
    <option key={id} value={id}>
      {name}
    </option>
  )
  return (
    <select aria-label={p.label} value={p.value} onChange={(e) => p.commit(e.target.value)}>
      {main.map(option)}
      {missing && option([p.value, p.value])}
      {others.length > 0 && <optgroup label="Outras moedas">{others.map(option)}</optgroup>}
    </select>
  )
}

function BatchOptions({ log }: { log: MapLog }): React.JSX.Element {
  return (
    <>
      <option value="">Sem lote</option>
      {log.batches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </>
  )
}

function History({ log, maps, rates, gains }: { log: MapLog; maps: MapRecord[]; rates: Rates; gains?: boolean }): React.JSX.Element {
  const open = openMap(log, new Date().toISOString())
  return (
    <table>
      <thead>
        <tr>
          <th>Mapa</th>
          <th className={gains ? 'wide' : undefined}>Começo</th>
          <th>Duração</th>
          {log.batches.length > 0 && <th>Lote</th>}
          {gains && <th className="num">Antes do custo</th>}
          <th className="num">Lucro</th>
        </tr>
      </thead>
      <tbody>
        {maps.map((m) => {
          const running = m === open
          const gain = gainOf(m, rates)
          return (
            <tr key={m.number}>
              <td>
                Mapa {m.number}
                {running && ' (em andamento)'}
              </td>
              <td className={gains ? 'wide' : undefined}>{fmtDate(m.startedAt)}</td>
              <td>{m.endedAt ? `${Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60_000))} min` : '—'}</td>
              {log.batches.length > 0 && (
                <td>
                  <select
                    className="small"
                    aria-label={`Lote do mapa ${m.number}`}
                    value={m.batch ?? ''}
                    onChange={(e) => void change({ type: 'assign', map: m.number, batch: e.target.value ? Number(e.target.value) : null })}
                  >
                    <BatchOptions log={log} />
                  </select>
                </td>
              )}
              {gains && <td className="num dim">{gain === undefined ? '—' : <Price text={signedPrice(gain, rates)} />}</td>}
              <Profit value={netOf(log, m, rates)} rates={rates} partial={m.partial || costMissing(batchOf(log, m))} empty={running ? '—' : 'não encerrado'} />
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Célula de lucro: a cor da moeda no ganho, vermelho e "−" no prejuízo. */
function Profit({ value, rates, partial, empty = '—' }: { value?: number; rates: Rates; partial?: boolean; empty?: string }): React.JSX.Element {
  return (
    <td className={`num ${value === undefined ? 'dim' : value < 0 ? 'loss' : 'price'}`}>
      {value === undefined ? empty : <Price text={signedPrice(value, rates)} />}
      {partial && value !== undefined && ' (parcial)'}
    </td>
  )
}

const minutes = (v: number): string => `${v < 10 ? decimal(v) : Math.round(v)} min`
const perHour = (sum: MapSummary): number | undefined => (sum.minutes >= 1 ? (sum.exalted / sum.minutes) * 60 : undefined)

function Stats({ sum, rates, time }: { sum: MapSummary; rates: Rates; time?: boolean }): React.JSX.Element {
  const hour = perHour(sum)
  return (
    <div className="maps-head">
      {sum.maps > 0 && <Stat label="Lucro por mapa" value={signedPrice(sum.exalted / sum.maps, rates)} loss={sum.exalted < 0} />}
      {hour !== undefined && <Stat label="Por hora" value={signedPrice(hour, rates)} loss={hour < 0} />}
      {time && <Stat label="Tempo médio" value={minutes(sum.minutes / sum.maps)} />}
      <Stat label="Lucro total" value={signedPrice(sum.exalted, rates)} loss={sum.exalted < 0} />
      <Stat label="Mapas medidos" value={String(sum.maps)} />
    </div>
  )
}

function Stat({ label, value, loss }: { label: string; value: string; loss?: boolean }): React.JSX.Element {
  return (
    <div className="stat">
      <span>{label}</span>
      <b className={loss ? 'loss' : undefined}>
        <Price text={value} />
      </b>
    </div>
  )
}

/** Botão de apagar que pergunta no próprio lugar. */
function Confirm({ label, question, onConfirm }: { label: string; question: string; onConfirm: () => void }): React.JSX.Element {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button className="ghost small" onClick={() => setAsking(true)}>
        {label}
      </button>
    )
  }
  return (
    <div className="maps-actions">
      <span>{question}</span>
      <button
        className="danger small"
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        Apagar
      </button>
      <button className="ghost small" autoFocus onClick={() => setAsking(false)}>
        Cancelar
      </button>
    </div>
  )
}
