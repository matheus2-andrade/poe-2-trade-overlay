import { ITEM_ACTIONS, quickActions, RING_ACTIONS, type QuickSettings } from './quick'
import type { Settings } from './types'

export interface Command {
  /** Teclas do atalho, na ordem em que aparecem na tela. */
  keys?: string[]
  /** Ação com o mouse, quando não é uma tecla. */
  action?: string
  title: string
  description: string
  /** Detalhes que só aparecem quando o jogador abre a explicação. */
  more?: string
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
    if (a.kind === 'item') return { keys, title: ITEM_ACTIONS[a.action], description: 'Com o mouse sobre o item.' }
    if (a.kind === 'ring') return { keys, ...RING_ACTIONS[a.action] }
    const name = quick.searches.find((s) => s.hotkey === hotkey)?.name
    return { keys, title: name || a.text, description: `Com o baú ou um vendedor aberto, busca: ${a.text}` }
  })
}

/** Todos os comandos do app, com as letras que estão configuradas agora. */
export function commandGroups({ priceKey, mapKey, hideKey, quick }: Pick<Settings, 'priceKey' | 'mapKey' | 'hideKey' | 'quick'>): CommandGroup[] {
  return [
    {
      title: 'Dentro do jogo',
      commands: [
        {
          keys: ['Ctrl', priceKey],
          title: 'Ver o preço de um item',
          description:
            'Com o mouse sobre o item. Mostra por quanto vender e quanto custam os itens parecidos. No Poço das Almas, com as três opções na tela, mostra quanto o item valeria com cada uma e marca a melhor com ★.',
          more:
            'Únicos, raros e mágicos são comparados no site de trade com itens de atributos iguais ou melhores (rolagens, nível da habilidade, corrupção, DPS, defesas); bases brancas, pelo nível do item, qualidade e soquetes; gemas também são buscadas lá. Moedas e runas usam a tabela do poe.ninja. Com a dica de crafting ligada nas Configurações (ela vem desligada), os raros e mágicos ganham a seção Crafting em seguida: quanto custa pôr mais um mod, a chance de ele valorizar o item, as essências que servem nele e se não compensa. Ela faz até 7 buscas a mais, só enquanto a etiqueta estiver aberta e sem gastar o limite dos próximos preços.'
        },
        {
          keys: ['Ctrl', priceKey],
          title: 'Ler as peças do seu personagem',
          description: 'Depois de clicar em Ler peças no jogo, na aba Meu personagem. Com o mouse sobre cada peça vestida, uma por aperto.',
          more: 'Uma faixa na tela mostra a última peça lida e o que falta. Enquanto ela está lá, o atalho lê peças em vez de mostrar preços. A leitura termina com Esc, ao usar um atalho que lê a tela ou depois de 2 minutos sem nenhuma peça. Os preços vêm do mesmo cálculo do atalho comum, um de cada vez, para respeitar o limite de buscas do site de trade.'
        },
        {
          keys: ['Ctrl', 'Alt', priceKey],
          title: 'Ajustar a busca ou achar uma melhoria',
          description:
            'Com o mouse sobre o item. Abre uma janela para escolher o que conta no preço e ver os anúncios mais baratos. No modo Melhoria, acha itens melhores que o seu dentro do que você quer gastar.',
          more:
            'A janela abre na busca que deu resultado. Nela dá para marcar quais atributos contam, mudar o mínimo e o máximo de cada um e ver os anúncios mais baratos, com o preço e há quanto tempo estão à venda. No modo Melhoria, para equipamentos raros e mágicos, você marca o que quer manter, acrescenta o que falta e diz quanto quer investir; cada anúncio mostra o que você ganha e o que perde na troca. Ele compara atributos e não calcula o dano nem a defesa da build. Cada clique em Buscar faz uma busca no site de trade, ou duas quando a primeira não basta. Fecha com Esc, no X ou, depois de usar a janela, clicando no jogo.'
        },
        {
          keys: ['Ctrl', 'Shift', priceKey],
          title: 'Ver os preços de tudo que está aberto',
          description: 'Reconhece sozinho as janelas abertas e mostra todas de uma vez. Deixe o mouse fora dos itens, para a descrição deles não cobrir nada.',
          more: 'Os valores saem em Divine; abaixo de 1 Divine, em Caos; abaixo de 1 Caos, em Exalted.',
          cases: [
            { where: 'Inventário', result: 'valor de cada item, total e lucro do mapa atual; ~ é o preço médio de um único, sem olhar os atributos' },
            { where: 'Ritual', result: 'valor de cada recompensa, com ★ na mais valiosa quando todas têm preço' },
            { where: 'Espólios de Guerra', result: 'valor de cada item, com ★ no mais valioso quando todos têm preço' },
            { where: 'Aba comum do baú (12×12)', result: 'valor de cada item e total da aba' },
            { where: 'Abas de moedas, de essências, do Abismo, da Expedição, do Delirium e do Ritual do baú', result: 'valor de cada pilha e total da aba' },
            { where: 'Aba de aprimoramentos do baú', result: 'valor de cada pilha e total da sub-aba que estiver aberta' },
            { where: 'Telas de escolha', result: 'preço ao lado de cada opção (runas, Expedição), com o mouse perto da lista' },
            { where: 'Gemas nas telas de escolha', result: 'preço do trade no nível escrito na linha, até 4 gemas por aperto: as mais perto do mouse primeiro, e as outras apertando de novo' }
          ]
        },
        {
          keys: ['Ctrl', 'Shift', mapKey],
          title: 'Começar ou encerrar um mapa',
          description: `Com o inventário aberto. O primeiro aperto começa o mapa; o seguinte, antes de guardar os itens no baú, encerra e mostra o lucro.`,
          more: `No meio do mapa, Ctrl+Shift+${priceKey} mostra o lucro até ali sem encerrar. Um mapa aberto há mais de 3 horas é deixado de lado, e o aperto começa outro. O mapa entra no lote escolhido na aba Lucro por mapa, e o lucro já sai sem o custo dele.`
        },
        {
          keys: ['Esc'],
          title: 'Esconder os preços',
          description: `Eles também somem sozinhos depois de alguns segundos.${hideKey ? '' : ' Para usar outra tecla, escolha uma nas Configurações.'}`
        },
        ...(hideKey
          ? [{ keys: hideKey.split('+'), title: 'Esconder os preços com a sua tecla', description: 'Faz o mesmo que o Esc. Os anéis de alcance continuam na tela, porque têm atalho próprio.' }]
          : [])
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
