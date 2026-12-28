import { useState } from 'react'
import { openMap, summarize, type MapLog } from '../../shared/mapSession'
import { signedPrice, type Rates } from '../../shared/money'
import type { Settings } from '../../shared/types'
import { Keys } from './Commands'
import { fmtDate } from './format'
import { Price } from './Price'

export function Maps({ log, rates, settings }: { log: MapLog; rates: Rates; settings: Settings }): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const sum = summarize(log.maps)
  const open = openMap(log, new Date().toISOString())

  if (log.maps.length === 0) {
    return (
      <div className="page">
        <h2>Nenhum mapa medido ainda</h2>
        <ol className="steps">
          <li>
            Ao começar o mapa, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} />.
          </li>
          <li>
            No fim, antes de guardar os itens no baú, abra o inventário de novo e aperte o mesmo atalho para encerrar.
          </li>
        </ol>
        <p className="hint">O lucro é a diferença entre as duas leituras. O que você guardar no baú ou vender no meio do mapa não é contado.</p>
      </div>
    )
  }

  const clear = (): void => {
    setConfirming(false)
    void window.overlay.clearMaps()
  }
  return (
    <div className="page maps">
      <div className="maps-head">
        <Stat label="Mapas medidos" value={String(sum.maps)} />
        <Stat label="Lucro total" value={signedPrice(sum.exalted, rates)} loss={sum.exalted < 0} />
        {sum.maps > 0 && <Stat label="Média por mapa" value={signedPrice(sum.exalted / sum.maps, rates)} loss={sum.exalted < 0} />}
        {sum.minutes >= 1 && <Stat label="Por hora" value={signedPrice((sum.exalted / sum.minutes) * 60, rates)} loss={sum.exalted < 0} />}
        <div className="maps-actions">
          {confirming ? (
            <>
              <span>Apagar todos os mapas?</span>
              <button className="danger small" onClick={clear}>
                Apagar
              </button>
              <button className="ghost small" autoFocus onClick={() => setConfirming(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button className="ghost small" onClick={() => setConfirming(true)}>
              Apagar histórico
            </button>
          )}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Mapa</th>
            <th>Começo</th>
            <th>Duração</th>
            <th className="num">Lucro</th>
          </tr>
        </thead>
        <tbody>
          {log.maps.map((m) => (
            <tr key={m.number}>
              <td>
                Mapa {m.number}
                {m === open && ' (em andamento)'}
              </td>
              <td>{fmtDate(m.startedAt)}</td>
              <td>{m.endedAt ? `${Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60_000))} min` : '—'}</td>
              <td className={`num ${m.profitExalted === undefined ? 'dim' : m.profitExalted < 0 ? 'loss' : 'price'}`}>
                {m.profitExalted === undefined ? (m === open ? '—' : 'não encerrado') : <Price text={signedPrice(m.profitExalted, rates)} />}
                {m.partial && ' (parcial)'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
