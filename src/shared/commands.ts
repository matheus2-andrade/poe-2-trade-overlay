import { ITEM_ACTIONS, quickActions, RING_ACTIONS, type QuickSettings } from './quick'
import type { Settings } from './types'

export interface Command {
  /** Teclas do atalho, na ordem em que aparecem na tela. */
  keys?: string[]
  /** Ação com o mouse, quando não é uma tecla. */
  action?: string
  title: string
  description: string
  /** O que o mesmo atalho faz em cada tela do jogo. */
  cases?: { where: string; result: string }[]
}

export interface CommandGroup {
  title: string
  commands: Command[]
}

/** Os atalhos que o jogador montou e que têm tecla. */
function quickCommands(quick: QuickSettings): Command[] {
  return [...quickActions(quick)].map(([hotkey, a]): Command => {
    const keys = hotkey.split('+')
    if (a.kind === 'chat') return { keys, title: a.text, description: 'Envia este texto no chat do jogo.' }
    if (a.kind === 'item' && a.action === 'craft') {
      return {
        keys,
        title: ITEM_ACTIONS.craft,
        description:
          'Com o mouse sobre um item raro ou mágico. Mostra quanto custa pôr mais um mod, a chance de ele valorizar o item e quanto o item passaria a valer. Diz "não compensa" quando nem na conta otimista o ganho paga o orb; nos outros casos, "sem garantia": o app ainda não garante lucro. Faz até umas 10 buscas no site de trade, então pode demorar, e o Ctrl+letra dos preços pode pedir para esperar em seguida.'
      }
    }
    if (a.kind === 'item') return { keys, title: ITEM_ACTIONS[a.action], description: 'Com o mouse sobre o item.' }
    if (a.kind === 'ring') return { keys, ...RING_ACTIONS[a.action] }
    const name = quick.searches.find((s) => s.hotkey === hotkey)?.name
    return { keys, title: name || a.text, description: `Com o baú ou um vendedor aberto, busca: ${a.text}` }
  })
}

/** Todos os comandos do app, com as letras que estão configuradas agora. */
export function commandGroups({ priceKey, mapKey, quick }: Pick<Settings, 'priceKey' | 'mapKey' | 'quick'>): CommandGroup[] {
  return [
    {
      title: 'Dentro do jogo',
      commands: [
        {
          keys: ['Ctrl', priceKey],
          title: 'Ver o preço de um item',
          description:
            'Com o mouse sobre o item. Únicos, raros e mágicos são comparados no site de trade com itens de atributos iguais ou melhores (rolagens, nível da habilidade, corrupção, DPS, defesas); bases brancas, pelo nível do item, qualidade e soquetes; gemas também são buscadas lá. Moedas e runas usam a tabela do poe.ninja.'
        },
        {
          keys: ['Ctrl', 'Alt', priceKey],
          title: 'Ajustar a busca de um item',
          description:
            'Com o mouse sobre o item. Abre uma janela já na busca que deu resultado, onde dá para marcar quais atributos contam, mudar o mínimo e o máximo de cada um e ver os anúncios mais baratos, com o preço e há quanto tempo estão à venda. Cada clique em Buscar é uma busca no site de trade. Fecha com Esc, no X ou, depois de usar a janela, clicando no jogo.'
        },
        {
          keys: ['Ctrl', 'Shift', priceKey],
          title: 'Ver os preços de tudo que está aberto',
          description: 'O app reconhece sozinho as janelas abertas e mostra todas de uma vez. Os valores saem em Divine; abaixo de 1 Divine, em Caos; abaixo de 1 Caos, em Exalted. Deixe o mouse fora dos itens, para a descrição deles não cobrir nada.',
          cases: [
            { where: 'Inventário', result: 'valor de cada item, total e lucro do mapa atual; ~ é o preço médio de um único, sem olhar os atributos' },
            { where: 'Ritual', result: 'valor de cada recompensa, com ★ na mais valiosa' },
            { where: 'Espólios de Guerra', result: 'valor de cada item, com ★ no mais valioso' },
            { where: 'Aba comum do baú (12×12)', result: 'valor de cada item e total da aba' },
            { where: 'Abas de moedas e de essências do baú', result: 'valor de cada pilha e total da aba' },
            { where: 'Aba de aprimoramentos do baú', result: 'valor de cada pilha e total da sub-aba que estiver aberta' },
            { where: 'Telas de escolha', result: 'preço ao lado de cada opção (runas, Expedição), com o mouse perto da lista' },
            { where: 'Gemas nas telas de escolha', result: 'preço do trade no nível escrito na linha, até 4 gemas por aperto: as mais perto do mouse primeiro, e as outras apertando de novo' }
          ]
        },
        {
          keys: ['Ctrl', 'Shift', mapKey],
          title: 'Marcar o começo de um mapa',
          description: `Com o inventário aberto. No fim do mapa, antes de guardar os itens no baú, use Ctrl+Shift+${priceKey} no inventário para medir o lucro.`
        },
        {
          keys: ['Esc'],
          title: 'Esconder os preços',
          description: 'Eles também somem sozinhos depois de alguns segundos.'
        }
      ]
    },
    { title: 'Seus atalhos', commands: quickCommands(quick) },
    {
      title: 'Ícone ao lado do relógio do Windows',
      commands: [
        { action: 'Dois cliques', title: 'Abrir esta janela', description: 'Fechar a janela no X não encerra o app: os atalhos continuam funcionando.' },
        {
          action: 'Botão direito',
          title: 'Abrir o menu',
          description: 'Atualizar os preços, consultar os comandos, abrir a última busca do trade no navegador, checar atualizações ou sair do app.'
        }
      ]
    }
  ]
}
