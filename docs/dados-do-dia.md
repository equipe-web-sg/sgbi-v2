# Dados do dia (API do VX) nos cards do v2

**Andamento (03/12/2026): as sete etapas do plano (seção 6.4) estão implementadas.** Os dados de hoje do VX são lidos e somados ao banco no Painel, em Vendas e em Metas; o Fluxo de Caixa continua só com o banco. Falta conferir com vendas reais no dia (o VX de homologação não tem; o arquivo de teste de desenvolvimento cobre a falta, seção 8.3) e responder P65 a P71.

Estudo feito em 02/12/2026 para a **REQ.01**: acrescentar as informações do dia de hoje aos cards e relatórios do v2, **somadas aos valores enviados pelo headquarter** (o banco, que tem dados até ontem). Base: o código do BI antigo (`../sgbi`, v3.3.1), o levantamento da API em [`api-externa-mapeamento.md`](api-externa-mapeamento.md) e as telas atuais do v2. É a resposta técnica ao **P9** de [`decisoes-e-pendencias.md`](decisoes-e-pendencias.md); as perguntas novas estão em P65 a P71.

## Resumo

- A API do VX tem, **só para hoje**, venda, custo, cupons e itens: no total por filial, por produto (com custo e com o filtro de origem) e por nível mercadológico (só venda). Não tem compras, despesas, cancelamentos, descontos, metas nem financeiro.
- **O BI antigo nunca somou hoje ao banco.** Ele mostrava hoje em cards próprios ("Resumo de Vendas (Dia)", "Finalizadoras (Dia)", "Ranking (Dia)"), e o "mês até agora" dele não incluía hoje. A soma pedida na REQ é novidade e precisa das regras da seção 3.
- Dá para incluir hoje em **todos os cards de venda, margem, cupons e metas** do Painel, de Vendas e de Metas. Ficam só com o banco (D-1) os cards que dependem de compras, despesas, cancelamentos e o Fluxo de Caixa.
- Na tela: um **ícone de hoje**, numa cor própria (verde-azulado), mostra em cada card se ele inclui hoje, com a explicação no balão (D56). O **filtro de datas** passa a navegar livremente, com os dias sem dados esmaecidos e o dia de hoje destacado na mesma cor (D57). Seção 4.
- Proposta de fonte: a rota de **rentabilidade por produto** para venda e custo (respeita a Origem e permite montar departamento, grupo, subgrupo, Curva ABC e listas com os mesmos códigos do banco) e a rota **por filial** para cupons e itens.
- Não dá para testar em homologação enquanto o VX de lá não tiver vendas no dia dele (seção 8.4).

## 1. Situação atual

| | BI antigo | v2 hoje |
|---|---|---|
| Fonte do histórico | MySQL (`view_analise_gerencial_produtos`, `parfil`, `logpdv`...) carregado de madrugada pelo headquarter | Igual |
| "Dados até" | — | `dataMaxima` de `/api/filiais`: último dia **com venda** na analise gerencial |
| Dados de hoje | API do VX, em cards separados, sem misturar com o banco | Nenhum (D7) |
| Período | — | Abre no mês atual inteiro (P7), mas o calendário (`DateRangePicker`) bloqueia os dias depois do `dataMaxima`, e os atalhos ("Mês da última carga", "Últimos 7 dias"...) terminam nele |
| Metas e Fluxo de Caixa | — | Referência ("hoje") = último dia com venda do mês escolhido (D26, D32) |

## 2. Rotas da API usadas pelo BI antigo para os dados do dia

Base `${API_VIEW}/sgsistemas/v1/sgbi`, header `Authorization: <token da tabela tokens>` (opcional em homologação). No v2 o cliente já existe: `vx()` em `src/server/vx.ts`, só no servidor. Listas no formato `{ dados: [...], paginacao: { pagina, itensPorPagina, quantidadePaginas, quantidadeItens, ordenacao } }`. Vendas canceladas não entram.

### 2.1 Rotas "online" (somente o dia atual do VX)

| Rota | Parâmetros | Campos | Onde o BI antigo usa (rota interna → tela) |
|---|---|---|---|
| `GET /online/resumido/vendas/filiais` | `filiais`, `por`, `direcao` | `id` (filial), `descricao`, `totalValorVendas`, `totalQuantidade` (**cupons**), `totalQuantidadeItens`, `totalCusto` | `/api/painel/online/resumo/hoje/vendas` → Painel, **Resumo de Vendas (Dia)**: venda, cupons, itens, custo, ticket médio e cesta média de hoje. `/api/painel/online/resumo/hoje/vendas/percentual` → **Total por Loja**. O BI antigo envia `filiais`, mas filtra de novo no servidor (`OnlineSalesService.findDailyIndicators`) |
| `GET /online/resumido/vendas/produtos/rentabilidade` | `filial` (**uma por chamada**), `origem` (`TODOS`, `PDV`, `FATURAMENTO`; fora do Postman), `por`, `direcao`, `itensPorPagina`, `pagina` | `id` (produto), `descricao`, `totalValorVendas`, `totalQuantidade`, `totalValorCusto`, `totalValorLucro`, `lucroSobreVenda`, `lucroSobreCusto` | `/api/vendas/vendas-diarias` → relatório **Análise de Vendas (Diário)**. Chama uma vez por filial em paralelo, soma por produto e recalcula as margens |
| `GET /online/resumido/vendas/produtos` | `filiais`, `por` (`totalValorVendas`/`totalQuantidade`), `direcao`, `itensPorPagina` (top 10), `pagina` | `id`, `descricao`, `totalValorVendas`, `totalQuantidade` | `/api/painel/online/resumo/hoje/vendas/ranking` → Painel, **Ranking de Produtos (Dia)** |
| `GET /online/resumido/vendas/finalizadoras` | `filiais`, `por`, `direcao` | `id`/`descricao` (finalizadora), `totalValorVendas`, `totalQuantidade` | `/api/painel/online/resumo/hoje/vendas/finalizadoras` → Painel, **Finalizadoras (Dia)**. Com 403, cai para a rota consolidada do mês atual |
| `GET /online/resumido/vendas/nivel1` ... `nivel6` | `filiais`, `por`, `direcao` | `id`, `descricao`, `totalValorVendas`, `totalQuantidade` (sem custo) | **Não usada pelo BI antigo** (só no Postman). No exemplo do Postman, `nivel3` = departamento |

### 2.2 Rotas "consolidado" (período informado)

| Rota | Parâmetros | Uso no BI antigo |
|---|---|---|
| `GET /consolidado/resumido/vendas/finalizadoras` | `filiais`, `dataInicial`, `dataFinal` | **Finalizadoras (Mês)** e o plano B das finalizadoras do dia |
| `GET /consolidado/detalhado/vendas/cartoes` | `filiais`, `dataInicial`, `dataFinal`, paginação | Não usada (o BI usa `cartoes_vendas`). Não se sabe se inclui o dia atual (P70) |

### 2.3 Rota de apoio

| Rota | Para quê no estudo |
|---|---|
| `GET /sgsistemas/v1/status` (fora de `/sgbi`) | `dataSistema` = **qual é o "hoje" do VX**, no formato `AAAA-MM-DD HH:MM:SS` (conferido em 03/12/2026: `2026-11-25 14:06:07`). Em homologação o VX fica semanas atrás do relógio (em 30/10/2026 estava em 06/10/2026): o dia das rotas online não é necessariamente o do relógio (seção 3.1). O v2 chama essa rota na tela de login (`statusDoVx`) e, desde a etapa 1, em `/api/hoje/dia` |

## 3. Regras para somar hoje ao banco

### 3.1 Quando somar

O dia de hoje entra **só quando todas** as condições abaixo valem:

1. **O dia é o do VX**: `hoje = dataSistema` do `GET /status`, não a data do servidor do BI nem a do navegador.
2. **Não há contagem dupla**: `hoje > dataMaxima`. Se o headquarter já carregou o dia (mesmo que parcial), o banco vale e a API é ignorada.
3. **O período filtrado contém hoje** (no Painel e em Vendas, `fim >= hoje`; em Metas e no Fluxo de Caixa, o mês escolhido é o de hoje).
4. **A API respondeu.** Se falhar (fora do ar, 403, tempo limite), a tela mostra só o banco, com aviso "Sem os dados de hoje", e **nunca** zeros no lugar de hoje.

**Lacuna:** se `dataMaxima < hoje - 1` (a carga de ontem ainda não chegou ou falhou), os dias entre eles não existem nem no banco nem na API. A soma continua, mas o aviso de dados incompletos (que já existe para dias sem carga) passa a citar esses dias.

### 3.2 Como somar

- **Somas** (venda, custo, lucro, cupons, itens): banco + hoje, por filial, nível ou produto.
- **Razões** (margem, ticket médio, itens por cupom, atingimento): recalculadas das somas, nunca somadas ou feitas por média.
- **Razões mistas** (uma ponta tem hoje e a outra não): ficam **inteiras em D-1**, nas duas pontas. Exemplos: compra sobre venda, despesas sobre a venda, cancelamentos sobre a venda, resultado operacional (lucro bruto − despesas). Somar só a venda de hoje faria esses indicadores melhorarem durante o dia sem nada ter mudado.
- **Filiais:** as do filtro, filtradas de novo no servidor (a rota por filial pode devolver todas).
- **Origem (PDV, Faturamento, ambos):** só a rota de rentabilidade aceita `origem`. Venda e custo de hoje vêm dela; a rota por filial fica para cupons e itens, que são só do PDV, como no banco (P66).
- **Série diária** (gráficos e minigráficos): hoje vira um ponto a mais no fim, destacado como parcial (traço ou opacidade), e entra no balde da semana ou do mês quando o gráfico agrupa.
- **Comparação:** o período de comparação continua só no banco. Hoje parcial contra um dia inteiro do período anterior puxa a variação para baixo até o fim do dia (P67).

### 3.3 Atualização, cache e indicação na tela

- As consultas do banco seguem com `'use cache'` (horas). As de hoje **não** podem usar esse cache: rota própria com `cache: "no-store"` (o `vx()` já faz) e, no React Query, `staleTime` curto e `refetchInterval` (o BI antigo usa o parâmetro `ATUALIZAR_PAINEL_AUTOMATICAMENTE`, em minutos, da tabela `parameters`; P68).
- Cada card que soma hoje carrega a consulta de hoje como **mais uma fonte independente**, com o seu `LoadingOverlay`. Se só hoje estiver pendente, o card mostra o banco e um indicador discreto, sem escurecer tudo a cada atualização automática.
- O "Dados até dd/mm" vira "Dados até dd/mm · hoje até hh:mm" quando hoje entra. Cada card mostra se inclui hoje pelo **ícone de hoje** (seção 4.1, D56).
- O filtro de datas passa a navegar livremente, com os dias sem dados esmaecidos e o dia de hoje destacado (seção 4.2, D57).

### 3.4 Plataformas e permissões

- Se Cloud e Fivewin não têm a API online (ou têm outra), hoje simplesmente não entra; o card **não** fica desabilitado por isso, porque o banco continua valendo (P69). Isso fica fora do `FONTES`/`FONTES_AUSENTES` (D46), que desabilitam o card inteiro.
- Quando as permissões de filial existirem (P59), a consulta de hoje usa as mesmas filiais permitidas.

## 4. Na tela: ícone de hoje e filtro de datas

Pedidos do usuário em 03/12/2026 (D56 e D57).

### 4.1 Ícone "inclui hoje" nos cards (D56)

**Cor de hoje.** Um token novo, `--hoje` (com `--hoje-bg` para fundos), em **verde-azulado** (teal, matiz 170), usado só para "hoje" no sistema inteiro: no ícone dos cards, no dia de hoje do calendário (4.2) e no ponto parcial dos gráficos (3.2). A cor fica fora das que já têm significado:

| Cor | Já usada para |
|---|---|
| Azul (`primary`, `chart-1`) | Marca, seleção, série atual |
| Laranja (`warning`, `summary-orange`) | Período de comparação no calendário, alertas de atenção |
| Verde e vermelho (`success`, `error`) | Melhora e piora |
| Rosa, roxo, verde, amarelo (`chart-2` a `chart-8`) | Séries e departamentos dos gráficos |

Valores propostos: claro `hsl(172 80% 28%)` (contraste de 4,8:1 sobre o card branco, AA também como texto) e escuro `hsl(170 55% 58%)` (o `summary-teal-icon` do tema escuro; 8,1:1 sobre o card). Ficam em `globals.css`, nos dois temas, e são usados pelas classes (`text-hoje`, `bg-hoje-bg`), nunca como cor fixa.

**Ícone.** `mdiCalendarToday` (calendário com o dia marcado, de `@mdi/js`) em `text-hoje`, ao lado do título do card e antes do "i" de ajuda. No KPI, ao lado do nome. Fica visível em qualquer tamanho de card, inclusive com `data-baixo` e no KPI com `data-altura="minima"` (ícone e nome).

**Estados.** Um componente comum, `IndicadorHoje` (em `src/components/`), com o balão pelo `Tooltip` do projeto (Radix, rápido, sem `title=`). O gatilho é focável pelo teclado e tem `aria-label` com a primeira linha do balão.

| Estado | Ícone | Quando |
|---|---|---|
| Inclui hoje | `mdiCalendarToday` em `text-hoje` | O período contém hoje, a API respondeu e o card soma hoje (seção 5 ✅/⚠️) |
| Carregando hoje | Mesmo ícone, pulsando (`animate-pulse`, respeita `reducedMotion`) | A consulta de hoje está pendente; o card já mostra o banco |
| Sem os dados de hoje | Mesmo ícone em `text-warning`, com um traço | O período contém hoje, mas a API falhou ou a plataforma não tem as rotas (P69) |
| Não inclui hoje | Mesmo ícone em `text-muted-foreground` | O período contém hoje, mas o card fica em D-1 (seção 5 ❌) |
| — | Sem ícone | O período não contém hoje |

**Balão (hover ou foco).** Primeira linha em destaque, depois os detalhes do card. Exemplo do KPI Venda:

> **Inclui os dados de hoje (03/12/2026)**
> Hoje até 10:42: R$ 12.345,67 em 6 filiais, direto do VX.
> Somado aos dados do banco até 02/12/2026 (carga da noite).
> Hoje ainda está em andamento: a comparação com o período anterior tende a ficar menor até o fim do dia.
> Atualiza a cada 5 minutos.

Exemplos dos outros estados:

- Não inclui hoje (Compra sobre Venda): **"Não inclui hoje."** "A compra só chega na carga da noite; para não distorcer a razão, a venda também vai só até 02/12/2026."
- Sem os dados de hoje: **"Sem os dados de hoje."** "Não foi possível ler as vendas de hoje no VX (10:42). Os valores vão até 02/12/2026; nova tentativa em 5 minutos."
- Carregando: **"Buscando os dados de hoje…"**

Regras do balão:

- Mostra **a parte de hoje** nos números que o card exibe (venda, lucro, cupons...), para o usuário ver quanto do valor é de hoje. Em tabela e gráfico, a parte de hoje do total.
- Diz o que **não** inclui quando o card mistura (ex.: Desempenho de Vendas: "Cupons e itens por cupom por departamento não incluem hoje; só o total", P65).
- Cita a lacuna quando houver dia sem carga entre o banco e hoje (3.1).
- Frases em `textos.ts` de cada tela (como em D55), com as partes comuns (data, hora, atualização) montadas por uma função de `src/lib/hoje.ts`.

**Como ver cada estado.** Com o VX de homologação sem vendas, use o arquivo de teste de desenvolvimento (seção 8.3): `VX_HOJE_FIXTURE=scripts/fixtures/vx-hoje.json npm run dev`, escolha um período que inclua o dia do arquivo (ex.: "Últimos 7 dias") e o ícone aparece "Inclui hoje" com os números somados. `"falha": true` no arquivo mostra "Sem os dados de hoje" e `"atrasoMs": 5000`, "Buscando os dados de hoje…". Sem o arquivo, em homologação o VX responde sem vendas e hoje entra como zero.

**Na tela inteira.** O "Dados até dd/mm" do cabeçalho ganha o mesmo ícone: "Dados até 02/12 · [ícone] hoje até 10:42". Numa tela em que nenhum card soma hoje (Fluxo de Caixa), o aviso fica só no cabeçalho, sem um ícone cinza em cada card.

### 4.2 Filtro de datas livre (D57)

Hoje o `DateRangePicker` desabilita (`opacity-30`, sem clique) os dias antes do `dataMinima` e depois do `dataMaxima`, e não navega para além desses meses. Muda para:

- **Navegação livre:** sem `startMonth`/`endMonth` e sem `disabled`. Qualquer dia pode ser escolhido, inclusive futuro; continua o limite de 366 dias por período (`MAX_DIAS`, igual ao da API).
- **Dias sem dados esmaecidos e clicáveis:** só o texto mais claro (sem fundo nem borda), com o mesmo hover e a mesma seleção dos outros dias. Ao passar o mouse, um balão diz o motivo:

| Dia | Balão |
|---|---|
| Antes do primeiro dia carregado | "Sem dados: os dados começam em 26/08/2025." |
| Sem carga no meio do histórico (ex.: 14 a 23/08/2026 em homologação) | "Sem dados: dia sem carga do headquarter." |
| Depois do "dados até" e antes de hoje | "Sem dados: a carga deste dia ainda não chegou." |
| Hoje, com a API | "Hoje: dados de venda em tempo real do VX." |
| Hoje, sem a API | "Hoje: sem os dados do VX; só aparecem depois da carga da noite." |
| Futuro | "Dia futuro: sem dados." |
| Com dados | Sem balão |

- **Dia de hoje destacado** em `--hoje` (4.1), fora do azul: hoje ele aparece em `font-bold text-primary`, que se confunde com a seleção. Passa a ter texto `text-hoje` em negrito e um anel de 2px em `--hoje`; selecionado (fundo azul), o anel continua visível em volta. O dia de hoje vem do VX (`dataSistema`), pela prop `today` do `react-day-picker`, com a data do navegador quando a API não responder.
- **Legenda** abaixo do calendário: "Hoje" (anel verde-azulado) e "Sem dados" (número esmaecido), junto com a da comparação que já existe.
- **Atalhos pelo dia de hoje**: "Hoje", "Ontem", "Últimos 7, 30 e 90 dias", "Mês atual" e "Mês anterior". O **"Mês da última carga"** continua (do dia 1 do mês da última carga até ela).
- **Período inicial** de Painel e Vendas: o mês da última carga, como era antes (e não o mês atual inteiro, que em homologação abria vazio). Metas e Fluxo de Caixa já abriam no mês da última carga.
- **Sem dados = texto esmaecido, como os dias bloqueados eram antes**: sem fundo, sem quadrado e sem borda em volta, mas clicável e com balão. Dia dentro da seleção, da prévia ou da faixa de referência mantém a cor normal. Hoje: texto em negrito na cor de hoje e um anel fino.
- **Período sem nenhum dado:** os cards mostram o estado "sem dados no período", nunca R$ 0,00 (como em D4 e D34). Com parte dos dias sem dados, o aviso de dados incompletos lista os dias.

De onde vêm os dias sem dados: a rota própria `/api/filiais/dias-sem-carga` devolve os dias entre `dataMinima` e `dataMaxima` sem venda na analise gerencial, em nenhuma filial (uma consulta agrupada por dia, com cache de horas). Ela fica **fora de `/api/filiais`** porque varre a tabela toda (cerca de 5 s na primeira vez, medido em homologação, 363 dias com venda): o calendário e as telas não esperam por ela, e os dias só ficam esmaecidos quando ela responde. Por filial selecionada fica para depois, se for pedido.

**Metas e Fluxo de Caixa** escolhem o mês num `Select`, com os meses que têm venda ou meta. A lista passa a ir da primeira carga até o mês atual (com "· mês atual"), e os meses sem nenhum dia com venda aparecem em cinza com "· sem dados", ainda selecionáveis. Em Metas, um mês depois da última carga já mostrava "Aguardando"; no Fluxo de Caixa, que ficava em "Carregando…" para esse mês, agora aparece "Sem dados em dez/2026: a última carga é de 14/09/2026."

**Implementação (feita):** no `DateRangePicker`, um `DayButton` próprio (`components` do `react-day-picker`) envolve no `Tooltip` só os dias que têm motivo; o cinza e o anel de hoje saem do botão (`BotaoDoDia`). Props novas: `hoje` e `motivoDoDia(dia)` (no lugar de `dataMinima`/`dataMaxima` e do `disabled`). A regra de cada dia está em `src/lib/calendario.ts` (`motivoDoDia`), e as telas montam os dados com `useCalendario` (`src/components/hoje/use-hoje.ts`).

## 5. Card a card

✅ inclui hoje · ⚠️ inclui com ressalva · ❌ fica em D-1 (sem fonte de hoje)

Rotas abreviadas: **rent.** = `online/.../produtos/rentabilidade` (por filial e origem), **fil.** = `online/.../filiais`, **nível** = `online/.../nivelN`.

### 5.1 Painel Executivo (`/`)

| Card / KPI | Hoje | Rota | Como e ressalvas |
|---|---|---|---|
| Venda (+ minigráfico) | ✅ | rent. | Soma da venda dos produtos, por origem. Ponto de hoje no minigráfico |
| Lucro Bruto | ✅ | rent. | Venda − custo |
| Margem Bruta | ✅ | rent. | Recalculada das somas |
| Despesas Operacionais | ❌ | — | Despesas só no banco; o "% da venda" usa a venda D-1 (razão mista) |
| Resultado Operacional | ❌ | — | Lucro bruto − despesas: razão mista, fica em D-1 |
| Venda vs Meta (KPI) | ✅ | rent. | O realizado soma hoje; a meta de hoje já existe em `previsao_dia` |
| Ticket Médio | ⚠️ | rent. (origem PDV) + fil. | (venda PDV do banco + venda PDV de hoje) ÷ (cupons do `logpdv` + cupons de hoje). Depende de os cupons da API baterem com o `logpdv` (P66) |
| Compra sobre Venda (KPI) | ❌ | — | Compra só no banco (razão mista) |
| Cancelamentos | ❌ | — | Só no banco |
| Evolução da Venda | ✅ | rent. | Ponto de hoje (parcial) |
| Evolução da Margem Bruta | ✅ | rent. | Idem |
| Venda vs Meta (acumulado), média diária necessária, dias restantes | ⚠️ | rent. | Realizado com hoje. Hoje passa a contar como dia decorrido; a média necessária precisa de uma regra para o dia pela metade (P67) |
| Compra sobre Venda por departamento | ❌ | — | Compra só no banco. A venda da tabela continua D-1 para não descasar da compra |
| Alertas | ⚠️ | rent. | Só o alerta de margem bruta pode usar hoje. Compra, despesas e cancelamentos ficam D-1. Sugestão: o balão do alerta diz se inclui hoje |

### 5.2 Vendas (`/vendas`)

| Card / KPI | Hoje | Rota | Como e ressalvas |
|---|---|---|---|
| Venda, Margem Bruta, Lucro Bruto | ✅ | rent. | Como no Painel |
| Ticket Médio | ⚠️ | rent. (PDV) + fil. | Como no Painel (P66) |
| Cupons | ✅ | fil. | `totalQuantidade` |
| Itens por Cupom | ⚠️ | fil. | `totalQuantidadeItens` ÷ cupons. Confirmar se é soma de quantidades (como `logpdv.quantidadeVendida`) ou número de linhas (P66) |
| Evolução das Vendas / da Margem Bruta | ✅ | rent. | Ponto de hoje |
| Vendas por Departamento | ✅ | rent. + mapeamento | Produto → departamento pelo cadastro do banco (seção 6.2). Funciona nas medidas venda e lucro bruto. Alternativa só para venda: `nivel` (P71) |
| Desempenho por Departamento / Grupo / Subgrupo | ⚠️ | rent. + mapeamento; fil. | Venda, margem, lucro e participação com hoje. **Cupons e itens por cupom por nível não existem na API**: nessas colunas só a linha de total soma hoje, as linhas por nível ficam D-1 (com aviso), ou a coluna inteira fica D-1 (P65) |
| Classificação ABC | ✅ | rent. | Produtos de hoje somados aos do período antes de classificar. Exige todos os produtos de todas as filiais (seção 6.3) |
| Produtos A com maior queda / crescimento | ✅ | rent. | Atual com hoje × comparação no banco (ressalva P67) |
| Maior / menor margem bruta | ✅ | rent. | — |

### 5.3 Metas (`/metas`)

Hoje entra quando o mês escolhido é o do VX: a **referência passa a ser `hoje`** (no lugar do último dia com venda, D26), e a aba Dia mostra hoje (responde o P39).

| Card / KPI | Hoje | Rota | Como e ressalvas |
|---|---|---|---|
| Meta, Realizado, Atingimento, Diferença | ✅ | rent. | Realizado com hoje; meta do banco |
| Projeção, Situação (ritmo) | ⚠️ | rent. | A meta esperada vai até a referência. Se hoje conta inteiro na meta esperada e só pela metade no realizado, a loja aparece "Abaixo do ritmo" a manhã toda (P67) |
| Evolução do Cumprimento | ✅ | rent. | Ponto de hoje na curva |
| Atingimento por Departamento | ✅ | rent. + mapeamento | — |
| Acompanhamento das Metas (tabela) | ✅ | rent. + mapeamento | Venda e custo por nível; margem com hoje |
| Metas por Período (abas) | ✅ | rent. | Dia, Semana, Quinzena, Mês e Ano com hoje; a comparação fica no banco |
| Departamentos em Risco / Melhor Desempenho | ⚠️ | rent. + mapeamento | Usam o ritmo (mesma ressalva da Situação) |
| Situação da Margem Bruta | ✅ | rent. + mapeamento | — |

### 5.4 Financeiro · Fluxo de Caixa (`/financeiro`)

| Card / KPI | Hoje | Motivo |
|---|---|---|
| Entradas, Saídas, Resultado, Menor Saldo Projetado | ❌ | Contas a pagar e a receber só existem no banco. As entradas de cartão são por **liquidação** (vencimento da parcela), não por venda |
| Evolução do Caixa, Entradas e Saídas por Categoria, Fluxo Previsto, Compromissos a Vencer | ❌ | Idem. As vendas de cartão de hoje só entrariam no previsto com o vencimento e o valor líquido de cada parcela; falta saber se `consolidado/detalhado/vendas/cartoes` traz hoje (P70) |

As finalizadoras de hoje (dinheiro, Pix) existem na API, mas as entradas do Fluxo de Caixa não têm venda à vista em nenhum dia (P44): somar só hoje seria inconsistente. A tela fica em D-1 e a decisão segue o P44.

### 5.5 Resumo do alcance

| Tela | Cards que passam a incluir hoje | Ficam em D-1 |
|---|---|---|
| Painel | Venda, Lucro, Margem, Venda vs Meta, Ticket Médio, 2 evoluções, card de meta, alerta de margem | Despesas, Resultado, Compra sobre Venda (KPI e tabela), Cancelamentos, demais alertas |
| Vendas | Todos (cupons por nível com ressalva) | — |
| Metas | Todos | — |
| Fluxo de Caixa | Nenhum | Todos |

## 6. Proposta de implementação

### 6.1 Peças

| Peça | Papel |
|---|---|
| `src/server/hoje.ts` | `diaDoVx()` (`dataSistema` do `/status`, com cache curto), `lerHoje(filiais, origem)` (rent. por filial em paralelo, todas as páginas, somado por produto, mais a rota por filial, filtrada no servidor), `resumoDeHoje` e `produtosDeHojeNoPeriodo`. Usa o `vx()`; as regras 3.1 ficam no cliente (`hojePrecisaDaApi`) e no servidor (`produtosDeHojeNoPeriodo` confere o dia e o período) |
| `src/server/hoje.ts` (mapeamento) | Produto → departamento, grupo e subgrupo pelo banco (seção 6.2) |
| `src/app/api/hoje/{dia,resumo}/route.ts` | Rotas comuns às telas, com `handle()` e as mesmas validações de filtros (`resumo` devolve também `dia` e `lidoEm`). Os produtos de hoje não têm rota própria: as rotas de Vendas e de Metas recebem `hoje=<dia>` e somam no servidor |
| `src/lib/hoje.ts` (+ `hoje.test.ts`) | Funções puras: somar hoje a totais, a séries diárias, a linhas por nível e a listas de produtos; decidir se hoje entra (`dataMaxima`, período, `dia`). Testes de regressão (D44) |
| `queries.ts` de cada tela | `queryOptions` de hoje com `refetchInterval`, sem `placeholderData` que escureça o card a cada atualização |
| `compute.ts` de cada tela | Recebe os dados de hoje (ou `null`) e soma pelas funções de `lib/hoje.ts`, sem mudar as consultas do banco |
| `src/app/globals.css` | Tokens `--hoje` e `--hoje-bg` nos dois temas (4.1) |
| `src/components/hoje/` | `ProvedorHoje` (período, última carga, leitura e declarações da tela), `IndicadorHoje`/`IndicadorDoCard`/`AvisoDeHoje` (ícone e balão), `use-hoje.ts` (dia de hoje, leitura, `useCalendario`). O `CardTitle` e o `KpiCard` desenham o ícone sozinhos; a grade e o `BlocoKpis` dizem qual card é (`ContextoCardHoje`) |
| `src/components/ui/date-range-picker.tsx` | Navegação livre, dias sem dados em cinza com balão, hoje em `--hoje`, legenda (4.2) |
| `src/server/filiais.ts` e `/api/filiais/dias-sem-carga` | Dias sem carga, em rota própria (4.2) |
| `FiltrosBar` e filtros de Metas e do Fluxo de Caixa | Atalhos pelo dia de hoje; meses sem dados e o mês atual no `Select` (4.2) |

### 6.2 Produto → nível

A rota de rentabilidade devolve o código do produto. O nível vem da última linha do produto em `view_analise_gerencial_produtos` (`departamento`, `grupo`, `subgrupo`), com os mesmos códigos que as telas usam. Produto vendido pela primeira vez hoje (sem histórico) entra num grupo "Sem cadastro" até a carga da noite. A consulta precisa de índice ou cache (milhares de produtos), e uma tabela de cadastro de produtos do headquarter seria melhor (P71).

A alternativa `nivel1`...`nivel6` evita o mapeamento, mas não tem custo (sem margem nem lucro), não aceita origem e o número do nível que corresponde a departamento muda por cliente (`departamentalizacao` do login).

### 6.3 Desempenho

- A rentabilidade aceita uma filial por chamada: N filiais = N chamadas em paralelo, cada uma com todas as páginas. É preciso confirmar o máximo de `itensPorPagina` e o tempo com milhares de produtos (P71).
- As telas fazem a mesma consulta (venda de hoje por produto): uma rota só, com cache de poucos segundos no servidor por filiais + origem, atende Painel, Vendas e Metas e evita repetir as chamadas a cada card.
- O `TEMPO_LIMITE` do `vx()` (10 s) vale por chamada; a rota de hoje não pode segurar o card: estourou, o card mostra o banco com aviso.

### 6.4 Plano de implementação

Sete etapas, cada uma entregável e testável sozinha (um commit ou PR por etapa). **Feitas: 1 a 3** (✅ na tabela). As etapas 1 a 3 não dependem de haver vendas hoje no VX; a partir da 4, os números só podem ser conferidos com vendas no dia (seção 8.4).

**Declaração por card.** Como as fontes (`FONTES`, D46), cada `layout.ts` ganha um mapa `HOJE` com o que cada card e KPI faz com hoje (`"inclui"`, `"parcial"` ou `"nao"`, a coluna da seção 5). A grade já conhece o id de cada card: ela o passa por contexto e o `CardTitle`/`KpiCard` desenham o `IndicadorHoje` sozinhos, sem editar o cabeçalho de cada um dos cerca de 80 cards. Um teste garante que todo card do layout padrão tem entrada em `HOJE`.

| # | Etapa | O que muda | Arquivos principais |
|---|---|---|---|
| 1 ✅ | **Cor de hoje e dia do VX** | Tokens `--hoje`/`--hoje-bg` nos dois temas e no `@theme inline` (`text-hoje`, `bg-hoje-bg`). `diaDoVx()` lê o `dataSistema` do `/status` (cache de 1 min; se a API não responde, tenta de novo em 15 s) e a rota `/api/hoje/dia` devolve o dia, ou `null`; sem resposta, o navegador usa a data local | `globals.css`, `src/server/hoje.ts`, `src/app/api/hoje/dia/route.ts`, `src/lib/api.ts` (`diaDoVxQuery`), `src/lib/hoje.ts` (`lerDataSistema`) |
| 2 ✅ | **Filtro de datas livre** (D57) | Rota `/api/filiais/dias-sem-carga` (à parte de `/api/filiais`, por ser pesada). `DateRangePicker` sem `disabled`, `startMonth` e `endMonth`; `BotaoDoDia` com balão; hoje em `--hoje`; legenda; props `hoje` e `motivoDoDia`. Atalhos pelo dia de hoje. Meses atual e sem dados nos `Select` de Metas e do Fluxo de Caixa (e "Sem dados no mês" no Fluxo de Caixa). Os cards já mostravam "Sem dados no período" (nada de R$ 0,00) | `src/server/filiais.ts`, `src/lib/calendario.ts` (puro), `date-range-picker.tsx`, `select.tsx` (`muted`), `filtros-bar.tsx`, `filtros-metas.tsx`, `financeiro.tsx` |
| 3 ✅ | **Ícone de hoje** (D56) | `IndicadorHoje` com os cinco estados e o balão. Mapa `HOJE` nos `layout.ts` (Painel, Vendas, Metas e Fluxo de Caixa) e contexto do id do card na grade e no bloco de KPIs. Cabeçalho "Dados até dd/mm · hoje…". Os cards que vão somar hoje ficam cinza ("Ainda não inclui"), porque nada soma hoje ainda. Simulação dos estados em desenvolvimento (`?hoje=`) | `src/components/hoje/`, `src/lib/hoje.ts`, `card.tsx`, `kpi-card.tsx`, `grade-personalizavel.tsx`, `bloco-kpis.tsx`, `layout.ts` das telas |
| 4 ✅ | **Leitura de hoje no servidor** | `lerHoje(filiais, origem)`: rentabilidade por filial em paralelo e paginada (500 por página) somada por produto, mais a rota por filial (cupons, itens e venda PDV, filtrada no servidor); cache de 20 s por filiais e origem, sem guardar falha. `/api/hoje/resumo` devolve venda, custo, venda PDV, cupons e itens. `useDadosDeHoje` só lê quando o período tem hoje e o banco ainda não tem o dia (`hojePrecisaDaApi`) e vira a leitura do ícone; atualiza a cada 5 min (`INTERVALO_HOJE_MINUTOS`). Arquivo de teste de desenvolvimento (8.3) | `src/server/hoje.ts`, `src/app/api/hoje/resumo`, `src/components/hoje/use-hoje.ts`, `src/lib/hoje.ts`, `scripts/fixtures/` |
| 5 ✅ | **Totais no Painel e em Vendas** | Hoje entra como o último dia da série do período atual (`comPontoDeHoje`; a comparação nunca tem hoje) por `combinarComHoje` (Painel e Vendas): KPIs de venda, lucro, margem, ticket, cupons e itens; duas evoluções; Venda vs Meta (`metaComHoje`). Razões mistas ficam no banco (`resumoBanco`): Despesas, Resultado, Compra sobre Venda, Cancelamentos e, nos Alertas, tudo menos a margem. Gráficos marcam hoje como parcial | `features/painel-executivo/{compute,components}`, `features/vendas/{compute,components}`, `evolucao-chart.tsx`, `sparkline.tsx` |
| 6 ✅ | **Níveis e produtos** | Produto → departamento, grupo e subgrupo pela última linha dele na analise gerencial (`src/server/niveis-dos-produtos.ts`, cache de horas); produto sem histórico vai para "Sem cadastro". `/api/vendas/niveis` e `/api/vendas/produtos` aceitam `hoje=<dia>`: o servidor soma hoje (`somarHojeNosNiveis`, `somarHojeNosProdutos`) antes de classificar na Curva ABC e montar as listas; a parte do banco continua em cache. Se o VX falhar, a rota segue só com o banco | `features/vendas/{hoje,server/data}.ts`, `src/server/hoje.ts` (`produtosDeHojeNoPeriodo`), rotas |
| 7 ✅ | **Metas** | Mês com hoje: a referência é hoje e a aba Dia mostra hoje. Realizado diário, total do ano e por nível (`/api/metas/niveis?hoje=`) somam hoje; a meta vem do banco. **Ritmo nos dias fechados (proposta aprovada)**: meta esperada, situação, projeção, Em Risco e Melhor Desempenho comparam só até ontem, dos dois lados (`decorridoRitmo`, `vendaRitmo`, `resumirMeta(..., ritmo)`); período só com hoje fica "Aguardando" | `features/metas/{periodos,compute,hoje,textos}.ts`, `server/data.ts`, `components/metas.tsx` |

Ao fim de cada etapa: `npx tsc --noEmit`, `npm run lint`, `npm test` e `npm run build`, e a documentação junto (CLAUDE.md, esta página, `vendas.md`/`metas.md`/`painel-executivo-poc.md`, decisões). O Fluxo de Caixa não soma nada: mostra só o aviso no cabeçalho, sem um ícone cinza em cada card.

## 7. Perguntas em aberto

Registradas em [`decisoes-e-pendencias.md`](decisoes-e-pendencias.md):

- **P65.** Colunas que só têm hoje no total (cupons por nível). Hoje, cupons e itens por nível ficam sem hoje, e só a linha de total soma (a `nota` do card explica). A indicação nos cards foi decidida: ícone de hoje com balão (D56).
- **P66.** A venda da rota por filial inclui faturamento? Os cupons e `totalQuantidadeItens` da API batem com o `logpdv`?
- **P67.** Dia parcial: comparação, ritmo da meta, projeção e média diária necessária. Implementado como proposta: o ritmo, a situação e a projeção das Metas contam só os dias fechados; a comparação com o período anterior mostra hoje parcial contra um dia inteiro (a variação tende a ficar menor até o fim do dia); a média diária necessária do Painel não mudou (hoje já entra no realizado do mês).
- **P68.** Atualização automática: intervalo e se segue o parâmetro `ATUALIZAR_PAINEL_AUTOMATICAMENTE`.
- **P69.** Cloud e Fivewin têm as rotas online?
- **P70.** Cartões e finalizadoras de hoje no Fluxo de Caixa.
- **P71.** Rentabilidade com todos os produtos: limite de página e tempo (não conferidos: homologação sem vendas; a leitura usa 500 por página) e cadastro de produtos para o mapeamento (hoje, a última linha do produto na analise gerencial, 12 mil produtos em cerca de 4 s, com cache de horas).

## 8. Testes

### 8.1 Automatizados (Vitest, D44)

Só funções puras, ao lado do código, como o resto do projeto (a coluna **Feito** marca o que as etapas 1 a 3 já cobrem: `src/lib/hoje.test.ts`, `src/lib/calendario.test.ts`, `src/server/hoje.test.ts` e um `layout.test.ts` em cada tela). A regra mais importante é a de **regressão**: com `hoje = null`, toda tela calcula exatamente o que calcula hoje (os testes atuais de `compute.test.ts` continuam passando sem mudança).

| Arquivo | Casos |
|---|---|
| `src/lib/hoje.test.ts` (**feito** nas partes de decisão, estado e balão; as somas vêm com a etapa 5) | `hojeEntra` (no código, `hojePrecisaDaApi`): dia do VX depois do `dataMaxima` e dentro do período → entra; igual ou antes do `dataMaxima` (carga já chegou) → não entra; período sem hoje → não entra; API sem resposta → não entra. Lacuna: lista os dias entre `dataMaxima` e hoje. Somas: totais, série diária (ponto novo marcado como parcial; soma no balde da semana e do mês), linhas por nível, produtos (junta por código; produto só de hoje). Razões recalculadas das somas (margem, ticket, itens por cupom). Rentabilidade de várias filiais somada por produto e margens recalculadas. Estado do ícone (os cinco estados) e linhas do balão (datas, hora, valores com 2 casas, lacuna) |
| `src/lib/calendario.test.ts` (**feito**, mais `opcoesDeMes`) | Dias sem carga a partir dos dias com venda; motivo de cada dia (antes do início, sem carga, carga não chegou, hoje com e sem API, futuro, com dados) e o texto do balão; atalhos a partir de hoje (virada de mês e de ano, "Mês anterior" em janeiro) |
| `src/features/painel-executivo/compute.test.ts` | Com hoje: venda, lucro, margem, ticket e Venda vs Meta mudam; despesas, resultado, compra sobre venda e cancelamentos **não** mudam (razões mistas); comparação continua só no banco |
| `src/features/vendas/compute.test.ts` e `abc.test.ts` | KPIs e cupons com hoje; desempenho por nível com hoje e cupons por nível conforme o P65; produto de hoje muda de classe na ABC; queda e crescimento com hoje |
| `src/features/metas/periodos.test.ts` e `compute.test.ts` | Referência = hoje no mês atual; continua o último dia com venda em mês passado ou sem hoje; abas Dia e Semana com hoje; ritmo e projeção até ontem (até o P67) |
| `layout.test.ts` de cada tela (**feito**) | Todo card e KPI do layout padrão tem entrada em `HOJE`, e os que dependem de compras, despesas e cancelamentos estão como `"nao"` |
| `src/server/hoje.test.ts` (**feito** para o dia do VX: formato, cache de 1 min, falha da API e erro que não é do VX) e `src/server/params.test.ts` | Validação dos parâmetros das rotas `/api/hoje/**` (filiais, origem, período) |

### 8.2 Verificação a cada etapa

`npx tsc --noEmit`, `npm run lint`, `npm test` e `npm run build` (o build não pode chamar a API do VX nem o banco: as rotas de hoje têm parâmetros ou chamam `await connection()`). Os testes de interação no navegador ficam com o usuário e com a qualidade.

### 8.3 Em desenvolvimento, sem vendas no VX

Arquivo de teste (feito): com `NODE_ENV=development` (`npm run dev`) e `VX_HOJE_FIXTURE=<arquivo.json>` no `.env.local`, o `src/server/hoje.ts` lê as respostas das rotas online desse arquivo em vez de chamar a API, e o dia de hoje vira o `dia` do arquivo. Fora de desenvolvimento a variável é ignorada: nenhum cliente vê dado inventado (há teste). O arquivo fica em `scripts/fixtures/` (fora da imagem).

- **Gerar:** `node --env-file=.env.local scripts/fixtures/gerar-vx-hoje.mjs` lê o banco (só leitura) e escreve `scripts/fixtures/vx-hoje.json`: para as filiais 1, 2 e 7, os 120 produtos que mais venderam nos últimos 30 dias, com uma fração da média diária (dados **inventados**); o dia é o seguinte à última carga. Inclui um produto sem histórico ("PRODUTO NOVO DE TESTE", cai em "Sem cadastro") e uma linha de faturamento (para testar a Origem).
- **Simular falha e lentidão:** `"falha": true` faz todas as leituras falharem (estado "Sem os dados de hoje"); `"atrasoMs": 5000` espera antes de cada leitura (estado "Buscando os dados de hoje…").
- **Ver os números:** escolha um período que inclua o dia do arquivo. O "Mês da última carga" termina na última carga, então não inclui hoje; use "Últimos 7 dias" ou "Mês atual".

Conferência da API real em homologação (03/12/2026, só GET): as rotas online (`filiais`, `produtos/rentabilidade`, `nivel3`) respondem `dados: []` e `paginacao` com `quantidadePaginas: 0`, então o **máximo de `itensPorPagina` e o tempo com todos os produtos não puderam ser conferidos** (P71). A leitura usa 500 por página e segue `paginacao.quantidadePaginas`; é o primeiro número a ajustar quando houver um ambiente com vendas.

### 8.4 Roteiro da qualidade (validação com a equipe de qualidade da web)


Em homologação as rotas online respondem `dados: []`: o VX de lá está num `dataSistema` sem venda (seção 6 de [`api-externa-mapeamento.md`](api-externa-mapeamento.md)). Para validar é preciso **lançar vendas de teste no VX de homologação no dia do sistema dele** (PDV e, se possível, faturamento) ou usar um ambiente com movimento.

Roteiro:

1. Conferir o total de hoje de cada filial no VX contra a diferença entre a tela com e sem hoje (venda, custo, cupons).
2. Filtro de filiais: uma, várias, todas.
3. Origem PDV, Faturamento e ambas (venda e custo mudam; cupons só PDV).
4. Período sem hoje (mês passado): nada muda e nenhum card tem o ícone. Período com hoje: os cards da seção 5 mudam e mostram o ícone de hoje; os de D-1 mostram o ícone cinza ("Não inclui hoje"). Conferir o balão de cada estado (carregando, sem os dados de hoje).
5. Calendário: navegar para meses sem dados e para o futuro; dias sem dados em cinza, clicáveis e com o balão do motivo; hoje destacado (inclusive selecionado e no tema escuro); período inteiro sem dados mostra "sem dados no período", não zeros.
6. Depois da carga da noite (`dataMaxima` = o dia testado): o valor do dia é o do banco, sem somar duas vezes.
7. API fora do ar ou lenta: a tela mostra o banco e o ícone de "Sem os dados de hoje", sem zeros.
8. Metas no mês atual: aba Dia em hoje, atingimento e projeção.
