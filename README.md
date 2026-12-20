# PoE2 Trade Overlay

Overlay pessoal de preços para **Path of Exile 2**, com preços do [poe.ninja](https://poe.ninja/poe2/economy) guardados num cache local. Não é afiliado nem endossado pela Grinding Gear Games.

Plano completo: [Plano: overlay de preços do inventário para PoE2](https://claude.ai/artifact/6dkpso1hmEUfEcW6mcBZQa).

## Estado atual: fase 1 (módulo de preços)

- Baixa do poe.ninja a liga atual e os preços de todas as categorias do PoE2 (moedas, fragmentos, runas, essências, gemas, Ritual, Expedition, Delirium, Breach, únicos etc.).
- Usa ETag (requisição condicional) e cache em disco por URL, como o poe.ninja pede.
- Monta um **JSON único** (`prices.json`) com nome, categoria, ícone e preço em Exalted e Divine de cada item.
- Atualiza sozinho a cada 30 min (mínimo) e **funciona offline** com o último cache.
- Se uma categoria falhar, mantém os preços anteriores dela e avisa.
- Janela com a tabela de preços (busca, filtro por categoria, ordenação) e ícone na bandeja do Windows.

Ainda não lê a tela nem o jogo. Isso vem nas fases 2 (preço com Ctrl+C) e 3 (inventário inteiro).

### Onde ficam os dados

`%APPDATA%\PoE2 Trade Overlay\`

- `prices\prices.json`: o JSON único com todos os preços.
- `prices\http-cache\`: respostas do poe.ninja com ETag.
- `settings.json`: liga, intervalo de atualização e contato opcional do User-Agent.

## Como instalar (sem instalar ferramentas de desenvolvimento)

Todo o build roda no GitHub Actions, num Windows na nuvem.

1. Abra a aba **Actions** do repositório e entre no último build verde de **Build Windows installer**.
2. Baixe o artefato **PoE2-Trade-Overlay-Setup** (vem em .zip) e rode o `.exe` de dentro.
3. Depois do merge na `main`, o instalador também fica na release **latest-main** em **Releases**.

O Windows pode mostrar o aviso do SmartScreen porque o instalador não é assinado: clique em "Mais informações" e "Executar assim mesmo".

## Desenvolvimento

```bash
npm ci
npm run dev          # abre o app em modo desenvolvimento
npm test             # testes do módulo de preços
npm run typecheck
npm run prices:cli -- "Divine Orb" "Mirror of Kalandra"   # fase 0: imprime preços no terminal
npm run dist:win     # gera o instalador (no CI roda em windows-latest)
```

## Regras da GGG seguidas

- Leitura de tela ou área de transferência só por aperto manual de atalho (fases 2 e 3).
- Nada de ler memória ou arquivos do jogo.
- Nenhum uso de endpoints não documentados (o site de trade não é consultado).
