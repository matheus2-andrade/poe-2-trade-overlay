import { Fragment } from 'react'
import { commandGroups, type Command } from '../../shared/commands'
import type { Settings } from '../../shared/types'

export function Keys({ keys }: { keys: string[] }): React.JSX.Element {
  return (
    <span className="keys">
      {keys.map((k, i) => (
        <Fragment key={k}>
          {i > 0 && '+'}
          <kbd>{k}</kbd>
        </Fragment>
      ))}
    </span>
  )
}

/** Consulta de todos os comandos, sempre com as letras configuradas. */
export function Commands({ settings, onEdit, onEditQuick }: { settings: Settings; onEdit: () => void; onEditQuick: () => void }): React.JSX.Element {
  return (
    <div className="page">
      {commandGroups(settings).map((g, i) => (
        <section key={g.title}>
          <div className="section-head">
            <h2>{g.title}</h2>
            {i < 2 && (
              <button className="ghost small" onClick={i === 0 ? onEdit : onEditQuick}>
                {i === 0 ? 'Trocar as letras' : 'Montar atalhos'}
              </button>
            )}
          </div>
          <dl className="commands">
            {g.commands.map((c) => (
              <CommandRow key={c.title} command={c} />
            ))}
          </dl>
        </section>
      ))}
      <p className="hint">Os preços só aparecem por cima do jogo no modo janela sem bordas. Cada aperto faz uma única leitura; nada é lido sozinho.</p>
    </div>
  )
}

function CommandRow({ command: c }: { command: Command }): React.JSX.Element {
  return (
    <div className="command">
      <dt>
        <span>{c.title}</span>
        {c.keys ? <Keys keys={c.keys} /> : <span className="dim">{c.action}</span>}
      </dt>
      <dd>
        <p>{c.description}</p>
        {(c.more || c.cases) && (
          <details>
            <summary>{c.cases ? 'O que aparece em cada tela' : 'Como funciona'}</summary>
            {c.more && <p>{c.more}</p>}
            {c.cases && (
              <ul>
                {c.cases.map((k) => (
                  <li key={k.where}>
                    <span>{k.where}</span>
                    <span>{k.result}</span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </dd>
    </div>
  )
}
