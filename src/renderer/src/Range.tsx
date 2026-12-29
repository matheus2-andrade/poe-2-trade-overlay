import { useState } from 'react'
import { hotkeyOwner, type RingAction } from '../../shared/quick'
import { MAX_SKILLS, newSkill, ringMetres, type RingSettings, type RingSkill } from '../../shared/ring'
import type { Settings } from '../../shared/types'
import { comma, decimal } from './format'
import { Remove } from './Confirm'
import { Hotkey, Text } from './Quick'
import { Row } from './SettingsPage'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
}

/** Anéis que mostram o alcance das habilidades em volta do personagem. */
export function Range({ settings, save }: Props): React.JSX.Element {
  const { ring, quick } = settings
  const set = (patch: Partial<RingSettings>): Promise<void> => save({ ring: { ...ring, ...patch } })
  const change = (i: number, patch: Partial<RingSkill>): Promise<void> => set({ skills: ring.skills.map((k, n) => (n === i ? { ...k, ...patch } : k)) })
  /** Campo vazio ou texto que não é número mantém o que estava. */
  const setNumber = (i: number, key: 'radius' | 'increased', text: string): void => {
    const value = Number(text.replace(',', '.'))
    if (text.trim() && Number.isFinite(value)) void change(i, { [key]: value })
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
    <div className="page range-page">
      <p className="hint">
        Desenha no chão, em volta do personagem, até onde cada habilidade alcança. Serve para as que saem do próprio personagem, como auras e explosões ao redor.
      </p>

      <section>
        <h2>Habilidades</h2>
        <p className="hint">
          O raio está na descrição da habilidade no jogo. Em Área, some os aumentos de Área de Efeito (no Radiance, também os de Raio de Luz). Se o raio do jogo já
          vier com eles, deixe 0.
        </p>
        {ring.skills.length > 0 && (
          <div className="rows skill-list">
            <div className="skill skill-head">
              <span />
              <span>Nome</span>
              <span>Raio (m)</span>
              <span>Área (%)</span>
              <span className="num">Alcance</span>
              <span>Cor</span>
              <span />
            </div>
            {ring.skills.map((k, i) => {
              const name = k.name || `habilidade ${i + 1}`
              return (
                <div className={`skill${k.on ? '' : ' off'}`} key={i}>
                  <input type="checkbox" aria-label={`Mostrar ${name}`} checked={k.on} onChange={(e) => void change(i, { on: e.target.checked })} />
                  <Text label="Nome da habilidade" placeholder="Nome" value={k.name} max={40} commit={(v) => void change(i, { name: v })} />
                  <Text label={`Raio de ${name}, em metros`} placeholder="3" value={comma(k.radius)} max={6} commit={(v) => setNumber(i, 'radius', v)} />
                  <Text label={`Aumento de área de ${name}, em %`} placeholder="0" value={comma(k.increased)} max={6} commit={(v) => setNumber(i, 'increased', v)} />
                  <output>{decimal(ringMetres(k))} m</output>
                  <Color label={`Cor de ${name}`} value={k.color} commit={(color) => void change(i, { color })} />
                  <Remove label={name} ask effect="O anel dela some do jogo." onClick={() => void set({ skills: ring.skills.filter((_, n) => n !== i) })} />
                </div>
              )
            })}
          </div>
        )}
        <button className="ghost small" disabled={ring.skills.length >= MAX_SKILLS} onClick={() => void set({ skills: [...ring.skills, newSkill(ring.skills)] })}>
          Adicionar habilidade
        </button>
      </section>

      <section>
        <h2>Atalhos</h2>
        <div className="rows">
          <Row label="Mostrar ou esconder os anéis">{() => hotkey('toggle', 'mostrar ou esconder os anéis')}</Row>
          <Row label="Ajustar o tamanho" help="Precisa ter Alt, porque o círculo de Presença só aparece com ele apertado.">
            {() => hotkey('adjust', 'ajustar o tamanho')}
          </Row>
        </div>
      </section>

      <section>
        <h2>Ajuste do tamanho: {ring.calibrated ? 'feito' : 'falta fazer'}</h2>
        <p className="hint">{ring.calibrated ? 'Vale para todas as habilidades. Refaça se mudar o zoom ou a resolução do jogo. O app não lê nada do jogo, então os anéis não acompanham essas mudanças sozinhos.' : 'Até lá, o tamanho na tela é só uma estimativa. Basta fazer uma vez: vale para todas as habilidades.'}</p>
        <ol className="steps ring-steps">
          <li>No jogo, abra o inventário. Se o personagem for para o lado, tudo bem: o app guarda só o tamanho e a altura.</li>
          <li>Segure Alt e passe o mouse na palavra Presença, na descrição de um item. O jogo mostra um círculo de 4 m.</li>
          <li>Com o círculo aparecendo, aperte {quick.ring.adjust || 'o atalho de ajuste'}. O app tira um print.</li>
          <li>Faça o anel amarelo coincidir com o círculo e clique em Salvar.</li>
        </ol>
      </section>
    </div>
  )
}

/** O seletor de cor avisa a cada movimento do mouse: salva só quando ele fecha. */
function Color({ label, value, commit }: { label: string; value: string; commit: (color: string) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="color"
      aria-label={label}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) commit(draft)
        setDraft(null)
      }}
    />
  )
}
