import { hotkeyOwner, type RingAction } from '../../shared/quick'
import { ringMetres, type RingSettings } from '../../shared/ring'
import type { Settings } from '../../shared/types'
import { decimal } from './format'
import { Hotkey } from './Quick'
import { Field, Row } from './SettingsPage'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
}

/** Anel que mostra o alcance do Radiance em volta do personagem. */
export function Radiance({ settings, save }: Props): React.JSX.Element {
  const { ring, quick } = settings
  const set = (patch: Partial<RingSettings>): Promise<void> => save({ ring: { ...ring, ...patch } })
  /** Campo vazio ou texto que não é número mantém o que estava. */
  const setNumber = (key: 'radius' | 'increased', text: string): Promise<void> => {
    const value = Number(text.replace(',', '.'))
    return text.trim() && Number.isFinite(value) ? set({ [key]: value }) : Promise.resolve()
  }
  const hotkey = (action: RingAction, label: string): React.JSX.Element => (
    <Hotkey
      label={label}
      value={quick.ring[action]}
      commit={(h) => void save({ quick: { ...quick, ring: { ...quick.ring, [action]: h } } })}
      owner={(k) => hotkeyOwner(k, settings, quick)}
    />
  )
  return (
    <div className="page settings">
      <p className="hint">
        Um anel no chão em volta do personagem, com o alcance do Radiance. É só um desenho por cima da tela: o app não lê nada do jogo, então o anel não acompanha
        sozinho mudanças de equipamento, de zoom ou de lugar do personagem na tela, como quando um painel aberto o desloca para o lado.
      </p>

      <section>
        <h2>Atalhos</h2>
        <div className="rows">
          <Row label="Mostrar ou esconder o anel">{() => hotkey('toggle', 'mostrar ou esconder o anel')}</Row>
          <Row label="Ajustar o tamanho" help="Precisa ter Alt, porque o círculo de Presença só aparece com ele apertado.">
            {() => hotkey('adjust', 'ajustar o tamanho')}
          </Row>
        </div>
      </section>

      <section>
        <h2>Alcance: {decimal(ringMetres(ring))} m</h2>
        <div className="rows">
          <Row label="Raio da habilidade" help="2,4 m, e até 0,4 m a mais com qualidade na gema.">
            {(id) => <Field id={id} type="number" unit="m" value={String(ring.radius)} commit={(v) => setNumber('radius', v)} />}
          </Row>
          <Row
            label="Raio de Luz e Área de Efeito"
            help="Soma dos aumentos dos seus itens e passivas. Se o painel da habilidade já mostrar o raio com eles, coloque esse raio acima e deixe 0 aqui."
          >
            {(id) => <Field id={id} type="number" unit="%" value={String(ring.increased)} commit={(v) => setNumber('increased', v)} />}
          </Row>
          <Row label="Cor do anel">
            {(id) => <Field id={id} type="color" value={ring.color} commit={(v) => set({ color: v })} />}
          </Row>
        </div>
      </section>

      <section>
        <h2>Ajuste do tamanho: {ring.calibrated ? 'feito' : 'falta fazer'}</h2>
        <p className="hint">{ring.calibrated ? 'Refaça se mudar o zoom ou a resolução do jogo.' : 'Até lá, o tamanho do anel na tela é só uma estimativa.'}</p>
        <ol className="steps ring-steps">
          <li>No jogo, abra o inventário. Se o personagem for para o lado, tudo bem: o app guarda só o tamanho e a altura do anel.</li>
          <li>Segure Alt e passe o mouse na palavra Presença, na descrição de um item. O jogo mostra um círculo de 4 m.</li>
          <li>Com o círculo aparecendo, aperte {quick.ring.adjust || 'o atalho de ajuste'}. O app tira um print.</li>
          <li>Faça o anel amarelo coincidir com o círculo e clique em Salvar.</li>
        </ol>
      </section>
    </div>
  )
}
