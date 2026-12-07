# DRE · Demonstração do Resultado

Tela `/dre` (OS SGPS-1659335). Decisões em [`decisoes-e-pendencias.md`](decisoes-e-pendencias.md) (D56, D57) e perguntas em aberto em P65 a P67. Não repete o relatório do BI antigo (uma tabela com "% sobre grupo"): reúne o que o usuário precisa para entender o resultado.

## 1. Fonte de dados

`view_dre` (a mesma do relatório antigo, montada pelo VX): uma linha por mês (`periodo` = dia 1), filial e `id_geral`. O `id_geral` é hierárquico: 2 dígitos = linha principal, 5 = grupo, 8 = subgrupo (só nas despesas), 13 = item.

| Código | Linha | Fecha como |
|---|---|---|
| 01 | Receita Bruta | vendas do PDV + faturamento |
| 02 | Deduções da Receita | devoluções |
| 03 | Receita Líquida | 01 − 02 |
| 04 | CMV | |
| 05 | Lucro Bruto | 03 − 04 |
| 06 | Outros Recebimentos | |
| 07 | Outras Deduções | |
| 08 | Despesas | operacionais, não operacionais, impostos, IRPJ/CSLL |
| 09 | Lucro Líquido | 05 + 06 − 07 − 08 |

Conferido na homologação (25 meses, filiais 1, 2, 3 e 11): o Lucro Bruto, o Lucro Líquido e a soma dos itens em cada subgrupo e grupo fecham em todos os meses e filiais. O VX repete o `id_geral` 02004 para duas linhas (devolução e desconto condicional): a tela as mantém separadas (chave = código + texto).

## 2. Regras

- **Período**: de 1 a 12 meses (filtros De e Até). Abre no último mês com Receita Bruta (o último mês do banco pode vir sem receita, P55).
- **Comparação**: período anterior (mesmo número de meses logo antes) ou mesmo período do ano anterior. Uma consulta traz período, comparação e os 12 meses da evolução.
- **Valores**: somados dos meses e das filiais escolhidas; deduções, CMV e despesas ficam positivos, com (−) na frente, como no BI antigo.
- **Percentuais**: sobre a Receita Bruta do período (P66). Margem bruta = Lucro Bruto / Receita Bruta; margem líquida = Lucro Líquido / Receita Bruta.
- **Variação**: em reais e em %, colorida pelo sentido (receita e lucro: subir é bom; custo, dedução e despesa: subir é ruim).
- **Despesas por item**: as folhas da linha 08. "Que mais subiram" só lista as que aumentaram em R$.
- Sem DRE ou sem receita no mês: aviso na barra lateral; margens ficam vazias (nunca zero).

## 3. Cards

KPIs (Receita Líquida, Lucro Bruto, Despesas, Lucro Líquido), **DRE** (tabela em árvore, com detalhe Resumo / Grupos / Detalhado e exportação), Da Receita ao Lucro (cascata), Evolução do Resultado (valores ou margens) e Despesas por Item (tabela com busca e exportação). Todos usam a grade personalizável (`layout.ts`) e abrem "Ver todos" / gráfico ampliado como as demais telas.

## 4. Exportação

PDF (A4 paisagem, com título, filtros e página), Excel (formatado, cabeçalho fixo, ajustado à página para imprimir) e CSV (`;`, vírgula decimal). Sai exatamente o que está aberto na tabela. Código em `src/lib/exportar.ts` e `src/features/dre/exportacao.ts`.

## 5. Implementação

| Arquivo | Papel |
|---|---|
| `server/data.ts` | `getLinhasDre` (soma por mês, `id_geral` e texto) e `getOpcoesDre` (filiais e meses), com `'use cache'` e tag `dre` |
| `compute.ts` | árvore, comparação, resumo, margens, cascata e itens de despesa (puro, testado) |
| `exportacao.ts` | monta a `TabelaExportavel` da DRE e das despesas |
| `config.ts` | nomes e natureza das linhas principais, meses da evolução |
| `src/app/api/dre/{linhas,opcoes}` | Route Handlers (`exigirAcesso("dre", ["dre"])`) |
| `components/` | `dre.tsx` (tela), `dre-table`, `cascata-card`, `evolucao-card`, `despesas-card`, `kpis-dre` |

A DRE tem a própria lista de filiais (P56). Nomes de grupos e itens vêm do VX como estão (sem acento).
