import { useState } from 'react'
import { summarize, type MapLog } from '../../shared/mapSession'
import type { Settings } from '../../shared/types'
import { Keys } from './Commands'
import { fmtDate } from './format'

/** Valor com sinal: em Divine a partir de 1, senão em Exalted. */
function signed(exalted: number, divine: number): string {
  const inDiv = divine > 0 && Math.abs(exalted) >= divine
  const v = inDiv ? exalted / divine : exalted
  const text = Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: inDiv ? 2 : 1 })
  return `${v < 0 ? '−' : '+'}${text} ${inDiv ? 'div' : 'ex'}`
}

export function Maps({ log, divine, settings }: { log: MapLog; divine: number; settings: Settings }): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const sum = summarize(log.maps)

  if (log.maps.length === 0) {
    return (
      <div className="page">
        <h2>Nenhum mapa medido ainda</h2>
        <ol className="steps">
          <li>
            Ao começar o mapa, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} />.
          </li>
          <li>
            No fim, antes de guardar os itens no baú, abra o inventário de novo e aperte <Keys keys={['Ctrl', 'Shift', settings.priceKey]} />.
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
        <Stat label="Lucro total" value={signed(sum.exalted, divine)} loss={sum.exalted < 0} />
        {sum.maps > 0 && <Stat label="Média por mapa" value={signed(sum.exalted / sum.maps, divine)} loss={sum.exalted < 0} />}
        {sum.minutes >= 1 && <Stat label="Por hora" value={signed((sum.exalted / sum.minutes) * 60, divine)} loss={sum.exalted < 0} />}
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
              <td>Mapa {m.number}</td>
              <td>{fmtDate(m.startedAt)}</td>
              <td>{m.endedAt ? `${Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60_000))} min` : '—'}</td>
              <td className={`num ${m.profitExalted === undefined ? 'dim' : m.profitExalted < 0 ? 'loss' : 'price'}`}>
                {m.profitExalted === undefined ? 'sem leitura no fim' : signed(m.profitExalted, divine)}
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
      <b className={loss ? 'loss' : undefined}>{value}</b>
    </div>
  )
}
